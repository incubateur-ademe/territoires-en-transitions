import { INestApplication } from '@nestjs/common';
import { addTestCollectiviteAndUser } from '@tet/backend/collectivites/collectivites/collectivites.test-fixture';
import {
  getAuthUserFromUserCredentials,
  getTestApp,
  getTestDatabase,
} from '@tet/backend/test';
import { AuthenticatedUser } from '@tet/backend/users/models/auth.models';
import { DatabaseService } from '@tet/backend/utils/database/database.service';
import { TrpcRouter } from '@tet/backend/utils/trpc/trpc.router';
import { Collectivite } from '@tet/domain/collectivites';
import { CollectiviteRole } from '@tet/domain/users';
import { and, eq } from 'drizzle-orm';
import { describe, expect, onTestFinished, test } from 'vitest';
import { categorieTagTable } from '@tet/backend/collectivites/tags/categorie-tag.table';
import { indicateurCategorieTagTable } from '../../indicateur/indicateur-categorie-tag.table';
import { indicateurCollectiviteTable } from '../../indicateur/indicateur-collectivite.table';
import { indicateurDefinitionTable } from '../../indicateur/indicateur-definition.table';
import { indicateurGroupeTable } from '../../shared/models/indicateur-groupe.table';

type Caller = ReturnType<TrpcRouter['createCaller']>;

type ValeursByDate = Record<string, { resultat?: number; objectif?: number }>;

const complete = (valeur: number) => ({ status: 'complete', valeur });
const filledOfTwo = (filledCount: number) => ({
  status: 'incomplete',
  filledCount,
  expectedCount: 2,
});
const hidden = { status: 'hidden' };

