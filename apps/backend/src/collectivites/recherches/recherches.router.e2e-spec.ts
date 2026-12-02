import { INestApplication } from '@nestjs/common';
import { addTestCollectiviteAndUser } from '@tet/backend/collectivites/collectivites/collectivites.test-fixture';
import { membreTable } from '@tet/backend/collectivites/membres/membre.table';
import { pickFreeRegionCode } from '@tet/backend/demarches/pcaet/demarches-pcaet.test-fixture';
import {
  createFiche,
  createPlan,
} from '@tet/backend/plans/fiches/fiches.test-fixture';
import { servicesDeconcentresTypes } from '@tet/domain/collectivites';
import { CollectiviteRole } from '@tet/domain/users';
import { labellisationTable } from '@tet/backend/referentiels/labellisations/labellisation.table';
import {
  addAuditeurPermission,
  createAudit,
} from '@tet/backend/referentiels/labellisations/labellisations.test-fixture';
import {
  getAuthUserFromUserCredentials,
  getTestApp,
  getTestDatabase,
  getTestRouter,
  restrictToApiKeyPermissions,
} from '@tet/backend/test';
import { AuthenticatedUser } from '@tet/backend/users/models/auth.models';
import {
  addTestUser,
  addUserRoleSupport,
} from '@tet/backend/users/users/users.test-fixture';
import { AppRouter, TrpcRouter } from '@tet/backend/utils/trpc/trpc.router';
import { inferProcedureInput } from '@trpc/server';
import { eq } from 'drizzle-orm';
import { indicateurDefinitionTable } from '@tet/backend/indicateurs/indicateur/indicateur-definition.table';
import { Snbc3SourceMetadonneeRepository } from '@tet/backend/indicateurs/trajectoires/import-snbc3/snbc3-source-metadonnee.repository';
import { indicateurValeurTable } from '@tet/backend/indicateurs/valeurs/indicateur-valeur.table';
import { onTestFinished } from 'vitest';
import { SQL_CURRENT_TIMESTAMP } from '../../utils/column.utils';

type inputType = inferProcedureInput<
  AppRouter['collectivites']['recherches']['collectivites']
>;

const input: inputType = {
  typesPlan: [],
  regions: [],
  departments: [],
  typesCollectivite: [],
  population: [],
  referentiel: [],
  niveauDeLabellisation: [],
  realiseCourant: [],
  tauxDeRemplissage: [],
  nbCards: 2,
};

const inputWithCondition: inputType = {
  typesPlan: [1, 2],
  nom: 'test avec condition',
  regions: ['27'],
  departments: ['51', '31'],
  typesCollectivite: ['syndicat'],
  population: ['<20000'],
  referentiel: ['eci'],
  niveauDeLabellisation: ['1', '2'],
  realiseCourant: ['50-64', '35-49'],
  tauxDeRemplissage: ['80-99'],
  trierPar: ['score'],
  page: 2,
  nbCards: 2,
};

/**
 * Test que les requêtes s'executent correctement càd sans erreurs de syntaxe
 */
