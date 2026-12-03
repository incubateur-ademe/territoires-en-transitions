import { INestApplication } from '@nestjs/common';
import { addTestCollectiviteAndUser } from '@tet/backend/collectivites/collectivites/collectivites.test-fixture';
import { demarchePcaetCollectiviteCouverteTable } from '@tet/backend/demarches/shared/models/demarche-pcaet-collectivite-couverte.table';
import { demarcheTable } from '@tet/backend/demarches/shared/models/demarche.table';
import { indicateurValeurTable } from '@tet/backend/indicateurs/valeurs/indicateur-valeur.table';
import { ficheActionTable } from '@tet/backend/plans/fiches/shared/models/fiche-action.table';
import {
  getAuthToken,
  getAuthUserFromUserCredentials,
  getTestApp,
  getTestDatabase,
  getServiceRoleUser,
  getTestRouter,
  signTestAuthToken,
} from '@tet/backend/test';
import {
  AuthRole,
  type AuthenticatedUser,
} from '@tet/backend/users/models/auth.models';
import ConfigurationService from '@tet/backend/utils/config/configuration.service';
import { DatabaseService } from '@tet/backend/utils/database/database.service';
import { DocumentStorageService } from '@tet/backend/utils/supabase/document-storage.service';
import type { TrpcRouter } from '@tet/backend/utils/trpc/trpc.router';
import type { PcaetDiagnosticExport } from '@tet/domain/demarches';
import { CollectiviteRole } from '@tet/domain/users';
import { and, eq, isNotNull } from 'drizzle-orm';
import { Workbook } from 'exceljs';
import request from 'supertest';
import {
  addTestFichePcaet,
  attachTestPlanToDemarchePcaet,
  completeTestDiagnosticPcaet,
  completeTestDossierPcaet,
  listTestWorksheetTexts,
  pickFreeRegionCode,
  publierTestDemarchePcaet,
} from '../../demarches-pcaet.test-fixture';
import { demarchePcaetExportTable } from '../../shared/models/demarche-pcaet-export.table';
import { exportDiagnosticXLSX } from '../build-workbooks/export-diagnostic.xlsx';
import { DEMARCHE_PCAET_EXPORTS_BUCKET } from '../demarche-pcaet-exports-storage.service';
import { pcaetDemandeAvisTable } from '../../shared/models/pcaet-demande-avis.table';
import type { DemarchePcaetExportRef } from './demarche-pcaet-exports.input';
import { DownloadDemarchePcaetExportService } from './download-demarche-pcaet-export.service';

const PLAN_NOM = 'Plan climat';
const FICHE_VISIBLE = 'Rénover les écoles';
const FICHE_RESTREINTE = 'Fiche confidentielle';

