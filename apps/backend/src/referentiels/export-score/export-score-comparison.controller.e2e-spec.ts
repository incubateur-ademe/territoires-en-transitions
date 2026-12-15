import { INestApplication } from '@nestjs/common';
import { addTestCollectiviteAndUser } from '@tet/backend/collectivites/collectivites/collectivites.test-fixture';
import { SnapshotsService } from '@tet/backend/referentiels/snapshots/snapshots.service';
import { SNAPSHOTS } from '@tet/backend/referentiels/snapshots/snapshots.constants';
import {
  getAuthUserFromUserCredentials,
  insertFixturePourScoreIndicatif,
  signTestAuthToken,
} from '@tet/backend/test';
import {
  AuthenticatedUser,
  AuthRole,
} from '@tet/backend/users/models/auth.models';
import ConfigurationService from '@tet/backend/utils/config/configuration.service';
import { DatabaseService } from '@tet/backend/utils/database/database.service';
import { TrpcRouter } from '@tet/backend/utils/trpc/trpc.router';
import { Collectivite } from '@tet/domain/collectivites';
import {
  findActionInTree,
  ReferentielId,
  SnapshotJalonEnum,
} from '@tet/domain/referentiels';
import { CollectiviteRole } from '@tet/domain/users';
import { CellValue, Workbook } from 'exceljs';
import { DateTime } from 'luxon';
import { default as request } from 'supertest';
import { getTestApp, getTestRouter } from '../../../test/app-utils';
import { cleanupReferentielActionStatutsAndLabellisations } from '../update-action-statut/referentiel-action-statut.test-fixture';