describe('Test recherches collectivite', () => {
  let app: INestApplication;
  let router: TrpcRouter;
  let authenticatedUser: AuthenticatedUser;
  let db: Awaited<ReturnType<typeof getTestDatabase>>;

  beforeAll(async () => {
    app = await getTestApp();
    router = await getTestRouter(app);
    db = await getTestDatabase(app);

    const testUserResult = await addTestUser(db);
    authenticatedUser = getAuthUserFromUserCredentials(testUserResult.user);
  });

  afterAll(async () => {
    await app.close();
  });

  test('Test tab "Collectivités"', async () => {
    const caller = router.createCaller({ user: authenticatedUser });
    const result = await caller.collectivites.recherches.collectivites(input);
    expect(result.items.length).toEqual(2);
  });

  test('Test tab "Collectivités" avec conditions', async () => {
    const caller = router.createCaller({ user: authenticatedUser });
    const result = await caller.collectivites.recherches.collectivites(
      inputWithCondition
    );
    expect(result.items.length).toEqual(0);
  });

  test('Test tab "Collectivités" recherche par nom avec apostrophe', async () => {
    // Un membre actif est requis pour apparaître dans la recherche
    const nom = "Saint-Pierre-d'Arc test recherche";
    const setup = await addTestCollectiviteAndUser(db, {
      user: { role: CollectiviteRole.ADMIN },
      collectivite: { nom },
    });
    onTestFinished(() => setup.cleanup());

    const caller = router.createCaller({ user: authenticatedUser });
    const result = await caller.collectivites.recherches.collectivites({
      ...input,
      nom,
      nbCards: 50,
    });
    expect(result.items.map((item) => item.collectiviteId)).toContain(
      setup.collectivite.id
    );

    const injection = await caller.collectivites.recherches.collectivites({
      ...input,
      nom: "l'Arc'); DROP TABLE collectivite; --",
    });
    expect(injection.items.length).toEqual(0);
  });

  test('Test tab "Collectivités" ne compte pas les valeurs SNBC 3', async () => {
    const nom = `Collectivité test recherche snbc3 ${Date.now()}`;
    const setup = await addTestCollectiviteAndUser(db, {
      user: { role: CollectiviteRole.ADMIN },
      collectivite: { nom },
    });
    onTestFinished(() => setup.cleanup());
    const metadonneeId = await app
      .get(Snbc3SourceMetadonneeRepository)
      .findOrCreateMetadonnee({ dateVersion: '2026-11-08T09:00:00' });
    const [indicateur] = await db.db
      .select({ id: indicateurDefinitionTable.id })
      .from(indicateurDefinitionTable)
      .where(eq(indicateurDefinitionTable.identifiantReferentiel, 'cae_1.a'));
    const valeur = {
      collectiviteId: setup.collectivite.id,
      indicateurId: indicateur.id,
      dateValeur: '2030-01-01',
      objectif: 42,
    };
    await db.db
      .insert(indicateurValeurTable)
      .values({ ...valeur, metadonneeId });

    const caller = router.createCaller({ user: authenticatedUser });
    const search = async () =>
      (
        await caller.collectivites.recherches.collectivites({
          ...input,
          nom,
          nbCards: 50,
        })
      ).items.find((item) => item.collectiviteId === setup.collectivite.id);

    // `COUNT` revient en chaîne (bigint).
    expect(Number((await search())?.nbIndicateurs)).toBe(0);

    // Témoin : une valeur saisie est comptée.
    await db.db.insert(indicateurValeurTable).values(valeur);
    expect(Number((await search())?.nbIndicateurs)).toBe(1);
  });

  /**
   * Un service de l'État est une ligne `collectivite` sans en être : pas de
   * territoire, pas de référentiel, pas de plan. Il n'a rien à faire dans un
   * annuaire de collectivités, quel que soit l'onglet — et surtout pas dans une
   * recherche par nom, où « ADEME » ou « DREAL » les ramènerait tous.
   */
  test.each(servicesDeconcentresTypes)(
    'écarte les collectivités de type %s de la recherche',
    async (type) => {
      // Avec un membre actif : la recherche ne montre que les collectivités qui
      // en ont un, et sans lui le service serait écarté par ce filtre-là — le
      // test passerait sans rien prouver.
      const service = await addTestCollectiviteAndUser(db, {
        user: { role: CollectiviteRole.ADMIN },
        collectivite: {
          type,
          nom: `Service test recherche ${type}`,
          // Un service national ne porte aucun code géographique, les autres en
          // portent un : le tirage évite l'index unique par région.
          ...(type === 'service_national'
            ? {}
            : { regionCode: await pickFreeRegionCode(db, type) }),
        },
      });
      onTestFinished(() => service.cleanup());

      const caller = router.createCaller({ user: authenticatedUser });
      const parNom = await caller.collectivites.recherches.collectivites({
        ...input,
        nom: 'Service test recherche',
        nbCards: 50,
      });

      expect(parNom.items).toEqual([]);
    }
  );

  test('Test tab "Référentiels"', async () => {
    const caller = router.createCaller({ user: authenticatedUser });
    const result = await caller.collectivites.recherches.referentiels(input);
    expect(result.items.length).toEqual(2);
  });

  test('Test tab "Référentiels" avec conditions', async () => {
    const caller = router.createCaller({ user: authenticatedUser });
    const result = await caller.collectivites.recherches.referentiels(
      inputWithCondition
    );
    expect(result.items.length).toEqual(0);
  });

  test('Test tab "Référentiels" filtre étoiles ciblé sur TE', async () => {
    const setup = await addTestCollectiviteAndUser(db);

    try {
      await db.db
        .delete(labellisationTable)
        .where(eq(labellisationTable.collectiviteId, setup.collectivite.id));

      await db.db.insert(labellisationTable).values([
        {
          collectiviteId: setup.collectivite.id,
          referentiel: 'te',
          obtenueLe: SQL_CURRENT_TIMESTAMP,
          etoiles: 3,
        },
        {
          collectiviteId: setup.collectivite.id,
          referentiel: 'eci',
          obtenueLe: SQL_CURRENT_TIMESTAMP,
          etoiles: 1,
        },
      ]);

      const caller = router.createCaller({ user: authenticatedUser });

      const teFilters: inputType = {
        ...input,
        referentiel: ['te'],
        niveauDeLabellisation: ['3'],
        nbCards: 50,
      };

      const teResult = await caller.collectivites.recherches.referentiels(
        teFilters
      );
      expect(
        teResult.items.some(
          (collectivite) =>
            collectivite.collectiviteId === setup.collectivite.id
        )
      ).toBe(true);

      const caeResult = await caller.collectivites.recherches.referentiels({
        ...teFilters,
        referentiel: ['cae'],
      });
      expect(
        caeResult.items.some(
          (collectivite) =>
            collectivite.collectiviteId === setup.collectivite.id
        )
      ).toBe(false);
    } finally {
      await db.db
        .delete(labellisationTable)
        .where(eq(labellisationTable.collectiviteId, setup.collectivite.id));
      await setup.cleanup();
    }
  });

  test('Test tab "Référentiels" filtre étoiles tous référentiels cochés (Tous)', async () => {
    const setup = await addTestCollectiviteAndUser(db);

    try {
      await db.db
        .delete(labellisationTable)
        .where(eq(labellisationTable.collectiviteId, setup.collectivite.id));

      await db.db.insert(labellisationTable).values({
        collectiviteId: setup.collectivite.id,
        referentiel: 'te',
        obtenueLe: SQL_CURRENT_TIMESTAMP,
        etoiles: 3,
      });

      const caller = router.createCaller({ user: authenticatedUser });

      const tousLesReferentielsFiltres: inputType = {
        ...input,
        referentiel: [],
        niveauDeLabellisation: ['3'],
        nbCards: 50,
      };

      const result = await caller.collectivites.recherches.referentiels(
        tousLesReferentielsFiltres
      );

      expect(
        result.items.some(
          (collectivite) =>
            collectivite.collectiviteId === setup.collectivite.id
        )
      ).toBe(true);
    } finally {
      await db.db
        .delete(labellisationTable)
        .where(eq(labellisationTable.collectiviteId, setup.collectivite.id));
      await setup.cleanup();
    }
  });

  test('Test tab "Plans d action"', async () => {
    const caller = router.createCaller({ user: authenticatedUser });
    const result = await caller.collectivites.recherches.plans(input);
    expect(result.items.length).toEqual(2);
  });

  test('Test tab "Plans d action" avec conditions', async () => {
    const caller = router.createCaller({ user: authenticatedUser });
    const result = await caller.collectivites.recherches.plans(
      inputWithCondition
    );
    expect(result.items.length).toEqual(0);
  });

  test('trie les trois onglets et conserve les comptes pendant la pagination', async () => {
    const nom = `Pagination recherche ${crypto.randomUUID()}`;
    const collectiviteIds: Record<string, number> = {};
    // Insérer dans un ordre différent de celui attendu dans les résultats.
    for (const suffix of ['C', 'A', 'B']) {
      const setup = await addTestCollectiviteAndUser(db, {
        user: { role: CollectiviteRole.ADMIN },
        collectivite: { nom: `${nom} ${suffix}` },
      });
      onTestFinished(() => setup.cleanup());
      collectiviteIds[suffix] = setup.collectivite.id;
      await createPlan({
        caller: router.createCaller({
          user: getAuthUserFromUserCredentials(setup.user),
        }),
        planData: { collectiviteId: setup.collectivite.id, nom: 'Plan test' },
      });
    }

    const recherches = router.createCaller({ user: authenticatedUser })
      .collectivites.recherches;
    const filters: inputType = { ...input, nom, trierPar: ['nom'] };
    for (const tab of ['collectivites', 'referentiels', 'plans'] as const) {
      const firstPage = await recherches[tab](filters);
      const secondPage = await recherches[tab]({ ...filters, page: 2 });
      const pastLastPage = await recherches[tab]({ ...filters, page: 3 });

      expect(firstPage.count, tab).toBe(3);
      expect(
        firstPage.items.map((item) => item.collectiviteId),
        tab
      ).toEqual([collectiviteIds.A, collectiviteIds.B]);
      expect(secondPage.count, tab).toBe(3);
      expect(
        secondPage.items.map((item) => item.collectiviteId),
        tab
      ).toEqual([collectiviteIds.C]);
      // Les onglets paginés en SQL renvoient 0 au-delà de la dernière page.
      // Les plans, paginés en mémoire, conservent le compte total.
      expect(pastLastPage, tab).toEqual({
        count: tab === 'plans' ? 3 : 0,
        items: [],
      });
    }
  });

  /**
   * Les contacts (nom, e-mail, téléphone) sont réservés aux utilisateurs
   * vérifiés et membres actifs d'au moins une collectivité.
   */
  describe('contacts', () => {
    test('applique la visibilité aux référentiels et aux plans', async () => {
      const nom = `Contacts autres onglets ${crypto.randomUUID()}`;
      const cible = await addTestCollectiviteAndUser(db, {
        user: { role: CollectiviteRole.ADMIN },
        collectivite: { nom },
      });
      onTestFinished(() => cible.cleanup());
      await db.db.insert(membreTable).values({
        collectiviteId: cible.collectivite.id,
        userId: cible.user.id,
        estReferent: true,
      });

      const membreCaller = router.createCaller({
        user: getAuthUserFromUserCredentials(cible.user),
      });
      const plan = await createPlan({
        caller: membreCaller,
        planData: { collectiviteId: cible.collectivite.id, nom: 'Plan test' },
      });
      await createFiche({
        caller: membreCaller,
        ficheInput: {
          collectiviteId: cible.collectivite.id,
          titre: 'Fiche avec pilote',
          axeId: plan.id,
          pilotes: [{ userId: cible.user.id }],
        },
      });

      const nonMembreCaller = router.createCaller({ user: authenticatedUser });
      for (const tab of ['referentiels', 'plans'] as const) {
        const filters = { ...input, nom };
        const visible = await membreCaller.collectivites.recherches[tab](
          filters
        );
        expect(visible.items, tab).toHaveLength(1);
        expect(visible.items[0].contacts, tab).toEqual([
          expect.objectContaining({ email: cible.user.email }),
        ]);

        const masked = await nonMembreCaller.collectivites.recherches[tab](
          filters
        );
        expect(masked, tab).toEqual({
          ...visible,
          items: visible.items.map((item) => ({ ...item, contacts: [] })),
        });
      }
    });

    const contactsOf = async (
      user: AuthenticatedUser,
      collectiviteId: number,
      nom: string
    ) => {
      const caller = router.createCaller({ user });
      const result = await caller.collectivites.recherches.collectivites({
        ...input,
        nom,
        nbCards: 50,
      });
      return result.items.find((item) => item.collectiviteId === collectiviteId)
        ?.contacts;
    };

    const setupCibleEtLecteur = async (lecteur: {
      membre: boolean;
      verified: boolean;
    }) => {
      const nom = `Contacts test recherche ${crypto.randomUUID()}`;
      const cible = await addTestCollectiviteAndUser(db, {
        user: { role: CollectiviteRole.ADMIN },
        collectivite: { nom },
      });
      onTestFinished(() => cible.cleanup());

      const lecteurSetup = lecteur.membre
        ? await addTestCollectiviteAndUser(db, {
            user: {
              role: CollectiviteRole.LECTURE,
              verified: lecteur.verified,
            },
          })
        : await addTestUser(db, {
            collectiviteId: null,
            role: CollectiviteRole.LECTURE,
            verified: lecteur.verified,
          });
      onTestFinished(() => lecteurSetup.cleanup());

      return {
        nom,
        collectiviteId: cible.collectivite.id,
        lecteur: getAuthUserFromUserCredentials(lecteurSetup.user),
      };
    };

    test('visibles pour un membre vérifié', async () => {
      const { nom, collectiviteId, lecteur } = await setupCibleEtLecteur({
        membre: true,
        verified: true,
      });
      expect(await contactsOf(lecteur, collectiviteId, nom)).toHaveLength(1);
    });

    test("masqués pour une clé d'API sans collectivites.membres.read, même d'un membre vérifié", async () => {
      const { nom, collectiviteId, lecteur } = await setupCibleEtLecteur({
        membre: true,
        verified: true,
      });
      expect(
        await contactsOf(
          restrictToApiKeyPermissions(lecteur, [
            'collectivites.read',
            'indicateurs.indicateurs.read',
          ]),
          collectiviteId,
          nom
        )
      ).toEqual([]);
    });

    test("masqués pour un utilisateur vérifié membre d'aucune collectivité", async () => {
      const { nom, collectiviteId, lecteur } = await setupCibleEtLecteur({
        membre: false,
        verified: true,
      });
      expect(await contactsOf(lecteur, collectiviteId, nom)).toEqual([]);
    });

    test("masqués pour un auditeur vérifié membre d'aucune collectivité", async () => {
      const { nom, collectiviteId, lecteur } = await setupCibleEtLecteur({
        membre: false,
        verified: true,
      });
      const { audit, cleanup: cleanupAudit } = await createAudit({
        databaseService: db,
        collectiviteId,
        referentielId: 'cae',
      });
      const { cleanup: cleanupAuditeur } = await addAuditeurPermission({
        databaseService: db,
        auditId: audit.id,
        userId: lecteur.id,
      });
      onTestFinished(async () => {
        await cleanupAuditeur();
        await cleanupAudit();
      });

      expect(await contactsOf(lecteur, collectiviteId, nom)).toEqual([]);
    });

    test("visibles pour le support même membre d'aucune collectivité", async () => {
      const { nom, collectiviteId, lecteur } = await setupCibleEtLecteur({
        membre: false,
        verified: true,
      });
      const { cleanup } = await addUserRoleSupport({
        databaseService: db,
        userId: lecteur.id,
      });
      onTestFinished(cleanup);

      expect(await contactsOf(lecteur, collectiviteId, nom)).toHaveLength(1);
    });

    test('masqués pour un membre non vérifié', async () => {
      const { nom, collectiviteId, lecteur } = await setupCibleEtLecteur({
        membre: true,
        verified: false,
      });
      expect(await contactsOf(lecteur, collectiviteId, nom)).toEqual([]);
    });
  });
});
