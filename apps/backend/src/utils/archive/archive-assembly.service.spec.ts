import { DocumentStorageErrorEnum } from '@tet/backend/utils/supabase/document-storage.errors';
import { DocumentStorageService } from '@tet/backend/utils/supabase/document-storage.service';
import { failure, success } from '@tet/backend/utils/result.type';
import { Readable, Writable } from 'node:stream';
import { describe, expect, test, vi } from 'vitest';
import { type ArchiveFolderArborescence } from './archive-arborescence.types';
import { ArchiveAssemblyErrorEnum } from './archive-assembly.errors';
import { ArchiveAssemblyService } from './archive-assembly.service';

const ABSENT_DOCUMENT_HASH = '1'.repeat(64);

const toArborescence = (
  filenames: string[] = ['deliberation.pdf']
): ArchiveFolderArborescence => ({
  files: filenames.map((filename, index) => ({
    folderSegments: [],
    filename,
    bucketId: 'collectivite-1',
    key: String(index).repeat(64),
    filesize: 4,
  })),
  linkFolders: [],
  skippedFiles: [],
});

const toDocumentStorage = (
  delaysMs: number[] = [0]
): DocumentStorageService => {
  let callCount = 0;
  return {
    getDocumentStream: async () => {
      const delay = delaysMs[callCount++] ?? 0;
      await new Promise((resolve) => setTimeout(resolve, delay));
      return success(Readable.from(['abcd']));
    },
  } as unknown as DocumentStorageService;
};

const toDocumentStorageMissing = (
  missingKeys: string[]
): DocumentStorageService =>
  ({
    getDocumentStream: async ({ key }: { key: string }) => {
      if (missingKeys.includes(key)) {
        return failure(
          DocumentStorageErrorEnum.READ_DOCUMENT_ERROR,
          new Error('document not found')
        );
      }
      return success(Readable.from(['abcd']));
    },
  } as unknown as DocumentStorageService);

const toCollectingDestination = (): Writable & { collected: Buffer[] } => {
  const collected: Buffer[] = [];
  const destination = new Writable({
    write(chunk, _encoding, callback) {
      collected.push(Buffer.from(chunk));
      callback();
    },
  });
  return Object.assign(destination, { collected });
};

const toFailingDestination = (): Writable =>
  new Writable({
    write(_chunk, _encoding, callback) {
      callback(new Error('destination unavailable'));
    },
  });

describe('ArchiveAssemblyService.assembleZipToStorage', () => {
  test('dépose l archive assemblée sous le bucket et la clé demandés', async () => {
    const storeDocument = vi.fn().mockResolvedValue(success(undefined));
    const service = new ArchiveAssemblyService({
      getDocumentStream: async () => success(Readable.from(['abcd'])),
      storeDocument,
    } as unknown as DocumentStorageService);

    const result = await service.assembleZipToStorage({
      arborescence: toArborescence(),
      bucketId: 'preuves-archives',
      key: 'archive-1.zip',
    });

    expect(result).toEqual(success({ totalFiles: 1 }));
    expect(storeDocument).toHaveBeenCalledWith(
      expect.objectContaining({
        bucketId: 'preuves-archives',
        key: 'archive-1.zip',
      })
    );
  });

  test('rend un échec quand le dépôt échoue', async () => {
    const service = new ArchiveAssemblyService({
      getDocumentStream: async () => success(Readable.from(['abcd'])),
      storeDocument: async () =>
        failure(
          DocumentStorageErrorEnum.WRITE_DOCUMENT_ERROR,
          new Error('stockage indisponible')
        ),
    } as unknown as DocumentStorageService);

    const result = await service.assembleZipToStorage({
      arborescence: toArborescence(),
      bucketId: 'preuves-archives',
      key: 'archive-1.zip',
    });

    expect(result).toMatchObject({
      success: false,
      error: ArchiveAssemblyErrorEnum.ARCHIVE_ASSEMBLY_FAILED,
    });
  });
});