describe('Referentiels scoring routes', () => {
  let app: INestApplication;
  let databaseService: DatabaseService;
  let router: TrpcRouter;
  let snapshotsService: SnapshotsService;
  let collectivite: Collectivite;
  let editionUser: AuthenticatedUser;

  beforeAll(async () => {
    app = await getTestApp();
    databaseService = app.get(DatabaseService);
    router = await getTestRouter(app);
    snapshotsService = app.get(SnapshotsService);

    const testCollectiviteAndUserResult = await addTestCollectiviteAndUser(
      databaseService,
      {
        user: {
          role: CollectiviteRole.EDITION,
        },
      }
    );
    collectivite = testCollectiviteAndUserResult.collectivite;
    const editionUserFixture = testCollectiviteAndUserResult.user;
    editionUser = getAuthUserFromUserCredentials(editionUserFixture);
  });

  afterAll(async () => {
    await app.close();
  });

  afterEach(async () => {
    await cleanupReferentielActionStatutsAndLabellisations(
      databaseService,
      collectivite.id
    );
  });

  test(`Export du snapshot pour un utilisateur non authentifié`, async () => {
    await request(app.getHttpServer())
      .get(
        `/collectivites/1/referentiels/eci/score-snapshots/export-comparison`
      )
      .query({
        exportFormat: 'excel',
        isAudit: 'false',
        snapshotReferences: ['score-courant'],
      })
      .expect(401);
  });

  test("Réserve l'export des scores en accès restreint aux utilisateurs autorisés", async () => {
    const { collectivite: collectivitePrivee, user: membre } =
      await addTestCollectiviteAndUser(databaseService, {
        collectivite: { accesRestreint: true },
        user: { role: CollectiviteRole.LECTURE },
      });
    const collectiviteId = collectivitePrivee.id;
    const referentielId = 'eci';
    const snapshot = await snapshotsService.computeAndUpsert({
      collectiviteId,
      referentielId,
      jalon: SnapshotJalonEnum.COURANT,
      nom: 'Sauvegarde privée',
    });
    expect(snapshot.success).toBe(true);
    if (!snapshot.success) {
      throw new Error('Impossible de créer le snapshot pour le test');
    }

    const jwtSecret = app.get(ConfigurationService).get('SUPABASE_JWT_SECRET');
    const tokenFor = (userId: string) =>
      signTestAuthToken(
        { role: AuthRole.AUTHENTICATED, sub: userId },
        jwtSecret
      );
    const exportScore = (token: string | undefined, snapshotRef: string) =>
      request(app.getHttpServer())
        .get(
          `/collectivites/${collectiviteId}/referentiels/${referentielId}/score-snapshots/export-comparison`
        )
        .set('Authorization', `Bearer ${token}`)
        .query({
          exportFormat: 'csv',
          isAudit: 'false',
          snapshotReferences: [snapshotRef],
        });

    for (const snapshotRef of [
      snapshot.data.ref,
      SNAPSHOTS.SCORE_COURANT_REF,
    ]) {
      await exportScore(process.env.SUPABASE_ANON_KEY, snapshotRef).expect(403);
      await exportScore(tokenFor(editionUser.id), snapshotRef).expect(403);
      await exportScore(
        tokenFor(getAuthUserFromUserCredentials(membre).id),
        snapshotRef
      ).expect(200);
    }
  }, 30000);

  test(`Export du snapshot avec excludeDesactive`, async () => {
    const referentielId: ReferentielId = 'eci';

    const caller = router.createCaller({ user: editionUser });

    await caller.collectivites.personnalisations.setReponse({
      collectiviteId: collectivite.id,
      questionId: 'dechets_1',
      reponse: false,
    });

    const baseSnapshotResult = await snapshotsService.computeAndUpsert({
      collectiviteId: collectivite.id,
      referentielId,
      jalon: SnapshotJalonEnum.COURANT,
    });
    expect(baseSnapshotResult.success).toBe(true);
    if (!baseSnapshotResult.success) {
      throw new Error('Impossible de créer le snapshot de base pour le test');
    }
    const baseSnapshot = baseSnapshotResult.data;
    const actionIdentifiant = '2.2';
    const action = findActionInTree(
      [baseSnapshot.scoresPayload.scores],
      (a) => a.identifiant === actionIdentifiant
    );
    // la personnalisation a désactivé l'action
    expect(action?.score?.desactive).toBe(true);

    const collectiviteId = collectivite.id;
    const snapshotRef = SNAPSHOTS.SCORE_COURANT_REF;

    // Default behavior: excludeDesactive omitted => row present
    const responseWithoutFlag = await request(app.getHttpServer())
      .get(
        `/collectivites/${collectiviteId}/referentiels/${referentielId}/score-snapshots/export-comparison`
      )
      .set('Authorization', `Bearer ${process.env.SUPABASE_ANON_KEY}`)
      .query({
        exportFormat: 'excel',
        isAudit: 'false',
        snapshotReferences: [snapshotRef],
      })
      .expect(200)
      .responseType('blob');

    const wb1 = new Workbook();
    await wb1.xlsx.load(responseWithoutFlag.body as ArrayBuffer);
    const ws1 = wb1.getWorksheet(1);
    const rows1 = ws1?.getRows(0, 500) || [];
    const foundWithoutFlag = rows1.find(
      (r) => (r.values as CellValue[])?.[1] === actionIdentifiant
    );
    expect(foundWithoutFlag).toBeDefined();

    // With flag: row must be absent
    const responseWithFlag = await request(app.getHttpServer())
      .get(
        `/collectivites/${collectiviteId}/referentiels/${referentielId}/score-snapshots/export-comparison`
      )
      .set('Authorization', `Bearer ${process.env.SUPABASE_ANON_KEY}`)
      .query({
        exportFormat: 'excel',
        isAudit: 'false',
        snapshotReferences: [snapshotRef],
        excludeDesactive: 'true',
      })
      .expect(200)
      .responseType('blob');

    const wb2 = new Workbook();
    await wb2.xlsx.load(responseWithFlag.body as ArrayBuffer);
    const ws2 = wb2.getWorksheet(1);
    const rows2 = ws2?.getRows(0, 500) || [];
    const foundWithFlag = rows2.find(
      (r) => (r.values as CellValue[])?.[1] === actionIdentifiant
    );
    expect(foundWithFlag).toBeUndefined();
  }, 30000);

  test(`Export du snapshot pour un utilisateur anonyme`, async () => {
    const responseSnapshotExport = await request(app.getHttpServer())
      .get(
        `/collectivites/1/referentiels/eci/score-snapshots/export-comparison`
      )
      .set('Authorization', `Bearer ${process.env.SUPABASE_ANON_KEY}`)
      .query({
        exportFormat: 'excel',
        isAudit: 'false',
        snapshotReferences: ['score-courant'],
      })
      .expect(200)
      .responseType('blob');

    const currentDate = DateTime.now().toISODate();
    const exportFileName = responseSnapshotExport.headers['content-disposition']
      .split('filename=')[1]
      .split(';')[0];

    expect(exportFileName).toBe(
      `"Export_ECI_Amberieu-en-Bugey_${currentDate}.xlsx"`
    );
    const body = responseSnapshotExport.body as ArrayBuffer;
    const wb = new Workbook();
    await wb.xlsx.load(body);
    const ws = wb.getWorksheet(1);
    expect(ws).toBeDefined();
    // vérifie la ligne d'en-têtes
    const header2 = ws?.getRow(7);
    expect(header2?.values).toEqual(
      expect.arrayContaining([
        'N°',
        'Intitulé',
        'Description',
        'Phase',
        'Potentiel max',
        'Potentiel personnalisé',
        'Points faits',
        '% fait',
        'Points programmés',
        '% programmé',
        'Points pas faits',
        '% pas fait',
        'Statut',
        "Champs de précision de l'état d'avancement",
        'Personnes pilotes',
        'Services ou Directions pilotes',
        'Documents liés',
        'Actions liées',
      ])
    );

    // vérifie le total du référentiel
    const row8 = ws?.getRow(8);
    expect(row8?.values).toEqual([
      undefined,
      'Total',
      '',
      undefined,
      '',
      500,
      500,
      {
        formula: 'G9+G71+G151+G261+G307',
      },
      {
        formula: 'IFERROR(G8/F8,"")',
      },
      {
        formula: 'I9+I71+I151+I261+I307',
      },
      {
        formula: 'IFERROR(I8/F8,"")',
      },
      {
        formula: 'K9+K71+K151+K261+K307',
      },
      {
        formula: 'IFERROR(K8/F8,"")',
      },
      '',
      '',
      undefined,
      '',
      '',
      undefined,
      '',
    ]);

    // vérifie un axe
    const row9 = ws?.getRow(9);
    expect(row9?.values).toEqual([
      undefined,
      '1',
      "Définition d'une stratégie globale de la politique économie circulaire et inscription dans le territoire",
      undefined,
      '',
      90,
      90,
      {
        formula: 'G10+G47+G61',
      },
      {
        formula: 'IFERROR(G9/F9,"")',
      },
      {
        formula: 'I10+I47+I61',
      },
      {
        formula: 'IFERROR(I9/F9,"")',
      },
      {
        formula: 'K10+K47+K61',
      },

      {
        formula: 'IFERROR(K9/F9,"")',
      },
      '',
      '',
    ]);

    // vérifie une mesure
    const row10 = ws?.getRow(10);
    expect(row10?.values).toEqual([
      undefined,
      '1.1',
      'Définir une stratégie globale de la politique Economie Circulaire et assurer un portage politique fort',
      expect.any(String),
      '',
      30,
      30,
      {
        formula: 'G11+G17+G23+G27+G42',
      },
      {
        formula: 'IFERROR(G10/F10,"")',
      },
      {
        formula: 'I11+I17+I23+I27+I42',
      },
      {
        formula: 'IFERROR(I10/F10,"")',
      },
      {
        formula: 'K11+K17+K23+K27+K42',
      },
      {
        formula: 'IFERROR(K10/F10,"")',
      },
      '',
      '',
    ]);

    // vérifie une sous-mesure
    const row11 = ws?.getRow(11);
    expect(row11?.values).toEqual([
      undefined,
      '1.1.1',
      "S'engager politiquement et mettre en place des moyens",
      expect.any(String),
      "S'engager",
      6,
      6,
      { formula: 'F11*H11' },
      undefined,
      { formula: 'F11*J11' },
      undefined,
      { formula: 'F11*L11' },
      undefined,
      'Non renseigné',
      '',
    ]);

    // vérifie la taille (borne basse : feuille des scores + feuille
    // "Personnalisation" ajoutée pour le format excel)
    const exportFileSize = parseInt(
      responseSnapshotExport.headers['content-length']
    );
    expect(exportFileSize).toBeGreaterThan(55_000);

    // la feuille "Personnalisation" est présente
    expect(wb.getWorksheet('Personnalisation')).toBeDefined();
  }, 30000);

  test(`Export du snapshot avec un score indicatif`, async () => {
    const collectiviteId = 2; // sur la 1 CAE est verrouillé par une demande de labellisation
    const fixture = {
      collectiviteId,
      actionId: 'cae_1.2.3.3.1',
      identifiantReferentiel: 'cae_6.a',
      dateValeur: '2020-01-01',
      exprScore: `si val(cae_6.a) > limite(cae_6.a) alors 0
sinon si val(cae_6.a) < cible(cae_6.a) alors 1
sinon ((limite(cae_6.a) - val(cae_6.a)) / (limite(cae_6.a) - cible(cae_6.a)))`,
      objectif: 300,
      resultat: 500,
    };

    // insère les données de test
    const cleanup = await insertFixturePourScoreIndicatif(
      databaseService,
      fixture
    );
    onTestFinished(async () => {
      await cleanup();
    });

    const responseSnapshotExport = await request(app.getHttpServer())
      .get(
        `/collectivites/${collectiviteId}/referentiels/cae/score-snapshots/export-comparison`
      )
      .set('Authorization', `Bearer ${process.env.SUPABASE_ANON_KEY}`)
      .query({
        exportFormat: 'excel',
        isAudit: 'false',
        snapshotReferences: ['score-courant'],
      })
      .expect(200)
      .responseType('blob');

    const currentDate = DateTime.now().toISODate();
    const exportFileName = responseSnapshotExport.headers['content-disposition']
      .split('filename=')[1]
      .split(';')[0];

    expect(exportFileName).toBe(`"Export_CAE_Arbent_${currentDate}.xlsx"`);
    // borne basse : feuille des scores + feuille "Personnalisation"
    const exportFileSize = parseInt(
      responseSnapshotExport.headers['content-length']
    );
    expect(exportFileSize).toBeGreaterThan(221_000);

    const body = responseSnapshotExport.body as ArrayBuffer;
    const wb = new Workbook();
    await wb.xlsx.load(body);
    const ws = wb.getWorksheet(1);
    expect(ws).toBeDefined();
    const firstRows = ws?.getRows(0, 200);
    const row = firstRows?.find(
      (r) => (r.values as CellValue[])?.[1] === '1.2.3.3.1'
    );
    expect(row).toBeDefined();
    const cell = row?.getCell('O');
    expect(cell?.value)
      .toEqual(`Pourcentage indicatif Fait de 80% calculé sur la base de : 500 kg/hab en 2020 (source : CITEPA)
Pourcentage indicatif Fait en 2020 de 100% calculé si 300 kg/hab en 2020 (source : Objectifs de la collectivité) atteint`);

    // vérifie le tri des lignes par actionId
    // (1.2.3.2.1 doit être suivie de 1.2.3.2.2 et non pas 1.2.3.2.10)
    const rowIndex1 = firstRows?.findIndex(
      (r) => (r.values as CellValue[])?.[1] === '1.2.3.2.1'
    );
    expect(rowIndex1).toBeGreaterThan(0);
    const nextRow = firstRows?.[(rowIndex1 || 0) + 1];
    expect((nextRow?.values as CellValue[])?.[1]).toEqual('1.2.3.2.2');

    // vérifie le total du référentiel
    const row8 = ws?.getRow(8);
    expect(row8?.values).toEqual([
      undefined,
      'Total',
      '',
      undefined,
      '',
      500,
      496,
      {
        formula: 'G9+G300+G519+G724+G980+G1117',
      },
      {
        formula: 'IFERROR(G8/F8,"")',
      },
      {
        formula: 'I9+I300+I519+I724+I980+I1117',
      },
      {
        formula: 'IFERROR(I8/F8,"")',
      },
      {
        formula: 'K9+K300+K519+K724+K980+K1117',
      },
      {
        formula: 'IFERROR(K8/F8,"")',
      },
      '',
      '',
      undefined,
      '',
      '',
      undefined,
      '',
    ]);

    // vérifie un axe
    const row9 = ws?.getRow(9);
    expect(row9?.values).toEqual([
      undefined,
      '1',
      'Planification territoriale',
      undefined,
      '',
      100,
      100,
      {
        formula: 'G10+G90+G213',
      },
      {
        formula: 'IFERROR(G9/F9,"")',
      },
      {
        formula: 'I10+I90+I213',
      },
      {
        formula: 'IFERROR(I9/F9,"")',
      },
      {
        formula: 'K10+K90+K213',
      },
      {
        formula: 'IFERROR(K9/F9,"")',
      },
      '',
      '',
    ]);

    // vérifie un sous-axe
    const row10 = ws?.getRow(10);
    expect(row10?.values).toEqual([
      undefined,
      '1.1',
      'Stratégie globale climat-air-énergie',
      undefined,
      '',
      30,
      30,
      {
        formula: 'G11+G40+G72',
      },
      {
        formula: 'IFERROR(G10/F10,"")',
      },
      {
        formula: 'I11+I40+I72',
      },
      {
        formula: 'IFERROR(I10/F10,"")',
      },
      {
        formula: 'K11+K40+K72',
      },
      {
        formula: 'IFERROR(K10/F10,"")',
      },
      '',
      '',
    ]);

    // vérifie une mesure
    const row11 = ws?.getRow(11);
    expect(row11?.values).toEqual([
      undefined,
      '1.1.1',
      'Définir la vision, les objectifs et la stratégie Climat-Air-Énergie',
      expect.any(String),
      '',
      12,
      12,
      {
        formula: 'G12+G15+G19+G26+G30+G31+G36',
      },
      {
        formula: 'IFERROR(G11/F11,"")',
      },
      {
        formula: 'I12+I15+I19+I26+I30+I31+I36',
      },
      {
        formula: 'IFERROR(I11/F11,"")',
      },
      {
        formula: 'K12+K15+K19+K26+K30+K31+K36',
      },
      {
        formula: 'IFERROR(K11/F11,"")',
      },
      '',
      '',
    ]);

    // vérifie une sous-mesure
    const row12 = ws?.getRow(12);
    expect(row12?.values).toEqual([
      undefined,
      '1.1.1.1',
      'Formaliser la vision et les engagements',
      undefined,
      "S'engager",
      0.6,
      0.6,
      {
        formula: 'F12*H12',
      },
      undefined,
      {
        formula: 'F12*J12',
      },
      undefined,
      {
        formula: 'F12*L12',
      },
      undefined,
      'Non renseigné',
      '',
    ]);
  }, 30000);

  test(`Export xlsx : feuille "Personnalisation" listant toutes les questions du référentiel`, async () => {
    const referentielId: ReferentielId = 'eci';
    const collectiviteId = collectivite.id;
    const caller = router.createCaller({ user: editionUser });

    // une réponse binaire connue
    await caller.collectivites.personnalisations.setReponse({
      collectiviteId,
      questionId: 'dechets_1',
      reponse: false,
    });

    const snapshotResult = await snapshotsService.computeAndUpsert({
      collectiviteId,
      referentielId,
      jalon: SnapshotJalonEnum.COURANT,
    });
    expect(snapshotResult.success).toBe(true);

    const response = await request(app.getHttpServer())
      .get(
        `/collectivites/${collectiviteId}/referentiels/${referentielId}/score-snapshots/export-comparison`
      )
      .set('Authorization', `Bearer ${process.env.SUPABASE_ANON_KEY}`)
      .query({
        exportFormat: 'excel',
        isAudit: 'false',
        snapshotReferences: [SNAPSHOTS.SCORE_COURANT_REF],
      })
      .expect(200)
      .responseType('blob');

    const wb = new Workbook();
    await wb.xlsx.load(response.body as ArrayBuffer);

    const ws = wb.getWorksheet('Personnalisation');
    expect(ws).toBeDefined();

    // en-tête : Thématique | Question | Réponse (un seul snapshot => pas de
    // libellé) | Mesures affectées
    const header = ws?.getRow(1).values as CellValue[];
    expect(header?.[1]).toBe('Thématique');
    expect(header?.[2]).toBe('Question');
    expect(header?.[3]).toBe('Réponse');
    expect(header?.[4]).toBe('Mesures affectées');
    expect(header?.[5]).toBeUndefined();

    const dataRows = ws?.getRows(2, 5000) ?? [];
    expect(dataRows.length).toBeGreaterThan(1);

    // la question répondue apparaît avec sa réponse "Non"
    const answered = dataRows.find(
      (r) => (r.values as CellValue[])?.[3] === 'Non'
    );
    expect(answered).toBeDefined();

    // au moins une question du référentiel sans réponse : cellule réponse vide
    const unanswered = dataRows.find((r) => {
      const values = r.values as CellValue[];
      return (
        typeof values?.[2] === 'string' &&
        (values?.[3] === '' || values?.[3] === undefined)
      );
    });
    expect(unanswered).toBeDefined();

    // colonne "Mesures affectées" : quand elle est renseignée, une mesure par
    // ligne au format "identifiant - libellé"
    const mesuresCells = dataRows
      .map((r) => (r.values as CellValue[])?.[4])
      .filter((v): v is string => typeof v === 'string' && v.length > 0);
    for (const cell of mesuresCells) {
      for (const line of cell.split('\n')) {
        expect(line).toMatch(/ - .+/);
      }
    }

    // groupement par thématique : la colonne "Thématique" est triée et contiguë
    const thematiques = dataRows
      .map((r) => (r.values as CellValue[])?.[1])
      .filter((t): t is string => typeof t === 'string' && t.length > 0);
    const contiguousDistinct = thematiques.filter(
      (t, i) => i === 0 || t !== thematiques[i - 1]
    );
    expect(contiguousDistinct).toEqual([...new Set(thematiques)]);
    expect(contiguousDistinct).toEqual(
      [...contiguousDistinct].sort((a, b) =>
        a.localeCompare(b, 'fr', { sensitivity: 'base' })
      )
    );
  }, 30000);

  test(`Export csv : pas de feuille "Personnalisation"`, async () => {
    const referentielId: ReferentielId = 'eci';
    const collectiviteId = collectivite.id;

    const response = await request(app.getHttpServer())
      .get(
        `/collectivites/${collectiviteId}/referentiels/${referentielId}/score-snapshots/export-comparison`
      )
      .set('Authorization', `Bearer ${process.env.SUPABASE_ANON_KEY}`)
      .query({
        exportFormat: 'csv',
        isAudit: 'false',
        snapshotReferences: [SNAPSHOTS.SCORE_COURANT_REF],
      })
      .expect(200)
      .responseType('blob');

    // un CSV est mono-feuille : seule la feuille des scores est sérialisée
    const csv = (response.body as Buffer).toString('utf-8');
    expect(csv).not.toContain('Thématique');
  }, 30000);

  test(`Export du référentiel CR : colonnes Volets, Thématiques, Adaptation et Labellisation Gold`, async () => {
    const referentielId: ReferentielId = 'te';
    const collectiviteId = collectivite.id;

    const snapshotResult = await snapshotsService.computeAndUpsert({
      collectiviteId,
      referentielId,
      jalon: SnapshotJalonEnum.COURANT,
    });
    expect(snapshotResult.success).toBe(true);

    const response = await request(app.getHttpServer())
      .get(
        `/collectivites/${collectiviteId}/referentiels/${referentielId}/score-snapshots/export-comparison`
      )
      .set('Authorization', `Bearer ${process.env.SUPABASE_ANON_KEY}`)
      .query({
        exportFormat: 'excel',
        isAudit: 'false',
        snapshotReferences: [SNAPSHOTS.SCORE_COURANT_REF],
      })
      .expect(200)
      .responseType('blob');

    const wb = new Workbook();
    await wb.xlsx.load(response.body as ArrayBuffer);
    const ws = wb.getWorksheet(1);
    expect(ws).toBeDefined();

    // comme dans le tableau du référentiel : Volets, Thématiques et Adaptation
    // après Phase, Labellisation Gold en dernier
    const header = (ws?.getRow(7).values as CellValue[]) ?? [];
    const phaseIndex = header.indexOf('Phase');
    expect(header.slice(phaseIndex, phaseIndex + 4)).toEqual([
      'Phase',
      'Volets',
      'Thématiques',
      'Adaptation',
    ]);
    expect(header.at(-1)).toBe('Labellisation Gold');

    const rows = ws?.getRows(8, 2000) ?? [];
    const getCells = (identifiant: string) => {
      const values = rows.find(
        (r) => (r.values as CellValue[])?.[1] === identifiant
      )?.values as CellValue[] | undefined;
      if (!values) throw new Error(`ligne ${identifiant} absente`);
      const cell = (title: string) => values[header.indexOf(title)];
      return {
        volets: cell('Volets'),
        thematiques: cell('Thématiques'),
        adaptation: cell('Adaptation'),
        labellisationGold: cell('Labellisation Gold'),
      };
    };

    // mesure des deux volets, coremeasure, plusieurs thématiques
    expect(getCells('1.1.3')).toEqual({
      volets: 'CAE, ECi',
      thematiques: 'Biodiversité, Déchets, Eau',
      adaptation: undefined,
      labellisationGold: 'Avec',
    });
    // mesure d'un seul volet, sans coremeasure
    expect(getCells('1.1.4')).toMatchObject({
      volets: 'ECi',
      thematiques: 'Déchets',
      labellisationGold: 'Sans',
    });
    // sous-mesures : niveau d'adaptation affiché sauf exposition faible, pas
    // de labellisation Gold
    expect(getCells('1.1.1.4')).toMatchObject({
      volets: 'CAE',
      adaptation: 'Exposition forte',
      labellisationGold: undefined,
    });
    expect(getCells('1.1.1.5').adaptation).toBe('Exposition partielle');
    expect(getCells('1.1.1.1').adaptation).toBeUndefined();
  }, 30000);
});