describe('Totaux des sous-indicateurs', () => {
  let app: INestApplication;
  let databaseService: DatabaseService;
  let router: TrpcRouter;
  let authenticatedUser: AuthenticatedUser;
  let collectivite: Collectivite;

  beforeAll(async () => {
    app = await getTestApp();
    router = app.get(TrpcRouter);
    databaseService = await getTestDatabase(app);

    const testResult = await addTestCollectiviteAndUser(databaseService, {
      user: { role: CollectiviteRole.ADMIN },
    });
    collectivite = testResult.collectivite;
    authenticatedUser = getAuthUserFromUserCredentials(testResult.user);
  });

  afterAll(async () => {
    await app.close();
  });

  const createParentWithTwoSousIndicateurs = async ({
    secondSousIndicateurIsConfidentiel = false,
    parentIsConfidentiel = false,
    precision,
  }: {
    secondSousIndicateurIsConfidentiel?: boolean;
    parentIsConfidentiel?: boolean;
    precision?: number;
  } = {}) => {
    const caller = router.createCaller({ user: authenticatedUser });
    const parentId = await caller.indicateurs.indicateurs.create({
      collectiviteId: collectivite.id,
      titre: 'Déchets ménagers',
      unite: 't',
      estConfidentiel: parentIsConfidentiel,
    });
    if (precision !== undefined) {
      await databaseService.db
        .update(indicateurDefinitionTable)
        .set({ precision })
        .where(eq(indicateurDefinitionTable.id, parentId));
    }
    const firstSousIndicateurId = await caller.indicateurs.indicateurs.create({
      collectiviteId: collectivite.id,
      titre: 'Ordures ménagères',
      parentId,
    });
    const secondSousIndicateurId = await caller.indicateurs.indicateurs.create({
      collectiviteId: collectivite.id,
      titre: 'Tri sélectif',
      parentId,
      estConfidentiel: secondSousIndicateurIsConfidentiel,
    });
    return { caller, parentId, firstSousIndicateurId, secondSousIndicateurId };
  };

  const saveValeurs = ({
    caller,
    indicateurId,
    valeurs,
  }: {
    caller: Caller;
    indicateurId: number;
    valeurs: ValeursByDate;
  }) =>
    Promise.all(
      Object.entries(valeurs).map(([dateValeur, { resultat, objectif }]) =>
        caller.indicateurs.valeurs.upsert({
          collectiviteId: collectivite.id,
          indicateurId,
          dateValeur,
          resultat,
          objectif,
        })
      )
    );

  const saveTwoYears = async (
    options: Parameters<typeof createParentWithTwoSousIndicateurs>[0]
  ) => {
    const setup = await createParentWithTwoSousIndicateurs(options);
    await saveValeurs({
      caller: setup.caller,
      indicateurId: setup.firstSousIndicateurId,
      valeurs: {
        '2022-01-01': { resultat: 1, objectif: 3 },
        '2023-01-01': { resultat: 2, objectif: 4 },
      },
    });
    await saveValeurs({
      caller: setup.caller,
      indicateurId: setup.secondSousIndicateurId,
      valeurs: {
        '2022-01-01': { resultat: 10, objectif: 30 },
        '2023-01-01': { resultat: 20, objectif: 40 },
      },
    });
    return setup;
  };

  const createVisitorCaller = async () => {
    const other = await addTestCollectiviteAndUser(databaseService, {
      user: { role: CollectiviteRole.ADMIN },
    });
    onTestFinished(other.cleanup);
    return router.createCaller({
      user: getAuthUserFromUserCredentials(other.user),
    });
  };

  const getTotals = (caller: Caller, indicateurId: number) =>
    caller.indicateurs.valeurs.totals({
      collectiviteId: collectivite.id,
      indicateurId,
    });

  const getIdOfIndicateur = async (
    identifiantReferentiel: string
  ): Promise<number> => {
    const [indicateur] = await databaseService.db
      .select({ id: indicateurDefinitionTable.id })
      .from(indicateurDefinitionTable)
      .where(
        eq(
          indicateurDefinitionTable.identifiantReferentiel,
          identifiantReferentiel
        )
      );
    return indicateur.id;
  };

  test('somme les résultats et les objectifs des sous-indicateurs par date pour un membre', async () => {
    const { caller, parentId, firstSousIndicateurId, secondSousIndicateurId } =
      await createParentWithTwoSousIndicateurs();
    await saveValeurs({
      caller,
      indicateurId: firstSousIndicateurId,
      valeurs: { '2023-01-01': { resultat: 10, objectif: 100 } },
    });
    await saveValeurs({
      caller,
      indicateurId: secondSousIndicateurId,
      valeurs: { '2023-01-01': { resultat: 5.5, objectif: 50 } },
    });

    await expect(getTotals(caller, parentId)).resolves.toEqual([
      {
        dateValeur: '2023-01-01',
        resultat: complete(15.5),
        objectif: complete(150),
      },
    ]);
  });

  test('ne calcule aucun total quand le parent décoche le cumul de ses sous-indicateurs', async () => {
    const { caller, parentId, firstSousIndicateurId, secondSousIndicateurId } =
      await createParentWithTwoSousIndicateurs();
    await saveValeurs({
      caller,
      indicateurId: firstSousIndicateurId,
      valeurs: { '2023-01-01': { resultat: 10, objectif: 100 } },
    });
    await saveValeurs({
      caller,
      indicateurId: secondSousIndicateurId,
      valeurs: { '2023-01-01': { resultat: 5.5, objectif: 50 } },
    });
    await caller.indicateurs.indicateurs.update({
      collectiviteId: collectivite.id,
      indicateurId: parentId,
      indicateurFields: { totalEstCumulDesSousIndicateurs: false },
    });

    await expect(getTotals(caller, parentId)).resolves.toEqual([
      {
        dateValeur: '2023-01-01',
        resultat: { status: 'not-additive' },
        objectif: { status: 'not-additive' },
      },
    ]);

    await caller.indicateurs.indicateurs.update({
      collectiviteId: collectivite.id,
      indicateurId: parentId,
      indicateurFields: { totalEstCumulDesSousIndicateurs: true },
    });

    await expect(getTotals(caller, parentId)).resolves.toEqual([
      {
        dateValeur: '2023-01-01',
        resultat: complete(15.5),
        objectif: complete(150),
      },
    ]);
  });

  test('indique le nombre de sous-indicateurs renseignés quand il en manque', async () => {
    const { caller, parentId, firstSousIndicateurId } =
      await createParentWithTwoSousIndicateurs();
    await saveValeurs({
      caller,
      indicateurId: firstSousIndicateurId,
      valeurs: { '2023-01-01': { resultat: 10 } },
    });

    await expect(getTotals(caller, parentId)).resolves.toEqual([
      {
        dateValeur: '2023-01-01',
        resultat: filledOfTwo(1),
        objectif: filledOfTwo(0),
      },
    ]);
  });

  test('arrondit le total à la précision du parent après la somme', async () => {
    const { caller, parentId, firstSousIndicateurId, secondSousIndicateurId } =
      await createParentWithTwoSousIndicateurs({ precision: 0 });
    await saveValeurs({
      caller,
      indicateurId: firstSousIndicateurId,
      valeurs: { '2023-01-01': { resultat: 0.4 } },
    });
    await saveValeurs({
      caller,
      indicateurId: secondSousIndicateurId,
      valeurs: { '2023-01-01': { resultat: 0.4 } },
    });

    await expect(getTotals(caller, parentId)).resolves.toEqual([
      {
        dateValeur: '2023-01-01',
        resultat: complete(1),
        objectif: filledOfTwo(0),
      },
    ]);
  });

  test('renvoie une liste vide pour un indicateur sans sous-indicateur', async () => {
    const { caller, firstSousIndicateurId } =
      await createParentWithTwoSousIndicateurs();

    await expect(getTotals(caller, firstSousIndicateurId)).resolves.toEqual([]);
  });

  describe('sous-indicateur confidentiel', () => {
    test('montre au membre les totaux de la date la plus récente', async () => {
      const { caller, parentId } = await saveTwoYears({
        secondSousIndicateurIsConfidentiel: true,
      });

      await expect(getTotals(caller, parentId)).resolves.toEqual([
        {
          dateValeur: '2022-01-01',
          resultat: complete(11),
          objectif: complete(33),
        },
        {
          dateValeur: '2023-01-01',
          resultat: complete(22),
          objectif: complete(44),
        },
      ]);
    });

    test('masque au visiteur le résultat de la date la plus récente sans masquer l’objectif', async () => {
      const { parentId } = await saveTwoYears({
        secondSousIndicateurIsConfidentiel: true,
      });
      const visitorCaller = await createVisitorCaller();

      await expect(getTotals(visitorCaller, parentId)).resolves.toEqual([
        {
          dateValeur: '2022-01-01',
          resultat: complete(11),
          objectif: complete(33),
        },
        {
          dateValeur: '2023-01-01',
          resultat: hidden,
          objectif: complete(44),
        },
      ]);
    });
  });

  describe('parent confidentiel', () => {
    test('montre au membre les totaux de la date la plus récente', async () => {
      const { caller, parentId } = await saveTwoYears({
        parentIsConfidentiel: true,
      });

      await expect(getTotals(caller, parentId)).resolves.toEqual([
        {
          dateValeur: '2022-01-01',
          resultat: complete(11),
          objectif: complete(33),
        },
        {
          dateValeur: '2023-01-01',
          resultat: complete(22),
          objectif: complete(44),
        },
      ]);
    });

    test('masque au visiteur le résultat de la date la plus récente sans masquer l’objectif', async () => {
      const { parentId } = await saveTwoYears({ parentIsConfidentiel: true });
      const visitorCaller = await createVisitorCaller();

      await expect(getTotals(visitorCaller, parentId)).resolves.toEqual([
        {
          dateValeur: '2022-01-01',
          resultat: complete(11),
          objectif: complete(33),
        },
        {
          dateValeur: '2023-01-01',
          resultat: hidden,
          objectif: complete(44),
        },
      ]);
    });
  });

  describe('sous-indicateurs sur trois niveaux', () => {
    const createTree = async ({
      tertiaireResultat,
      mairieIsConfidentiel = false,
      communauxIsConfidentiel = false,
    }: {
      tertiaireResultat?: number;
      mairieIsConfidentiel?: boolean;
      communauxIsConfidentiel?: boolean;
    } = {}) => {
      const caller = router.createCaller({ user: authenticatedUser });
      const createSousIndicateur = (titre: string, parentId: number) =>
        caller.indicateurs.indicateurs.create({
          collectiviteId: collectivite.id,
          titre,
          parentId,
        });
      const parentId = await caller.indicateurs.indicateurs.create({
        collectiviteId: collectivite.id,
        titre: 'Consommation d’énergie',
        unite: 'GWh',
      });
      const residentielId = await createSousIndicateur('Résidentiel', parentId);
      const communauxId = await caller.indicateurs.indicateurs.create({
        collectiviteId: collectivite.id,
        titre: 'Bâtiments communaux',
        parentId,
        estConfidentiel: communauxIsConfidentiel,
      });
      const tertiaireId = await createSousIndicateur('Tertiaire', parentId);
      const mairieId = await caller.indicateurs.indicateurs.create({
        collectiviteId: collectivite.id,
        titre: 'Mairie',
        parentId: communauxId,
        estConfidentiel: mairieIsConfidentiel,
      });
      const ecoleId = await createSousIndicateur('École', communauxId);
      await caller.indicateurs.indicateurs.update({
        collectiviteId: collectivite.id,
        indicateurId: communauxId,
        indicateurFields: { totalEstCumulDesSousIndicateurs: false },
      });

      const saveResultat = (indicateurId: number, resultat: number) =>
        saveValeurs({
          caller,
          indicateurId,
          valeurs: { '2022-01-01': { resultat } },
        });
      await saveResultat(residentielId, 120);
      await saveResultat(mairieId, 3);
      await saveResultat(ecoleId, 5);
      if (tertiaireResultat !== undefined) {
        await saveResultat(tertiaireId, tertiaireResultat);
      }

      return { caller, parentId, communauxId };
    };

    const incompleteOfThree = (filledCount: number) => ({
      status: 'incomplete',
      filledCount,
      expectedCount: 3,
    });

    test('somme les sous-indicateurs de bas niveau d’un sous-indicateur intermédiaire qui décoche son cumul', async () => {
      const { caller, parentId } = await createTree({ tertiaireResultat: 80 });

      await expect(getTotals(caller, parentId)).resolves.toEqual([
        {
          dateValeur: '2022-01-01',
          resultat: complete(208),
          objectif: incompleteOfThree(0),
        },
      ]);
    });

    test('compte les sous-indicateurs directs du parent pour signaler un total incomplet', async () => {
      const { caller, parentId } = await createTree();

      await expect(getTotals(caller, parentId)).resolves.toEqual([
        {
          dateValeur: '2022-01-01',
          resultat: incompleteOfThree(2),
          objectif: incompleteOfThree(0),
        },
      ]);
    });

    test('ne calcule aucun total sur la page du sous-indicateur qui décoche son cumul', async () => {
      const { caller, communauxId } = await createTree({
        tertiaireResultat: 80,
      });

      await expect(getTotals(caller, communauxId)).resolves.toEqual([
        {
          dateValeur: '2022-01-01',
          resultat: { status: 'not-additive' },
          objectif: { status: 'not-additive' },
        },
      ]);
    });

    test('masque au visiteur le total de la date du dernier résultat d’un sous-indicateur de bas niveau confidentiel de deuxième niveau', async () => {
      const { parentId } = await createTree({
        tertiaireResultat: 80,
        mairieIsConfidentiel: true,
      });
      const visitorCaller = await createVisitorCaller();

      await expect(getTotals(visitorCaller, parentId)).resolves.toEqual([
        {
          dateValeur: '2022-01-01',
          resultat: hidden,
          objectif: incompleteOfThree(0),
        },
      ]);
    });

    test('masque au visiteur le total de la date du dernier résultat d’un sous-indicateur intermédiaire confidentiel', async () => {
      const { parentId } = await createTree({
        tertiaireResultat: 80,
        communauxIsConfidentiel: true,
      });
      const visitorCaller = await createVisitorCaller();

      await expect(getTotals(visitorCaller, parentId)).resolves.toEqual([
        {
          dateValeur: '2022-01-01',
          resultat: hidden,
          objectif: incompleteOfThree(0),
        },
      ]);
    });
  });

  describe('indicateur prédéfini', () => {
    test('indique le nombre de sous-indicateurs renseignés par la collectivité', async () => {
      const parentId = await getIdOfIndicateur('cae_1.a');
      const dechetsId = await getIdOfIndicateur('cae_1.h');
      const sousIndicateurs = await databaseService.db
        .select({ id: indicateurGroupeTable.enfant })
        .from(indicateurGroupeTable)
        .where(eq(indicateurGroupeTable.parent, parentId));
      const caller = router.createCaller({ user: authenticatedUser });
      await saveValeurs({
        caller,
        indicateurId: dechetsId,
        valeurs: { '2022-01-01': { resultat: 10 } },
      });

      await expect(getTotals(caller, parentId)).resolves.toEqual([
        {
          dateValeur: '2022-01-01',
          resultat: {
            status: 'incomplete',
            filledCount: 1,
            expectedCount: sousIndicateurs.length,
          },
          objectif: {
            status: 'incomplete',
            filledCount: 0,
            expectedCount: sousIndicateurs.length,
          },
        },
      ]);
    });
  });

  describe('segmentation d’un indicateur prédéfini', () => {
    const setupProductionEnr = async (): Promise<{
      caller: Caller;
      parentId: number;
    }> => {
      const parentId = await getIdOfIndicateur('cae_3.a');
      const chaleurId = await getIdOfIndicateur('cae_24.a');
      const methanisationId = await getIdOfIndicateur('cae_3.aa');
      const caller = router.createCaller({ user: authenticatedUser });
      await saveValeurs({
        caller,
        indicateurId: chaleurId,
        valeurs: { '2022-01-01': { resultat: 10 } },
      });
      await saveValeurs({
        caller,
        indicateurId: methanisationId,
        valeurs: { '2022-01-01': { resultat: 4 } },
      });
      return { caller, parentId };
    };

    test('compte les sous-indicateurs de la segmentation par défaut vecteur_filiere quand aucune n’est demandée', async () => {
      const { caller, parentId } = await setupProductionEnr();

      await expect(getTotals(caller, parentId)).resolves.toEqual([
        {
          dateValeur: '2022-01-01',
          resultat: { status: 'incomplete', filledCount: 1, expectedCount: 21 },
          objectif: { status: 'incomplete', filledCount: 0, expectedCount: 21 },
        },
      ]);
    });

    test('somme les deux sous-indicateurs de la segmentation vecteur demandée, dont l’électricité calculée depuis la méthanisation', async () => {
      const { caller, parentId } = await setupProductionEnr();

      await expect(
        caller.indicateurs.valeurs.totals({
          collectiviteId: collectivite.id,
          indicateurId: parentId,
          segmentation: 'vecteur',
        })
      ).resolves.toEqual([
        {
          dateValeur: '2022-01-01',
          resultat: complete(14),
          objectif: { status: 'incomplete', filledCount: 0, expectedCount: 2 },
        },
      ]);
    });
  });

  describe('confidentialité héritée d’un indicateur prédéfini', () => {
    const setupWithConfidentialAncestor = async () => {
      const ancestorId = await getIdOfIndicateur('cae_1.a');
      const parentId = await getIdOfIndicateur('cae_1.c');
      const [sousIndicateur] = await databaseService.db
        .select({ id: indicateurGroupeTable.enfant })
        .from(indicateurGroupeTable)
        .where(eq(indicateurGroupeTable.parent, parentId))
        .limit(1);
      await databaseService.db.insert(indicateurCollectiviteTable).values({
        collectiviteId: collectivite.id,
        indicateurId: ancestorId,
        confidentiel: true,
      });
      onTestFinished(async () => {
        await databaseService.db
          .delete(indicateurCollectiviteTable)
          .where(
            and(
              eq(indicateurCollectiviteTable.collectiviteId, collectivite.id),
              eq(indicateurCollectiviteTable.indicateurId, ancestorId)
            )
          );
      });
      const caller = router.createCaller({ user: authenticatedUser });
      await saveValeurs({
        caller,
        indicateurId: sousIndicateur.id,
        valeurs: {
          '2022-01-01': { resultat: 1 },
          '2023-01-01': { resultat: 2 },
        },
      });
      return { caller, parentId };
    };

    test('masque au visiteur le dernier résultat quand un ancêtre du parent est confidentiel', async () => {
      const { parentId } = await setupWithConfidentialAncestor();
      const visitorCaller = await createVisitorCaller();

      const totals = await getTotals(visitorCaller, parentId);

      expect(totals.map(({ resultat }) => resultat.status)).toEqual([
        'incomplete',
        'hidden',
      ]);
    });

    test('montre au membre le dernier résultat quand un ancêtre du parent est confidentiel', async () => {
      const { caller, parentId } = await setupWithConfidentialAncestor();

      const totals = await getTotals(caller, parentId);

      expect(totals.map(({ resultat }) => resultat.status)).toEqual([
        'incomplete',
        'incomplete',
      ]);
    });
  });

  describe('segmentation d’un indicateur perso', () => {
    test('somme tous les sous-indicateurs quand la segmentation autre est demandée', async () => {
      const {
        caller,
        parentId,
        firstSousIndicateurId,
        secondSousIndicateurId,
      } = await createParentWithTwoSousIndicateurs();
      await saveValeurs({
        caller,
        indicateurId: firstSousIndicateurId,
        valeurs: { '2023-01-01': { resultat: 1 } },
      });
      await saveValeurs({
        caller,
        indicateurId: secondSousIndicateurId,
        valeurs: { '2023-01-01': { resultat: 10 } },
      });

      await expect(
        caller.indicateurs.valeurs.totals({
          collectiviteId: collectivite.id,
          indicateurId: parentId,
          segmentation: 'autre',
        })
      ).resolves.toEqual([
        {
          dateValeur: '2023-01-01',
          resultat: complete(11),
          objectif: filledOfTwo(0),
        },
      ]);
    });

    test('refuse une segmentation que le parent n’a pas', async () => {
      const { caller, parentId } = await createParentWithTwoSousIndicateurs();

      await expect(
        caller.indicateurs.valeurs.totals({
          collectiviteId: collectivite.id,
          indicateurId: parentId,
          segmentation: 'secteur',
        })
      ).rejects.toThrow(/segmentation n'existe pas/);
    });
  });

  describe('catégorie privée portant le nom d’une segmentation', () => {
    const setupWithPrivateSecteur = async (categorieCollectiviteId: number) => {
      const {
        caller,
        parentId,
        firstSousIndicateurId,
        secondSousIndicateurId,
      } = await createParentWithTwoSousIndicateurs();
      const [privateCategorie] = await databaseService.db
        .insert(categorieTagTable)
        .values({ nom: 'secteur', collectiviteId: categorieCollectiviteId })
        .returning({ id: categorieTagTable.id });
      onTestFinished(async () => {
        await databaseService.db
          .delete(categorieTagTable)
          .where(eq(categorieTagTable.id, privateCategorie.id));
      });
      await databaseService.db.insert(indicateurCategorieTagTable).values({
        categorieTagId: privateCategorie.id,
        indicateurId: firstSousIndicateurId,
      });
      await saveValeurs({
        caller,
        indicateurId: firstSousIndicateurId,
        valeurs: { '2023-01-01': { resultat: 1 } },
      });
      await saveValeurs({
        caller,
        indicateurId: secondSousIndicateurId,
        valeurs: { '2023-01-01': { resultat: 10 } },
      });
      return { caller, parentId };
    };

    test('ignore la catégorie privée d’une autre collectivité', async () => {
      const other = await addTestCollectiviteAndUser(databaseService, {
        user: { role: CollectiviteRole.ADMIN },
      });
      onTestFinished(other.cleanup);
      const { caller, parentId } = await setupWithPrivateSecteur(
        other.collectivite.id
      );

      await expect(getTotals(caller, parentId)).resolves.toEqual([
        {
          dateValeur: '2023-01-01',
          resultat: complete(11),
          objectif: filledOfTwo(0),
        },
      ]);
    });

    test('compte la catégorie privée de la collectivité, comme la liste des indicateurs', async () => {
      const { caller, parentId } = await setupWithPrivateSecteur(
        collectivite.id
      );

      await expect(getTotals(caller, parentId)).resolves.toEqual([
        {
          dateValeur: '2023-01-01',
          resultat: complete(1),
          objectif: { status: 'incomplete', filledCount: 0, expectedCount: 1 },
        },
      ]);
    });
  });

  test('refuse un parent qui n’appartient pas à la collectivité', async () => {
    const { caller, parentId } = await createParentWithTwoSousIndicateurs();
    const other = await addTestCollectiviteAndUser(databaseService, {
      user: { role: CollectiviteRole.ADMIN },
    });
    onTestFinished(other.cleanup);
    const otherCaller = router.createCaller({
      user: getAuthUserFromUserCredentials(other.user),
    });

    await expect(
      otherCaller.indicateurs.valeurs.totals({
        collectiviteId: other.collectivite.id,
        indicateurId: parentId,
      })
    ).rejects.toThrow(/n'existe pas/);
    await expect(getTotals(caller, parentId)).resolves.toEqual([]);
  });
});
