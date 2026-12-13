import { INestApplication } from '@nestjs/common';
import { addTestCollectiviteAndUser } from '@tet/backend/collectivites/collectivites/collectivites.test-fixture';
import { indicateurValeurTable } from '@tet/backend/indicateurs/valeurs/indicateur-valeur.table';
import {
  getAuthToken,
  getAuthUserFromUserCredentials,
  getTestApp,
  getTestDatabase,
  getTestRouter,
  signTestAuthToken,
} from '@tet/backend/test';
import {
  AuthRole,
  type AuthenticatedUser,
} from '@tet/backend/users/models/auth.models';
import ConfigurationService from '@tet/backend/utils/config/configuration.service';
import { DatabaseService } from '@tet/backend/utils/database/database.service';
import type { TrpcRouter } from '@tet/backend/utils/trpc/trpc.router';
import { CollectiviteRole } from '@tet/domain/users';
import { and, eq, isNotNull } from 'drizzle-orm';
import { Workbook, type Worksheet } from 'exceljs';
import { execFileSync } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import request from 'supertest';
import { onTestFinished } from 'vitest';
import {
  completeTestDossierPcaet,
  listTestWorksheetTexts,
  pickFreeRegionCode,
} from '../../demarches-pcaet.test-fixture';
import { DepotPermissionsService } from '../../shared/depot-permissions.service';
import { demarchePcaetExportTable } from '../../shared/models/demarche-pcaet-export.table';
import { pcaetDemandeAvisTable } from '../../shared/models/pcaet-demande-avis.table';
import { exportDossiersInputSchema } from './export-dossiers.input';
import { ExportDossiersService } from './export-dossiers.service';

const ROUTE = '/demarches/pcaet/exports/dossiers/indicateurs';
const PLANS_ROUTE = '/demarches/pcaet/exports/dossiers/plans';
const VALEUR_APRES_SOUMISSION = 424242;