describe('Classeurs du dépôt PCAET (demarches.pcaet.exports)', () => {
  let app: INestApplication;
  let db: DatabaseService;
  let router: TrpcRouter;

  /** Une DREAL et son agente, dans une région libre : la transmission la saisit. */
  let regionCode: string;
  let drealUser: AuthenticatedUser;
  let drealId: number;
  /** Une DREAL d'une autre région : jamais saisie. */
  let autreDrealUser: AuthenticatedUser;

  /** Une DREAL dans une région libre, et son agente. */
  const addTestDreal = async (nom: string) => {
    const regionCode = await pickFreeRegionCode(db, 'dreal');
    const dreal = await addTestCollectiviteAndUser(db, {
      user: { role: CollectiviteRole.LECTURE },
      collectivite: { type: 'dreal', regionCode, nom },
    });
    return { ...dreal, regionCode };
  };

  beforeAll(async () => {
    app = await getTestApp();
    db = await getTestDatabase(app);
    router = await getTestRouter(app);

    const dreal = await addTestDreal('DREAL test exports');
    regionCode = dreal.regionCode;
    drealUser = getAuthUserFromUserCredentials(dreal.user);
    drealId = dreal.collectivite.id;

    // Si la seconde échoue, le teardown n'est jamais enregistré : la première
    // est libérée ici, pour que sa région ne reste pas prise.
    const autreDreal = await addTestDreal(
      'DREAL test exports hors périmètre'
    ).catch(async (error) => {
      await dreal.cleanup();
      throw error;
    });
    autreDrealUser = getAuthUserFromUserCredentials(autreDreal.user);

    return async () => {
      await db.db
        .delete(pcaetDemandeAvisTable)
        .where(eq(pcaetDemandeAvisTable.instructeurCollectiviteId, drealId));
      await autreDreal.cleanup();
      await dreal.cleanup();
      await app.close();
    };
  });

  /**
   * Un dépôt complet, déposé dans la région de la DREAL, avec un plan « Plan
   * climat » qui porte une fiche visible et, au choix, une fiche restreinte.
   */
  const createDepot = async ({
    withFicheRestreinte = true,
  }: { withFicheRestreinte?: boolean } = {}) => {
    const fixture = await addTestCollectiviteAndUser(db, {
      user: { role: CollectiviteRole.EDITION },
      collectivite: { regionCode, nom: 'Agglo test exports' },
    });
    const user = getAuthUserFromUserCredentials(fixture.user);
    const caller = router.createCaller({ user });
    const collectiviteId = fixture.collectivite.id;
    const demarche = await caller.demarches.pcaet.create({ collectiviteId });
    const demarcheId = demarche.id;
    await completeTestDossierPcaet(db, { collectiviteId, demarcheId });
    const plan = await attachTestPlanToDemarchePcaet(db, {
      collectiviteId,
      demarcheId,
      nom: PLAN_NOM,
    });
    await addTestFichePcaet(caller, {
      collectiviteId,
      titre: FICHE_VISIBLE,
      axeId: plan.id,
    });
    const restreinteId = withFicheRestreinte
      ? await addTestFichePcaet(caller, {
          collectiviteId,
          titre: FICHE_RESTREINTE,
          restreint: true,
          axeId: plan.id,
        })
      : null;

    return {
      user,
      credentials: fixture.user,
      caller,
      collectiviteId,
      demarcheId,
      plan,
      restreinteId,
    };
  };

  /** Les résultats du dépôt, modifiés après sa soumission. */
  const setResultatsApresSoumission = async (collectiviteId: number) => {
    await db.db
      .update(indicateurValeurTable)
      .set({ resultat: 424242 })
      .where(
        and(
          eq(indicateurValeurTable.collectiviteId, collectiviteId),
          isNotNull(indicateurValeurTable.resultat)
        )
      );
  };

  const transmettre = async ({
    caller,
    collectiviteId,
    demarcheId,
  }: {
    caller: ReturnType<TrpcRouter['createCaller']>;
    collectiviteId: number;
    demarcheId: number;
  }): Promise<number> => {
    await caller.demarches.pcaet.transmettrePourAvis({
      collectiviteId,
      demarcheId,
    });
    const [demande] = await db.db
      .select({ id: pcaetDemandeAvisTable.id })
      .from(pcaetDemandeAvisTable)
      .where(
        and(
          eq(pcaetDemandeAvisTable.demarcheId, demarcheId),
          eq(pcaetDemandeAvisTable.instructeurCollectiviteId, drealId)
        )
      );
    if (!demande) {
      throw new Error(
        `La DREAL de test n'a pas été saisie (démarche ${demarcheId})`
      );
    }
    return demande.id;
  };

  /** Un membre d'un EPCI que couvre le dépôt : il lit sans fiche restreinte. */
  const addMembreCouvert = async (demarcheId: number) => {
    const epci = await addTestCollectiviteAndUser(db, {
      user: { role: CollectiviteRole.LECTURE },
      collectivite: { natureInsee: 'CC', nom: 'CC test exports couverte' },
    });
    await db.db
      .insert(demarchePcaetCollectiviteCouverteTable)
      .values({ demarcheId, collectiviteId: epci.collectivite.id });
    const user = getAuthUserFromUserCredentials(epci.user);
    return { user, caller: router.createCaller({ user }), epci };
  };

  /** Le classeur tel que le contrôleur l'enverra, ou l'échec du service. */
  const download = async (
    user: AuthenticatedUser,
    ref: DemarchePcaetExportRef,
    type: 'plan' | 'indicateurs'
  ) => {
    const result = await app
      .get(DownloadDemarchePcaetExportService)
      .download({ ref, type }, { user });
    if (!result.success) {
      return result;
    }
    const { content, filename } = result.data;
    const buffer = Buffer.isBuffer(content)
      ? content
      : Buffer.concat(await content.toArray());
    const workbook = new Workbook();
    await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
    return { success: true as const, filename, workbook };
  };

  /** Comme `download`, mais un échec fait échouer le test. */
  const downloadOk = async (
    user: AuthenticatedUser,
    ref: DemarchePcaetExportRef,
    type: 'plan' | 'indicateurs'
  ) => {
    const result = await download(user, ref, type);
    if (!result.success) {
      throw new Error(`Téléchargement refusé : ${result.error}`);
    }
    return result;
  };

  /**
   * Simule un dépôt publié avant la génération à la soumission : aucun export
   * figé.
   */
  const setStatusWithoutExports = (demarcheId: number, status: 'publie') =>
    db.db
      .update(demarcheTable)
      .set({ status })
      .where(eq(demarcheTable.id, demarcheId));

  describe('accès', () => {
    test("l'instructeur saisi reçoit l'export figé complet, une DREAL hors périmètre est refusée", async () => {
      const depot = await createDepot();
      const demandeAvisId = await transmettre(depot);

      const drealCaller = router.createCaller({ user: drealUser });
      expect(
        await drealCaller.demarches.pcaet.exports.list({ demandeAvisId })
      ).toEqual({
        plan: {
          source: 'snapshot',
          transition: 'transmettre_pour_avis',
          createdAt: expect.any(String),
        },
        indicateurs: {
          source: 'snapshot',
          transition: 'transmettre_pour_avis',
          createdAt: expect.any(String),
        },
      });
      const { workbook, filename } = await downloadOk(
        drealUser,
        { demandeAvisId },
        'plan'
      );
      expect(filename).toMatch(/_Plan_transmis-pour-avis_/);
      expect(listTestWorksheetTexts(workbook, PLAN_NOM)).toContain(
        FICHE_RESTREINTE
      );

      const autreCaller = router.createCaller({ user: autreDrealUser });
      await expect(
        autreCaller.demarches.pcaet.exports.list({ demandeAvisId })
      ).rejects.toThrow(/permissions/);
      expect(
        await download(autreDrealUser, { demandeAvisId }, 'plan')
      ).toMatchObject({ success: false, error: 'UNAUTHORIZED' });
    });

    test('refuse un utilisateur sans lien avec la collectivité déposante', async () => {
      const depot = await createDepot({ withFicheRestreinte: false });
      await transmettre(depot);

      const tiersCaller = router.createCaller({ user: autreDrealUser });
      await expect(
        tiersCaller.demarches.pcaet.exports.list({
          demarcheId: depot.demarcheId,
          collectiviteId: depot.collectiviteId,
        })
      ).rejects.toThrow(/permissions/);
    });
  });

  describe('membre d’un EPCI couvert', () => {
    test('reçoit le plan sans les fiches restreintes, et les indicateurs', async () => {
      const depot = await createDepot();
      await transmettre(depot);
      const membre = await addMembreCouvert(depot.demarcheId);
      const ref = {
        demarcheId: depot.demarcheId,
        collectiviteId: depot.collectiviteId,
      };

      const { workbook } = await downloadOk(membre.user, ref, 'plan');
      const textes = listTestWorksheetTexts(workbook, PLAN_NOM);
      expect(textes).toContain(FICHE_VISIBLE);
      expect(textes).not.toContain(FICHE_RESTREINTE);

      const indicateurs = await downloadOk(membre.user, ref, 'indicateurs');
      expect(indicateurs.workbook.worksheets.map(({ name }) => name)).toEqual([
        'Indicateurs',
        'Vulnérabilité',
      ]);

      // La déposante, elle, reçoit le plan complet.
      const complet = await downloadOk(depot.user, ref, 'plan');
      expect(listTestWorksheetTexts(complet.workbook, PLAN_NOM)).toContain(
        FICHE_RESTREINTE
      );
    });

    test('reçoit le plan complet quand aucune fiche n’est restreinte', async () => {
      const depot = await createDepot({ withFicheRestreinte: false });
      await transmettre(depot);
      const membre = await addMembreCouvert(depot.demarcheId);

      const { workbook } = await downloadOk(
        membre.user,
        { demarcheId: depot.demarcheId, collectiviteId: depot.collectiviteId },
        'plan'
      );
      expect(listTestWorksheetTexts(workbook, PLAN_NOM)).toContain(
        FICHE_VISIBLE
      );
    });

    test('après publication, reçoit le plan de la publication et non la variante de la transmission', async () => {
      const depot = await createDepot();
      await transmettre(depot);
      // Rendue visible entre la transmission et la publication : la
      // publication ne produit pas de variante.
      await db.db
        .update(ficheActionTable)
        .set({ restreint: false })
        .where(eq(ficheActionTable.id, depot.restreinteId as number));
      await publierTestDemarchePcaet(app, db, depot.caller, depot);
      const membre = await addMembreCouvert(depot.demarcheId);
      const ref = {
        demarcheId: depot.demarcheId,
        collectiviteId: depot.collectiviteId,
      };

      expect(await membre.caller.demarches.pcaet.exports.list(ref)).toEqual({
        plan: {
          source: 'snapshot',
          transition: 'publier',
          createdAt: expect.any(String),
        },
        indicateurs: {
          source: 'snapshot',
          transition: 'publier',
          createdAt: expect.any(String),
        },
      });
      const { workbook, filename } = await downloadOk(membre.user, ref, 'plan');
      expect(filename).toMatch(/_Plan_publie_/);
      expect(listTestWorksheetTexts(workbook, PLAN_NOM)).toContain(
        FICHE_RESTREINTE
      );
    });
  });

  describe('export figé', () => {
    test("après publication, sert l'export figé de la publication", async () => {
      const depot = await createDepot({ withFicheRestreinte: false });
      const demandeAvisId = await transmettre(depot);
      await publierTestDemarchePcaet(app, db, depot.caller, depot);

      const list = await router
        .createCaller({ user: drealUser })
        .demarches.pcaet.exports.list({ demandeAvisId });
      expect(list.plan).toMatchObject({
        source: 'snapshot',
        transition: 'publier',
      });
      expect(list.indicateurs).toMatchObject({
        source: 'snapshot',
        transition: 'publier',
      });
    });

    test('sert les données figées, pas celles du jour', async () => {
      const depot = await createDepot({ withFicheRestreinte: false });
      await transmettre(depot);
      const ref = {
        demarcheId: depot.demarcheId,
        collectiviteId: depot.collectiviteId,
      };

      // Une valeur modifiée après la transmission n'entre pas dans l'export
      // figé : il garde le diagnostic transmis.
      await setResultatsApresSoumission(depot.collectiviteId);
      const fige = await downloadOk(depot.user, ref, 'indicateurs');
      expect(fige.filename).toMatch(
        /^PCAET_Agglo test exports_Indicateurs_transmis-pour-avis_\d{4}-\d{2}-\d{2}\.xlsx$/
      );
      expect(
        listTestWorksheetTexts(fige.workbook, 'Indicateurs')
      ).not.toContain('424242');
    });

    /**
     * Ramène la ligne `indicateurs` d'un dépôt transmis à l'état d'avant les
     * données : un classeur stocké (`content`, rendu des données transmises par
     * défaut ; `null` pour un fichier absent du stockage) et pas de données.
     */
    const freezeAsLegacy = async (
      depot: Awaited<ReturnType<typeof createDepot>>,
      { missingFile = false }: { missingFile?: boolean } = {}
    ) => {
      const ligneIndicateurs = and(
        eq(demarchePcaetExportTable.demarcheId, depot.demarcheId),
        eq(demarchePcaetExportTable.type, 'indicateurs')
      );
      const [ligne] = await db.db
        .select()
        .from(demarchePcaetExportTable)
        .where(ligneIndicateurs);
      const transmis = ligne.data;
      if (transmis === null) {
        throw new Error('La transmission aurait dû figer les données');
      }

      const storagePath = `${depot.demarcheId}/transmettre_pour_avis/reprise/indicateurs.xlsx`;
      if (!missingFile) {
        const storage = app.get(DocumentStorageService);
        const stored = await storage.storeDocument({
          bucketId: DEMARCHE_PCAET_EXPORTS_BUCKET,
          key: storagePath,
          contentType:
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
          content: await exportDiagnosticXLSX(transmis),
        });
        expect(stored.success).toBe(true);
        onTestFinished(async () => {
          await storage.removeDocument({
            bucketId: DEMARCHE_PCAET_EXPORTS_BUCKET,
            key: storagePath,
          });
        });
      }
      await db.db
        .update(demarchePcaetExportTable)
        .set({ data: null, storagePath })
        .where(ligneIndicateurs);

      const readData = async () => {
        const [row] = await db.db
          .select({ data: demarchePcaetExportTable.data })
          .from(demarchePcaetExportTable)
          .where(ligneIndicateurs);
        return row.data;
      };
      return { ligne, transmis, readData };
    };

    const backfill = (dryRun: boolean) =>
      router
        .createCaller({ user: getServiceRoleUser() })
        .demarches.pcaet.exports.backfillIndicateursData({ dryRun });
    const rowOf = (
      report: Awaited<ReturnType<typeof backfill>>,
      exportId: number
    ) => report.rows.find((row) => row.exportId === exportId);

    test('figés avant les données : sert le classeur stocké, que la reprise relit en données', async () => {
      const depot = await createDepot({ withFicheRestreinte: false });
      await transmettre(depot);
      const ref = {
        demarcheId: depot.demarcheId,
        collectiviteId: depot.collectiviteId,
      };
      const { ligne, transmis, readData } = await freezeAsLegacy(depot);

      // La base a bougé depuis : le classeur stocké est servi, pas elle.
      await setResultatsApresSoumission(depot.collectiviteId);
      const servi = await downloadOk(depot.user, ref, 'indicateurs');
      expect(servi.filename).toBe(ligne.filename);
      expect(
        listTestWorksheetTexts(servi.workbook, 'Indicateurs')
      ).not.toContain('424242');

      // Dry-run : rien n'est écrit, l'écart à la base est signalé.
      expect(rowOf(await backfill(true), ligne.id)).toMatchObject({
        status: 'would_fill',
        matchesLiveData: false,
      });
      expect(await readData()).toBeNull();

      // La reprise retrouve les données transmises, pas celles du jour.
      expect(rowOf(await backfill(false), ligne.id)).toMatchObject({
        status: 'filled',
      });
      expect(await readData()).toEqual(transmis);

      // Rejouée, elle n'a plus rien à reprendre.
      expect(rowOf(await backfill(false), ligne.id)).toBeUndefined();
    });

    test("reprise : une ligne en échec n'empêche pas les autres et reste sans données", async () => {
      const [depotOk, depotKo] = await Promise.all([
        createDepot({ withFicheRestreinte: false }),
        createDepot({ withFicheRestreinte: false }),
      ]);
      await transmettre(depotOk);
      await transmettre(depotKo);
      const ok = await freezeAsLegacy(depotOk);
      const ko = await freezeAsLegacy(depotKo, { missingFile: true });

      const report = await backfill(false);

      expect(rowOf(report, ko.ligne.id)).toMatchObject({ status: 'error' });
      expect(await ko.readData()).toBeNull();
      expect(rowOf(report, ok.ligne.id)).toMatchObject({ status: 'filled' });
      expect(await ok.readData()).toEqual(ok.transmis);
    });

    test('reprise : réservée au service role', async () => {
      const depot = await createDepot({ withFicheRestreinte: false });

      await expect(
        router
          .createCaller({ user: depot.user })
          .demarches.pcaet.exports.backfillIndicateursData({ dryRun: true })
      ).rejects.toThrow();
    });

    test("données figées d'une forme inconnue : erreur franche, pas de classeur", async () => {
      const depot = await createDepot({ withFicheRestreinte: false });
      await transmettre(depot);
      await db.db
        .update(demarchePcaetExportTable)
        .set({
          data: { version: 99 } as unknown as PcaetDiagnosticExport,
        })
        .where(
          and(
            eq(demarchePcaetExportTable.demarcheId, depot.demarcheId),
            eq(demarchePcaetExportTable.type, 'indicateurs')
          )
        );

      expect(
        await download(
          depot.user,
          {
            demarcheId: depot.demarcheId,
            collectiviteId: depot.collectiviteId,
          },
          'indicateurs'
        )
      ).toMatchObject({ success: false, error: 'EXPORT_READ_ERROR' });
    });

    test('le contrôleur envoie le plan figé depuis le stockage, et les indicateurs rendus', async () => {
      const depot = await createDepot({ withFicheRestreinte: false });
      await transmettre(depot);
      const token = await getAuthToken({
        email: depot.credentials.email ?? '',
        password: depot.credentials.password,
      });
      const get = (type: 'plan' | 'indicateurs') =>
        request(app.getHttpServer())
          .get('/demarches/pcaet/exports/download')
          .query({
            demarcheId: depot.demarcheId,
            collectiviteId: depot.collectiviteId,
            type,
          })
          .set('Authorization', `Bearer ${token}`)
          .responseType('blob')
          .expect(200);
      const filenameOf = (response: request.Response) =>
        decodeURIComponent(
          response.headers['content-disposition'].split("filename*=UTF-8''")[1]
        );

      const plan = await get('plan');
      expect(filenameOf(plan)).toMatch(/_Plan_transmis-pour-avis_/);
      const planWorkbook = new Workbook();
      await planWorkbook.xlsx.load(plan.body as ArrayBuffer);
      expect(listTestWorksheetTexts(planWorkbook, PLAN_NOM)).toContain(
        FICHE_VISIBLE
      );

      const indicateurs = await get('indicateurs');
      expect(filenameOf(indicateurs)).toMatch(
        /_Indicateurs_transmis-pour-avis_/
      );
      const indicateursWorkbook = new Workbook();
      await indicateursWorkbook.xlsx.load(indicateurs.body as ArrayBuffer);
      expect(indicateursWorkbook.worksheets.map(({ name }) => name)).toEqual([
        'Indicateurs',
        'Vulnérabilité',
      ]);
    });
  });

  describe('dépôt en élaboration', () => {
    test('ne propose aucun classeur et n’en sert aucun', async () => {
      const depot = await createDepot({ withFicheRestreinte: false });
      const ref = {
        demarcheId: depot.demarcheId,
        collectiviteId: depot.collectiviteId,
      };

      expect(await depot.caller.demarches.pcaet.exports.list(ref)).toEqual({
        plan: null,
        indicateurs: null,
      });
      expect(await download(depot.user, ref, 'plan')).toMatchObject({
        success: false,
        error: 'EXPORT_NOT_FOUND',
      });
    });
  });

  describe('dépôt soumis sans export figé : export du jour', () => {
    test('propose les deux classeurs, construits sur les données à ce jour', async () => {
      const depot = await createDepot();
      await setStatusWithoutExports(depot.demarcheId, 'publie');
      const ref = {
        demarcheId: depot.demarcheId,
        collectiviteId: depot.collectiviteId,
      };

      expect(await depot.caller.demarches.pcaet.exports.list(ref)).toEqual({
        plan: { source: 'on_demand' },
        indicateurs: { source: 'on_demand' },
      });
      // Une modification faite après la publication se retrouve dans l'export.
      await db.db
        .update(ficheActionTable)
        .set({ titre: 'Rénover les écoles et les gymnases' })
        .where(
          and(
            eq(ficheActionTable.collectiviteId, depot.collectiviteId),
            eq(ficheActionTable.titre, FICHE_VISIBLE)
          )
        );
      const editor = depot.user;
      const onDemand = await downloadOk(editor, ref, 'plan');
      expect(onDemand.filename).toMatch(
        /^PCAET_Agglo test exports_Plan_\d{4}-\d{2}-\d{2}\.xlsx$/
      );
      const textes = listTestWorksheetTexts(onDemand.workbook, PLAN_NOM);
      expect(textes).toContain('Rénover les écoles et les gymnases');
      expect(textes).toContain(FICHE_RESTREINTE);

      const indicateurs = await downloadOk(editor, ref, 'indicateurs');
      expect(indicateurs.filename).toMatch(
        /_Indicateurs_\d{4}-\d{2}-\d{2}\.xlsx$/
      );

      // Le membre d'un EPCI couvert ne reçoit pas la fiche restreinte.
      const membre = await addMembreCouvert(depot.demarcheId);
      const onDemandMembre = await downloadOk(membre.user, ref, 'plan');
      const textesMembre = listTestWorksheetTexts(
        onDemandMembre.workbook,
        PLAN_NOM
      );
      expect(textesMembre).toContain('Rénover les écoles et les gymnases');
      expect(textesMembre).not.toContain(FICHE_RESTREINTE);
    });

    test('le contrôleur rend le classeur en pièce jointe', async () => {
      const fixture = await addTestCollectiviteAndUser(db, {
        user: { role: CollectiviteRole.EDITION },
        collectivite: { regionCode, nom: 'Agglo test exports http' },
      });
      const caller = router.createCaller({
        user: getAuthUserFromUserCredentials(fixture.user),
      });
      const collectiviteId = fixture.collectivite.id;
      const { id: demarcheId } = await caller.demarches.pcaet.create({
        collectiviteId,
      });
      await attachTestPlanToDemarchePcaet(db, {
        collectiviteId,
        demarcheId,
        nom: PLAN_NOM,
      });
      await setStatusWithoutExports(demarcheId, 'publie');
      const token = await getAuthToken({
        email: fixture.user.email ?? '',
        password: fixture.user.password,
      });

      const response = await request(app.getHttpServer())
        .get('/demarches/pcaet/exports/download')
        .query({ demarcheId, collectiviteId, type: 'plan' })
        .set('Authorization', `Bearer ${token}`)
        .responseType('blob')
        .expect(200);
      // Un jeton service_role passe le guard, mais pas le contrôleur.
      const serviceRoleToken = signTestAuthToken(
        { role: AuthRole.SERVICE_ROLE },
        app.get(ConfigurationService).get('SUPABASE_JWT_SECRET')
      );
      await request(app.getHttpServer())
        .get('/demarches/pcaet/exports/download')
        .query({ demarcheId, collectiviteId, type: 'plan' })
        .set('Authorization', `Bearer ${serviceRoleToken}`)
        .expect(401);

      const contentDisposition = response.headers['content-disposition'];
      expect(contentDisposition).toMatch(/^attachment;/);
      const filename = decodeURIComponent(
        contentDisposition.split("filename*=UTF-8''")[1]
      );
      expect(filename).toMatch(
        /^PCAET_Agglo test exports http_Plan_\d{4}-\d{2}-\d{2}\.xlsx$/
      );
      const workbook = new Workbook();
      await workbook.xlsx.load(response.body as ArrayBuffer);
      expect(workbook.worksheets.map(({ name }) => name)).toEqual([PLAN_NOM]);

      // Diagnostic vide : rien à exporter.
      await request(app.getHttpServer())
        .get('/demarches/pcaet/exports/download')
        .query({ demarcheId, collectiviteId, type: 'indicateurs' })
        .set('Authorization', `Bearer ${token}`)
        .expect(404);

      // Une clé incomplète est refusée avant toute lecture.
      await request(app.getHttpServer())
        .get('/demarches/pcaet/exports/download')
        .query({ demarcheId, type: 'plan' })
        .set('Authorization', `Bearer ${token}`)
        .expect(400);
    });

    test('ne propose pas le plan sans plan lié abouti, ni les indicateurs sans diagnostic', async () => {
      const fixture = await addTestCollectiviteAndUser(db, {
        user: { role: CollectiviteRole.EDITION },
      });
      const caller = router.createCaller({
        user: getAuthUserFromUserCredentials(fixture.user),
      });
      const collectiviteId = fixture.collectivite.id;
      const { id: demarcheId } = await caller.demarches.pcaet.create({
        collectiviteId,
      });
      // Un plan lié encore à vérifier ne compte pas.
      await attachTestPlanToDemarchePcaet(db, {
        collectiviteId,
        demarcheId,
        nom: PLAN_NOM,
        status: 'to_verify',
      });
      await setStatusWithoutExports(demarcheId, 'publie');

      expect(
        await caller.demarches.pcaet.exports.list({
          demarcheId,
          collectiviteId,
        })
      ).toEqual({ plan: null, indicateurs: null });
      expect(
        await download(
          getAuthUserFromUserCredentials(fixture.user),
          { demarcheId, collectiviteId },
          'plan'
        )
      ).toMatchObject({ success: false, error: 'EXPORT_NOT_FOUND' });

      await completeTestDiagnosticPcaet(db, { collectiviteId, demarcheId });
      expect(
        await caller.demarches.pcaet.exports.list({
          demarcheId,
          collectiviteId,
        })
      ).toEqual({ plan: null, indicateurs: { source: 'on_demand' } });
    });
  });
});
