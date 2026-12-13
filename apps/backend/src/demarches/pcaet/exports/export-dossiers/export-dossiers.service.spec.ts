import { buildRequesterUser } from '@tet/backend/users/models/auth.models';
import type { PermissionService } from '@tet/backend/users/authorizations/permission.service';
import type { DatabaseService } from '@tet/backend/utils/database/database.service';
import { failure, success } from '@tet/backend/utils/result.type';
import { Workbook } from 'exceljs';
import { describe, expect, it, vi } from 'vitest';
import type { ListDossiersInstructionService } from '../../list-dossiers-instruction/list-dossiers-instruction.service';
import type { DossierInstructionLigne } from '../../list-dossiers-instruction/list-dossiers-instruction.output';
import type { DemarchePcaetTrackingService } from '../../shared/tracking/demarche-pcaet-tracking.service';
import type { BuildDemarchePcaetWorkbooksService } from '../build-workbooks/build-demarche-pcaet-workbooks.service';
import type { DemarchePcaetExportRepository } from '../demarche-pcaet-export.repository';
import { exportDossiersInputSchema } from './export-dossiers.input';
import { EXPORT_DOSSIERS_MAX_DEPOTS } from './export-dossiers.rules';
import { ExportDossiersService } from './export-dossiers.service';
import { makeLigne } from './export-dossiers.test-fixture';
import { SelectDossiersToExportService } from './select-dossiers-to-export.service';

const user = buildRequesterUser('00000000-0000-0000-0000-000000000001');
const input = exportDossiersInputSchema.parse({
  collectiviteId: 99,
  statuts: [],
});

/** Un dépôt transmis au service, sans export figé : relu en base. */
const transmis = (id: number) =>
  makeLigne({
    nom: `Agglo ${id}`,
    collectiviteId: id,
    demarcheId: id,
    demandeAvisId: id,
  });

const toServiceWithMocks = ({
  retenues,
  apiKeyAllowed = true,
  loadIndicateursData = vi.fn().mockResolvedValue(success(null)),
}: {
  retenues: DossierInstructionLigne[];
  apiKeyAllowed?: boolean;
  loadIndicateursData?: ReturnType<typeof vi.fn>;
}) => {
  const selectDossiers = vi.fn().mockResolvedValue(
    success({
      instructeurType: 'dreal',
      lignes: retenues,
      retenues,
      isRechercheApprochee: false,
      countByStatut: {},
      stats: {},
      perimetreRegions: [],
    })
  );
  const trackService = vi.fn();
  const service = new ExportDossiersService(
    {
      db: {
        select: () => ({ from: () => ({ where: async () => [] }) }),
      },
    } as unknown as DatabaseService,
    new SelectDossiersToExportService(
      {
        isApiKeyAllowed: () =>
          apiKeyAllowed ? success(undefined) : failure('UNAUTHORIZED'),
      } as unknown as PermissionService,
      { selectDossiers } as unknown as ListDossiersInstructionService
    ),
    {
      listByDemarcheIds: async () => [],
      listData: async () => new Map(),
    } as unknown as DemarchePcaetExportRepository,
    { loadIndicateursData } as unknown as BuildDemarchePcaetWorkbooksService,
    { trackService } as unknown as DemarchePcaetTrackingService
  );
  return { service, selectDossiers, trackService };
};

describe('ExportDossiersService', () => {
  it('refuse une clé d’API sans lecture des dossiers, avant toute sélection', async () => {
    const { service, selectDossiers } = toServiceWithMocks({
      retenues: [transmis(1)],
      apiKeyAllowed: false,
    });
    const result = await service.exportIndicateurs(input, { user });
    expect(result).toMatchObject({ success: false, error: 'UNAUTHORIZED' });
    expect(selectDossiers).not.toHaveBeenCalled();
  });

  it(`plafonne à ${EXPORT_DOSSIERS_MAX_DEPOTS} dépôts transmis`, async () => {
    const { service, trackService } = toServiceWithMocks({
      retenues: Array.from(
        { length: EXPORT_DOSSIERS_MAX_DEPOTS + 1 },
        (_, index) => transmis(index + 1)
      ),
    });
    const result = await service.exportIndicateurs(input, { user });
    expect(result).toMatchObject({ success: false, error: 'TOO_MANY_DEPOTS' });
    expect(trackService).not.toHaveBeenCalled();
  });

  it('compte le plafond après exclusion : les dossiers non transmis ne pèsent pas', async () => {
    const { service, trackService } = toServiceWithMocks({
      retenues: [
        ...Array.from({ length: EXPORT_DOSSIERS_MAX_DEPOTS }, (_, index) =>
          transmis(index + 1)
        ),
        makeLigne({
          collectiviteId: 9001,
          demarcheId: 9001,
          demandeAvisId: null,
        }),
        makeLigne({
          collectiviteId: 9002,
          demarcheId: null,
          demandeAvisId: null,
          demarcheStatus: null,
        }),
      ],
    });
    const result = await service.exportIndicateurs(input, { user });
    expect(result).toMatchObject({
      success: true,
      data: {
        filename: expect.stringMatching(
          new RegExp(`_${EXPORT_DOSSIERS_MAX_DEPOTS}-depots_`)
        ),
      },
    });
    expect(trackService).toHaveBeenCalledOnce();
  }, 30_000);

  it('écarte avec son motif un dépôt dont la relecture en base échoue, et exporte le reste', async () => {
    const loadIndicateursData = vi
      .fn()
      .mockImplementation(async ({ demarcheId }: { demarcheId: number }) =>
        demarcheId === 2
          ? failure('SERVER_ERROR', new Error('base indisponible'))
          : success(null)
      );
    const { service } = toServiceWithMocks({
      retenues: [transmis(1), transmis(2)],
      loadIndicateursData,
    });
    const result = await service.exportIndicateurs(input, { user });
    if (!result.success) {
      throw new Error(`Export refusé : ${result.error}`);
    }
    expect(result.data.filename).toMatch(/_1-depots_/);

    const workbook = new Workbook();
    await workbook.xlsx.load(result.data.content as unknown as ArrayBuffer);
    const perimetre: string[] = [];
    workbook.getWorksheet('Périmètre')?.eachRow((row) => {
      perimetre.push(
        (row.values as unknown[]).slice(1).filter(Boolean).join(' | ')
      );
    });
    expect(perimetre).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/^Agglo 2 \|.*\| Lecture des données impossible/),
      ])
    );
  });
});