describe('ArchiveAssemblyService.assembleZip', () => {
  test('écrit une archive dans la destination fournie', async () => {
    const service = new ArchiveAssemblyService(toDocumentStorage());
    const destination = toCollectingDestination();

    const result = await service.assembleZip({
      arborescence: toArborescence(),
      destination,
    });

    expect(result).toEqual(success({ totalFiles: 1 }));
    expect(Buffer.concat(destination.collected).subarray(0, 2)).toEqual(
      Buffer.from('PK')
    );
  });

  test('compte 1 fichier sur 2 quand un téléchargement échoue', async () => {
    const service = new ArchiveAssemblyService(
      toDocumentStorageMissing([ABSENT_DOCUMENT_HASH])
    );

    const result = await service.assembleZip({
      arborescence: toArborescence(['present.pdf', 'absent.pdf']),
      destination: toCollectingDestination(),
    });

    expect(result).toEqual(success({ totalFiles: 1 }));
  });

  test('suffixe un document utilisateur `liens.csv` quand la mesure porte aussi des liens', async () => {
    const service = new ArchiveAssemblyService(toDocumentStorage());
    const destination = toCollectingDestination();

    await service.assembleZip({
      arborescence: {
        files: [
          {
            folderSegments: ['mesures', 'axe-1'],
            filename: 'liens.csv',
            bucketId: 'collectivite-1',
            key: '0'.repeat(64),
            filesize: 4,
          },
        ],
        linkFolders: [
          {
            folderSegments: ['mesures', 'axe-1'],
            links: [{ titre: 'Site', url: 'https://x', commentaire: '' }],
          },
        ],
        skippedFiles: [],
      },
      destination,
    });

    expect(Buffer.concat(destination.collected).toString('utf8')).toContain(
      'mesures/axe-1/liens (2).csv'
    );
  });

  test('inscrit le fichier non téléchargé parmi les fichiers manquants', async () => {
    const service = new ArchiveAssemblyService(
      toDocumentStorageMissing([ABSENT_DOCUMENT_HASH])
    );
    const destination = toCollectingDestination();

    await service.assembleZip({
      arborescence: toArborescence(['present.pdf', 'absent.pdf']),
      destination,
    });

    expect(Buffer.concat(destination.collected).toString('utf8')).toContain(
      '/absent.pdf — Téléchargement échoué'
    );
  });

  test("rend un échec quand la destination refuse d'écrire pendant les téléchargements", async () => {
    const service = new ArchiveAssemblyService(toDocumentStorage([0, 200]));

    const result = await service.assembleZip({
      arborescence: toArborescence(['rapide.pdf', 'lent.pdf']),
      destination: toFailingDestination(),
    });

    expect(result).toMatchObject({
      success: false,
      error: ArchiveAssemblyErrorEnum.ARCHIVE_ASSEMBLY_FAILED,
    });
  });

  test('écrit les fichiers construits à la volée, et consigne ceux qui échouent', async () => {
    const service = new ArchiveAssemblyService(toDocumentStorage());
    const destination = toCollectingDestination();
    const built = vi.fn(async () => success(Buffer.from('xlsx')));

    const result = await service.assembleZip({
      arborescence: {
        ...toArborescence(['plan.xlsx']),
        generatedFiles: [
          // Homonyme d'un fichier stocké : suffixé, pas écrasé.
          { folderSegments: [], filename: 'plan.xlsx', build: built },
          {
            folderSegments: [],
            filename: 'vide.xlsx',
            build: async () => failure('Aucun plan lié'),
          },
          {
            folderSegments: [],
            filename: 'casse.xlsx',
            build: async () => {
              throw new Error('base indisponible');
            },
          },
        ],
      },
      destination,
    });

    expect(result).toEqual(success({ totalFiles: 2 }));
    expect(built).toHaveBeenCalledTimes(1);
    const zip = Buffer.concat(destination.collected).toString('utf8');
    expect(zip).toContain('plan (2).xlsx');
    expect(zip).toContain('/vide.xlsx — Aucun plan lié');
    expect(zip).toContain('/casse.xlsx — Génération échouée');
  });

  test('cesse de construire les fichiers restants quand le client se déconnecte', async () => {
    const service = new ArchiveAssemblyService(toDocumentStorage());
    const destination = toCollectingDestination();
    const first = vi.fn(async () => {
      // Le client coupe pendant la construction du premier fichier.
      destination.destroy();
      return success(Buffer.from('xlsx'));
    });
    const next = vi.fn(async () => success(Buffer.from('xlsx')));

    const result = await service.assembleZip({
      arborescence: {
        files: [],
        linkFolders: [],
        skippedFiles: [],
        generatedFiles: [
          { folderSegments: [], filename: 'un.xlsx', build: first },
          { folderSegments: [], filename: 'deux.xlsx', build: next },
          { folderSegments: [], filename: 'trois.xlsx', build: next },
        ],
      },
      destination,
    });

    expect(result).toMatchObject({
      success: false,
      error: ArchiveAssemblyErrorEnum.ARCHIVE_ASSEMBLY_FAILED,
    });
    expect(first).toHaveBeenCalledOnce();
    expect(next).not.toHaveBeenCalled();
  });
});
