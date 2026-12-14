import { Injectable, Logger } from '@nestjs/common';
import { failure, success, type Result } from '@tet/backend/utils/result.type';
import { getErrorMessage } from '@tet/domain/utils';
import archiver, { type Archiver } from 'archiver';
import { createWriteStream } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { type Writable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import {
  DocumentStorageService,
  type DocumentLocation,
} from '@tet/backend/utils/supabase/document-storage.service';
import {
  type ArchiveFolderArborescence,
  type GeneratedArchiveFile,
  type SkippedFile,
} from './archive-arborescence.types';
import {
  ArchiveAssemblyErrorEnum,
  type ArchiveAssemblyError,
} from './archive-assembly.errors';
import { mapWithConcurrency } from '@tet/backend/utils/map-with-concurrency';
import {
  buildArchiveManifests,
  listLinksCsvPaths,
} from './build-archive-manifests.utils';
import {
  allocateEntryPaths,
  prepareArchiveEntries,
  type PreparedFileEntry,
} from './prepare-archive-entries.utils';

const DOWNLOAD_CONCURRENCY = 8;
const FILE_DOWNLOAD_FAILED = 'Téléchargement échoué';
const FILE_BUILD_FAILED = 'Génération échouée';
export const ARCHIVE_ZIP_CONTENT_TYPE = 'application/zip';

const toError = (error: unknown): Error =>
  error instanceof Error ? error : new Error(getErrorMessage(error));

const toSettledError = (
  promise: Promise<unknown>
): Promise<Error | undefined> => promise.then(() => undefined, toError);

export type AssembleZipToStorageInput = DocumentLocation & {
  arborescence: ArchiveFolderArborescence;
  /** Dossier racine qui contient toute l'archive une fois dézippée. */
  rootFolder?: string;
  onProgress?: (processedFiles: number) => void;
};

type DownloadOutcome =
  | { kind: 'appended' }
  | { kind: 'failed'; missing: SkippedFile }
  | { kind: 'interrupted' };

const INTERRUPTED: DownloadOutcome = { kind: 'interrupted' };

export interface AssembleZipInput {
  arborescence: ArchiveFolderArborescence;
  destination: Writable;
  rootFolder?: string;
  onProgress?: (processedFiles: number) => void;
}

@Injectable()
export class ArchiveAssemblyService {
  private readonly logger = new Logger(ArchiveAssemblyService.name);

  constructor(private readonly documentStorage: DocumentStorageService) {}

  async assembleZipToStorage({
    arborescence,
    bucketId,
    key,
    rootFolder,
    onProgress,
  }: AssembleZipToStorageInput): Promise<
    Result<{ totalFiles: number }, ArchiveAssemblyError>
  > {
    let tempDir: string | null = null;
    try {
      tempDir = await mkdtemp(join(tmpdir(), 'archive-'));
      const tempZipPath = join(tempDir, 'archive.zip');

      const assembleResult = await this.assembleZip({
        arborescence,
        destination: createWriteStream(tempZipPath),
        rootFolder,
        onProgress,
      });
      if (!assembleResult.success) {
        return assembleResult;
      }

      const uploadResult = await this.documentStorage.storeDocument({
        bucketId,
        key,
        sourceFilePath: tempZipPath,
        contentType: ARCHIVE_ZIP_CONTENT_TYPE,
      });
      if (!uploadResult.success) {
        return failure(
          uploadResult.error === 'FILE_TOO_LARGE'
            ? ArchiveAssemblyErrorEnum.ARCHIVE_TOO_LARGE
            : ArchiveAssemblyErrorEnum.ARCHIVE_ASSEMBLY_FAILED,
          uploadResult.cause
        );
      }

      return success({ totalFiles: assembleResult.data.totalFiles });
    } catch (error) {
      const cause = toError(error);
      this.logger.error(`Archive upload failed: ${cause.message}`);
      return failure(ArchiveAssemblyErrorEnum.ARCHIVE_ASSEMBLY_FAILED, cause);
    } finally {
      if (tempDir !== null) {
        await rm(tempDir, { recursive: true, force: true }).catch((error) =>
          this.logger.warn(
            `Temporary directory cleanup failed for ${tempDir}: ${getErrorMessage(
              error
            )}`
          )
        );
      }
    }
  }

  async assembleZip({
    arborescence,
    destination,
    rootFolder,
    onProgress,
  }: AssembleZipInput): Promise<
    Result<{ totalFiles: number }, ArchiveAssemblyError>
  > {
    const archive = archiver('zip', { store: true });
    const writeOutcome = toSettledError(pipeline(archive, destination));
    // Le client a annulé ou s'est déconnecté : rien ne sert de lire ou de
    // construire les fichiers restants.
    let writeError: Error | undefined;
    void writeOutcome.then((error) => {
      writeError = error;
    });
    const interruption = (): Error | undefined =>
      writeError ??
      (destination.destroyed
        ? new Error('Destination closed before the archive was complete')
        : undefined);

    const linksCsvPaths = listLinksCsvPaths(arborescence);
    const preparedEntries = prepareArchiveEntries(
      arborescence.files,
      linksCsvPaths
    );
    const generatedFiles = arborescence.generatedFiles ?? [];
    const generatedEntryPaths = allocateEntryPaths(generatedFiles, [
      ...linksCsvPaths,
      ...preparedEntries.map(({ entryPath }) => entryPath),
    ]);

    try {
      const outcomes = await mapWithConcurrency(
        preparedEntries,
        DOWNLOAD_CONCURRENCY,
        (entry) =>
          interruption()
            ? Promise.resolve(INTERRUPTED)
            : this.downloadAndAppendEntry({ entry, archive, rootFolder }),
        (processed) => onProgress?.(processed)
      );
      // Un à la fois : chacun se construit en mémoire, souvent depuis la base.
      // `append` n'attend pas que le zip l'ait écrit : face à un client plus
      // lent que la base, les fichiers construits s'accumulent dans la file.
      for (const [index, file] of generatedFiles.entries()) {
        const interrupted = interruption();
        if (interrupted) {
          return this.toAssemblyFailure(interrupted, archive);
        }
        outcomes.push(
          await this.buildAndAppendEntry({
            file,
            entryPath: generatedEntryPaths[index],
            archive,
            rootFolder,
          })
        );
        onProgress?.(preparedEntries.length + index + 1);
      }
      const interrupted = interruption();
      if (interrupted) {
        return this.toAssemblyFailure(interrupted, archive);
      }
      const failedDownloads = outcomes.flatMap((outcome) =>
        outcome.kind === 'failed' ? [outcome.missing] : []
      );
      const appendedFileCount = outcomes.filter(
        (outcome) => outcome.kind === 'appended'
      ).length;

      buildArchiveManifests({ arborescence, failedDownloads }).forEach(
        (entry) =>
          archive.append(entry.content, {
            name: entry.name,
            prefix: rootFolder,
          })
      );

      const finalizeOutcome = toSettledError(archive.finalize());

      const finalWriteError = await writeOutcome;
      if (finalWriteError) {
        return this.toAssemblyFailure(finalWriteError, archive);
      }

      const finalizeError = await finalizeOutcome;
      if (finalizeError) {
        return this.toAssemblyFailure(finalizeError, archive);
      }

      return success({ totalFiles: appendedFileCount });
    } catch (error) {
      return this.toAssemblyFailure(toError(error), archive);
    }
  }

  private toAssemblyFailure(
    error: Error,
    archive: Archiver
  ): Result<{ totalFiles: number }, ArchiveAssemblyError> {
    archive.abort();
    this.logger.error(`Archive assembly interrupted: ${error.message}`);
    return failure(ArchiveAssemblyErrorEnum.ARCHIVE_ASSEMBLY_FAILED, error);
  }

  private async downloadAndAppendEntry({
    entry,
    archive,
    rootFolder,
  }: {
    entry: PreparedFileEntry;
    archive: Archiver;
    rootFolder?: string;
  }): Promise<DownloadOutcome> {
    const streamResult = await this.documentStorage.getDocumentStream({
      bucketId: entry.bucketId,
      key: entry.key,
    });
    if (!streamResult.success) {
      return {
        kind: 'failed',
        missing: {
          filename: entry.filename,
          emplacement: entry.emplacement,
          raison: FILE_DOWNLOAD_FAILED,
        },
      };
    }
    archive.append(streamResult.data, {
      name: entry.entryPath,
      prefix: rootFolder,
    });
    return { kind: 'appended' };
  }

  private async buildAndAppendEntry({
    file,
    entryPath,
    archive,
    rootFolder,
  }: {
    file: GeneratedArchiveFile;
    entryPath: string;
    archive: Archiver;
    rootFolder?: string;
  }): Promise<DownloadOutcome> {
    const missing = (raison: string): DownloadOutcome => ({
      kind: 'failed',
      missing: {
        filename: file.filename,
        emplacement: file.folderSegments.join('/'),
        raison,
      },
    });
    let built: Awaited<ReturnType<GeneratedArchiveFile['build']>>;
    try {
      built = await file.build();
    } catch (error) {
      this.logger.error(
        `Construction de ${entryPath} impossible : ${getErrorMessage(error)}`
      );
      return missing(FILE_BUILD_FAILED);
    }
    if (!built.success) {
      return missing(built.error);
    }
    archive.append(built.data, { name: entryPath, prefix: rootFolder });
    return { kind: 'appended' };
  }
}
