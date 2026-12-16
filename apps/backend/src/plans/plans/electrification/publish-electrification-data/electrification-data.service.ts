import { Injectable, Logger } from '@nestjs/common';
import { Transaction } from '@tet/backend/utils/database/transaction.utils';
import { failure, Result, success } from '@tet/backend/utils/result.type';
import {
  ElectrificationConfig,
  electrificationConfigSchema,
  ElectrificationLaureatsConfig,
  electrificationLaureatsConfigSchema,
  PlanReferenceProgrammeEnum,
} from '@tet/domain/plans';
import { isDeepStrictEqual } from 'node:util';
import { ProgrammeDataRepository } from '../../publish-programme-data/programme-data.repository';
import { ElectrificationDataVersion } from './electrification-data-version.rules';
import { ElectrificationDataError } from './electrification-data.errors';
import { ElectrificationDataKind } from './publish-electrification-data.input';

export type ElectrificationPublicationContext = {
  publishedBy: string;
  sourceRevision?: string;
  workflowRun?: string;
};

const dataset = (kind: ElectrificationDataKind) => ({
  referenceProgramme: PlanReferenceProgrammeEnum.ELECTRIFICATION,
  kind,
});

type PublishedData = ElectrificationConfig | ElectrificationLaureatsConfig;
type DataSchema<T> = {
  safeParse: (
    input: unknown
  ) => { success: true; data: T } | { success: false };
};

/** Données publiées localement : aucune lecture de la source métier pendant un import. */
@Injectable()
export class ElectrificationDataService {
  private readonly logger = new Logger(ElectrificationDataService.name);

  constructor(private readonly publications: ProgrammeDataRepository) {}

  getCatalogue(version?: string) {
    return this.read('catalogue', electrificationConfigSchema, version);
  }

  /** Révision observée avant de préparer une publication depuis la source. */
  async getSelection(kind: ElectrificationDataKind) {
    try {
      return success(
        (await this.publications.getSelection(dataset(kind))) ?? null
      );
    } catch {
      this.logger.error('Lecture de la sélection active impossible');
      return failure('STORAGE_ERROR' as const);
    }
  }

  getLaureats(
    version?: string,
    filter?: { collectiviteId: number; tx?: Transaction }
  ) {
    return this.read(
      'laureats',
      electrificationLaureatsConfigSchema,
      version,
      filter
    );
  }

  /** Publication exacte d'un fichier validé, notamment pour restaurer une version. */
  publish(
    kind: ElectrificationDataKind,
    data: PublishedData,
    context: ElectrificationPublicationContext
  ): Promise<Result<{ version: string }, ElectrificationDataError>> {
    return this.write(kind, data, context, 'exact');
  }

  /** Contenu validé de Grist : date de première publication et relance sans écriture. */
  publishFromSource(
    kind: ElectrificationDataKind,
    data: PublishedData,
    baseRevision: string | null | undefined,
    context: ElectrificationPublicationContext
  ) {
    return this.write(kind, data, context, 'sync', baseRevision);
  }

  private async write(
    kind: ElectrificationDataKind,
    data: PublishedData,
    context: ElectrificationPublicationContext,
    mode: 'exact' | 'sync',
    baseRevision?: string | null
  ): Promise<
    Result<{ version: string; changed: boolean }, ElectrificationDataError>
  > {
    try {
      const key = dataset(kind);
      const expected =
        baseRevision === undefined
          ? (await this.publications.getSelection(key))?.revision ?? null
          : baseRevision;
      return await this.publications.withLock(key, async (tx) => {
        const current = await this.publications.getSelection(key, tx);
        const { version } = data;
        // Une version administrative peut avoir le même contenu sous un autre nom.
        if (mode === 'sync' && current && current.version !== version) {
          const active = await this.publications.getVersion(key, {
            version: current.version,
            tx,
          });
          const parsed = this.schema(kind).safeParse(active);
          if (!parsed.success || parsed.data.version !== current.version)
            return failure('INVALID_DATA');
          if (ElectrificationDataVersion.identify(parsed.data) === version)
            return success({ version: current.version, changed: false });
        }
        const existing = await this.publications.getVersion(key, {
          version,
          tx,
        });
        if (existing) {
          const parsed = this.schema(kind).safeParse(existing);
          if (!parsed.success) return failure('INVALID_DATA');
          const matches =
            mode === 'sync'
              ? ElectrificationDataVersion.identify(parsed.data) === version
              : isDeepStrictEqual(
                  this.toContent(parsed.data),
                  this.toContent(data)
                );
          if (!matches) return failure('VERSION_ALREADY_EXISTS');
          if (current?.version === version)
            return success({ version, changed: false });
        }
        if ((current?.revision ?? null) !== expected)
          return failure('PUBLICATION_CONFLICT');

        const publishedAt = new Date();
        await this.publications.activate(
          key,
          { version, ...context, publishedAt },
          existing
            ? undefined
            : this.toContent(data, mode === 'sync' ? publishedAt : undefined),
          tx
        );
        return success({ version, changed: true });
      });
    } catch {
      // Les erreurs Drizzle peuvent exposer les données des lauréats
      // via les paramètres SQL.
      this.logger.error(`Publication Électrification impossible (${kind})`);
      return failure('STORAGE_ERROR');
    }
  }

  // Les dates ISO équivalentes doivent aussi correspondre après un export.
  private toContent(data: PublishedData, publishedAt?: Date) {
    if ('laureats' in data) {
      return {
        kind: 'laureats' as const,
        source: data.source,
        validFrom: publishedAt ?? new Date(data.validFrom),
        validUntil: data.validUntil === null ? null : new Date(data.validUntil),
        laureats: data.laureats,
      };
    }
    const { source, version: _version, ...payload } = data;
    return { kind: 'catalogue' as const, source, data: payload };
  }

  private schema(kind: ElectrificationDataKind): DataSchema<PublishedData> {
    return kind === 'catalogue'
      ? electrificationConfigSchema
      : electrificationLaureatsConfigSchema;
  }

  private async read<T extends PublishedData>(
    kind: ElectrificationDataKind,
    schema: DataSchema<T>,
    version?: string,
    filter?: { collectiviteId: number; tx?: Transaction }
  ): Promise<Result<T, ElectrificationDataError>> {
    try {
      const row = await this.publications.getVersion(dataset(kind), {
        version,
        ...filter,
      });
      if (!row) return failure('DATA_UNAVAILABLE');
      const parsed = schema.safeParse(row);
      return parsed.success && parsed.data.version === row.version
        ? success(parsed.data)
        : failure('INVALID_DATA');
    } catch {
      this.logger.error(`Lecture Électrification impossible (${kind})`);
      return failure('STORAGE_ERROR');
    }
  }
}