describe('Export des indicateurs des dossiers à instruire', () => {
  let app: INestApplication;
  let db: DatabaseService;
  let router: TrpcRouter;

  let regionCode: string;
  let drealId: number;
  let drealUser: AuthenticatedUser;
  let drealCredentials: { email: string | null; password: string };
  let autreDrealCredentials: { email: string | null; password: string };

  beforeAll(async () => {
    app = await getTestApp();
    db = await getTestDatabase(app);
    router = await getTestRouter(app);

    regionCode = await pickFreeRegionCode(db, 'dreal');
    const dreal = await addTestCollectiviteAndUser(db, {
      user: { role: CollectiviteRole.LECTURE },
      collectivite: { type: 'dreal', regionCode, nom: 'DREAL test export' },
    });
    drealId = dreal.collectivite.id;
    drealUser = getAuthUserFromUserCredentials(dreal.user);
    drealCredentials = dreal.user;

    const autreRegion = await pickFreeRegionCode(db, 'dreal').catch(
      async (error) => {
        await dreal.cleanup();
        throw error;
      }
    );
    const autreDreal = await addTestCollectiviteAndUser(db, {
      user: { role: CollectiviteRole.LECTURE },
      collectivite: {
        type: 'dreal',
        regionCode: autreRegion,
        nom: 'DREAL test export hors périmètre',
      },
    });
    autreDrealCredentials = autreDreal.user;

    return async () => {
      await db.db
        .delete(pcaetDemandeAvisTable)
        .where(eq(pcaetDemandeAvisTable.instructeurCollectiviteId, drealId));
      await autreDreal.cleanup();
      await dreal.cleanup();
      await app.close();
    };
  });

  /** Un dépôt complet de la région de la DREAL, transmis pour avis. */
  const createDepotTransmis = async (nom: string) => {
    const fixture = await addTestCollectiviteAndUser(db, {
      user: { role: CollectiviteRole.EDITION },
      collectivite: { regionCode, nom },
    });
    const caller = router.createCaller({
      user: getAuthUserFromUserCredentials(fixture.user),
    });
    const collectiviteId = fixture.collectivite.id;
    const { id: demarcheId } = await caller.demarches.pcaet.create({
      collectiviteId,
    });
    await completeTestDossierPcaet(db, { collectiviteId, demarcheId });
    await caller.demarches.pcaet.transmettrePourAvis({
      collectiviteId,
      demarcheId,
    });
    return { collectiviteId, demarcheId };
  };

  /** Les lignes d'un onglet, en textes de cellule. */
  const listRows = (workbook: Workbook, name: string): string[][] => {
    const rows: string[][] = [];
    (workbook.getWorksheet(name) as Worksheet).eachRow((row) => {
      const texts: string[] = [];
      row.eachCell((cell) => texts.push(cell.text));
      rows.push(texts);
    });
    return rows;
  };

  /**
   * Les données de la ligne `indicateurs` d'une démarche. Sans données, la
   * ligne garde un classeur stocké, comme un dépôt figé avant la PR 1.
   */
  const setFrozenData = async (demarcheId: number, data: unknown) =>
    db.db
      .update(demarchePcaetExportTable)
      .set({
        data: data as never,
        ...(data === null ? { storagePath: `test/${demarcheId}.xlsx` } : {}),
      })
      .where(
        and(
          eq(demarchePcaetExportTable.demarcheId, demarcheId),
          eq(demarchePcaetExportTable.type, 'indicateurs')
        )
      );

  const exportIndicateurs = async (
    user: AuthenticatedUser,
    input: Partial<Parameters<typeof exportDossiersInputSchema.parse>[0]> = {}
  ) => {
    const result = await app.get(ExportDossiersService).exportIndicateurs(
      exportDossiersInputSchema.parse({
        collectiviteId: drealId,
        statuts: [],
        ...input,
      }),
      { user }
    );
    if (!result.success) {
      return result;
    }
    const workbook = new Workbook();
    await workbook.xlsx.load(result.data.content as unknown as ArrayBuffer);
    return { success: true as const, filename: result.data.filename, workbook };
  };

  test('exporte les valeurs instruites, la base à défaut, et écarte ce que la liste ne lui ouvre pas', async () => {
    const fige = await createDepotTransmis('Agglo export figé');
    const provisoire = await createDepotTransmis('Agglo export provisoire');
    const nonSaisi = await createDepotTransmis('Agglo export non saisi');

    // Une valeur figée à la transmission, que l'export doit rendre.
    const [frozenRow] = await db.db
      .select({ data: demarchePcaetExportTable.data })
      .from(demarchePcaetExportTable)
      .where(
        and(
          eq(demarchePcaetExportTable.demarcheId, fige.demarcheId),
          eq(demarchePcaetExportTable.type, 'indicateurs')
        )
      );
    const valeurFigee = frozenRow?.data?.indicateurs
      .flatMap(({ valeurs }) => valeurs)
      .find(({ resultat }) => resultat !== null)?.resultat;
    expect(valeurFigee).toEqual(expect.any(Number));

    // Modifiées après la transmission : l'export garde ce qui a été instruit
    // pour le dépôt figé, et lit la base pour le provisoire.
    const modifierValeurs = (collectiviteId: number) =>
      db.db
        .update(indicateurValeurTable)
        .set({ resultat: VALEUR_APRES_SOUMISSION })
        .where(
          and(
            eq(indicateurValeurTable.collectiviteId, collectiviteId),
            isNotNull(indicateurValeurTable.resultat)
          )
        );
    await modifierValeurs(fige.collectiviteId);
    await modifierValeurs(provisoire.collectiviteId);
    // Sans export figé : la base, provisoire tant que rien n'est publié.
    await db.db
      .delete(demarchePcaetExportTable)
      .where(eq(demarchePcaetExportTable.demarcheId, provisoire.demarcheId));
    // Transmis sans saisir la DREAL : elle ne le lit pas.
    await db.db
      .delete(pcaetDemandeAvisTable)
      .where(
        and(
          eq(pcaetDemandeAvisTable.demarcheId, nonSaisi.demarcheId),
          eq(pcaetDemandeAvisTable.instructeurCollectiviteId, drealId)
        )
      );

    const result = await exportIndicateurs(drealUser);
    if (!result.success) {
      throw new Error(`Export refusé : ${result.error}`);
    }
    const { workbook, filename } = result;
    expect(filename).toMatch(
      /^PCAET_Indicateurs_2-depots_\d{4}-\d{2}-\d{2}\.xlsx$/
    );

    const perimetre = listTestWorksheetTexts(workbook, 'Périmètre');
    expect(perimetre).toEqual(
      expect.arrayContaining([
        'Dépôts exportés (2)',
        'Figées à la transmission pour avis',
        'Provisoires (à ce jour, modifiables)',
        'Dépôt non transmis à ce service',
      ])
    );
    const indexExclus = perimetre.indexOf('Dossiers non exportés (1)');
    expect(indexExclus).toBeGreaterThan(-1);
    expect(perimetre.slice(indexExclus)).toContain('Agglo export non saisi');

    const ges = listTestWorksheetTexts(workbook, 'Émissions GES');
    expect(ges).toContain('Agglo export figé');
    expect(ges).toContain('Agglo export provisoire');
    expect(ges).not.toContain('Agglo export non saisi');
    const donnees = listRows(workbook, 'Données');
    const valeursDe = (nom: string) =>
      donnees.filter(([collectivite]) => collectivite === nom).flat();
    // Le figé rend sa valeur instruite, pas celle du jour…
    expect(valeursDe('Agglo export figé')).toContain(String(valeurFigee));
    expect(valeursDe('Agglo export figé')).not.toContain(
      String(VALEUR_APRES_SOUMISSION)
    );
    // … le provisoire relit la base.
    expect(valeursDe('Agglo export provisoire')).toContain(
      String(VALEUR_APRES_SOUMISSION)
    );

    // Mêmes lignes que la liste filtrée, toutes pages confondues.
    const liste = await router
      .createCaller({ user: drealUser })
      .demarches.pcaet.listDossiersInstruction({
        collectiviteId: drealId,
        statuts: [],
        limit: 200,
      });
    expect(liste.total).toBe(3);

    // Une ligne avec saisine est exactement un dossier que la DREAL consulte.
    const permissions = app.get(DepotPermissionsService);
    for (const item of liste.items) {
      const consultable =
        item.demandeAvisId === null
          ? item.demarcheId === null
            ? null
            : await permissions.canConsulterDossier(
                { demarcheId: item.demarcheId },
                { user: drealUser }
              )
          : await permissions.canConsulterDossier(
              { demandeAvisId: item.demandeAvisId },
              { user: drealUser }
            );
      expect(consultable?.success ?? false).toBe(item.demandeAvisId !== null);
    }

    // Un filtre resserre l'export comme la liste.
    const filtre = await exportIndicateurs(drealUser, {
      collectiviteIds: [fige.collectiviteId],
    });
    expect(filtre).toMatchObject({
      success: true,
      filename: expect.stringMatching(/_1-depots_/),
    });
  });

  test('écarte, avec leur motif, les dépôts figés non repris ou illisibles', async () => {
    const nonRepris = await createDepotTransmis('Agglo export non repris');
    const illisible = await createDepotTransmis('Agglo export illisible');
    await setFrozenData(nonRepris.demarcheId, null);
    await setFrozenData(illisible.demarcheId, { version: 99 });

    const result = await exportIndicateurs(drealUser, {
      collectiviteIds: [nonRepris.collectiviteId, illisible.collectiviteId],
    });
    if (!result.success) {
      throw new Error(`Export refusé : ${result.error}`);
    }
    expect(result.filename).toMatch(/_0-depots_/);
    const exclus = listRows(result.workbook, 'Périmètre').map((row) =>
      row.join(' | ')
    );
    expect(exclus).toEqual(
      expect.arrayContaining([
        expect.stringMatching(
          /^Agglo export non repris \|.*\| Données figées pas encore reprises/
        ),
        expect.stringMatching(
          /^Agglo export illisible \|.*\| Données figées illisibles$/
        ),
      ])
    );
    expect(listTestWorksheetTexts(result.workbook, 'Données')).not.toContain(
      'Agglo export non repris'
    );
  });

  test('par HTTP : réservé aux membres du service, et à un utilisateur', async () => {
    const drealToken = await getAuthToken({
      email: drealCredentials.email ?? '',
      password: drealCredentials.password,
    });
    const response = await request(app.getHttpServer())
      .post(ROUTE)
      .set('Authorization', `Bearer ${drealToken}`)
      .send({ collectiviteId: drealId, statuts: [] })
      .responseType('blob')
      .expect(200);
    expect(response.headers['content-type']).toContain('spreadsheetml');
    expect(response.headers['content-disposition']).toMatch(
      /PCAET_Indicateurs_\d+-depots_/
    );

    const autreToken = await getAuthToken({
      email: autreDrealCredentials.email ?? '',
      password: autreDrealCredentials.password,
    });
    const serviceRoleToken = signTestAuthToken(
      { role: AuthRole.SERVICE_ROLE },
      app.get(ConfigurationService).get('SUPABASE_JWT_SECRET')
    );
    // Mêmes refus pour le classeur et pour l'archive des plans.
    for (const route of [ROUTE, PLANS_ROUTE]) {
      await request(app.getHttpServer())
        .post(route)
        .set('Authorization', `Bearer ${autreToken}`)
        .send({ collectiviteId: drealId })
        .expect(403);

      await request(app.getHttpServer())
        .post(route)
        .set('Authorization', `Bearer ${serviceRoleToken}`)
        .send({ collectiviteId: drealId })
        .expect(401);

      await request(app.getHttpServer())
        .post(route)
        .set('Authorization', `Bearer ${drealToken}`)
        .send({ collectiviteId: 'abc' })
        .expect(400);
    }
  });

  test('archive des plans : le figé depuis le stockage, le plan du jour à défaut, et le manifeste des absents', async () => {
    const fige = await createDepotTransmis('Agglo zip figé');
    const duJour = await createDepotTransmis('Agglo zip du jour');
    const sansPlan = await createDepotTransmis('Agglo zip sans plan');
    // Sans export figé : le plan se construit sur l'état du jour.
    await db.db
      .delete(demarchePcaetExportTable)
      .where(eq(demarchePcaetExportTable.demarcheId, duJour.demarcheId));
    // Une transition qui n'a figé aucun plan : rien à reprendre du jour.
    await db.db
      .delete(demarchePcaetExportTable)
      .where(
        and(
          eq(demarchePcaetExportTable.demarcheId, sansPlan.demarcheId),
          eq(demarchePcaetExportTable.type, 'plan')
        )
      );

    const drealToken = await getAuthToken({
      email: drealCredentials.email ?? '',
      password: drealCredentials.password,
    });
    const response = await request(app.getHttpServer())
      .post(PLANS_ROUTE)
      .set('Authorization', `Bearer ${drealToken}`)
      .send({
        collectiviteId: drealId,
        collectiviteIds: [
          fige.collectiviteId,
          duJour.collectiviteId,
          sansPlan.collectiviteId,
        ],
      })
      .responseType('blob')
      .expect(200);
    expect(response.headers['content-type']).toContain('application/zip');
    expect(response.headers['content-disposition']).toMatch(
      /PCAET_Plans_2-depots_/
    );

    const directory = await mkdtemp(join(tmpdir(), 'plans-pcaet-e2e-'));
    onTestFinished(() => rm(directory, { recursive: true, force: true }));
    const archivePath = join(directory, 'plans.zip');
    await writeFile(archivePath, response.body);
    const entries = execFileSync('unzip', ['-Z1', archivePath], {
      encoding: 'utf-8',
    })
      .trim()
      .split('\n');
    expect(entries).toEqual(
      expect.arrayContaining([
        expect.stringMatching(
          /^PCAET_Agglo zip fige_Plan_transmis-pour-avis_.*\.xlsx$/
        ),
        expect.stringMatching(
          /^PCAET_Agglo zip du jour_Plan_\d{4}-\d{2}-\d{2}\.xlsx$/
        ),
        'depots-sans-plan.txt',
      ])
    );
    expect(entries).toHaveLength(3);
    expect(
      execFileSync('unzip', ['-p', archivePath, 'depots-sans-plan.txt'], {
        encoding: 'utf-8',
      })
    ).toBe('Agglo zip sans plan — Aucun plan lié à la soumission\n');

    for (const entry of entries.filter((name) => name.endsWith('.xlsx'))) {
      const workbook = new Workbook();
      await workbook.xlsx.load(
        execFileSync('unzip', [
          '-p',
          archivePath,
          entry,
        ]) as unknown as ArrayBuffer
      );
      expect(workbook.worksheets.length).toBeGreaterThan(0);
    }
  });
});
