import { addTestCollectivite } from '@tet/backend/collectivites/collectivites/collectivites.test-fixture';
import { createPersonneTag } from '@tet/backend/collectivites/tags/personnes/personne-tag.fixture';
import { demarcheTable } from '@tet/backend/demarches/shared/models/demarche.table';
import { ficheActionNoteTable } from '@tet/backend/plans/fiches/fiche-action-note/fiche-action-note.table';
import { axeTable } from '@tet/backend/plans/fiches/shared/models/axe.table';
import { ficheActionAxeTable } from '@tet/backend/plans/fiches/shared/models/fiche-action-axe.table';
import { ficheActionPiloteTable } from '@tet/backend/plans/fiches/shared/models/fiche-action-pilote.table';
import { ficheActionTable } from '@tet/backend/plans/fiches/shared/models/fiche-action.table';
import { getTestApp, getTestDatabase, getTestRouter } from '@tet/backend/test';
import { addTestUser } from '@tet/backend/users/users/users.test-fixture';
import { DatabaseService } from '@tet/backend/utils/database/database.service';
import { TrpcRouter } from '@tet/backend/utils/trpc/trpc.router';
import type { Collectivite } from '@tet/domain/collectivites';
import {
  DEMARCHE_PCAET_EN_COURS_STATUSES,
  DemarchePcaetStatusEnum,
  DemarcheTypeEnum,
  type DemarchePcaetStatus,
} from '@tet/domain/demarches';
import { PlanStatusEnum, type PlanStatus } from '@tet/domain/plans';
import { CollectiviteRole } from '@tet/domain/users';
import { attachTestPlanToDemarchePcaet } from '../demarches-pcaet.test-fixture';

const sortedKeys = (objet: object) => Object.keys(objet).sort();

const CHAMPS_FICHE = [
  'dateDebut',
  'dateFin',
  'id',
  'jauge',
  'jaugeModifieeLe',
  'modifieLe',
  'pilotes',
  'priorite',
  'statut',
  'titre',
].sort();

const SECRET = 'NE-DOIT-PAS-SORTIR';

describe('programme d’actions de la page publique d’un PCAET', () => {
  let router: TrpcRouter;
  let db: DatabaseService;

  beforeAll(async () => {
    const app = await getTestApp();
    router = await getTestRouter(app);
    db = await getTestDatabase(app);

    return async () => {
      await app.close();
    };
  });

  let ipSuivante = 1;
  const anonymousCaller = () =>
    router.createCaller({ user: null, clientIp: `198.51.102.${ipSuivante++}` })
      .demarches.pcaet;

  const addCollectivite = async (
    args: Partial<Collectivite> = {}
  ): Promise<{ collectivite: Collectivite; userId: string }> => {
    const siren = `8${Math.random().toString().substring(2, 10)}`;
    const { collectivite } = await addTestCollectivite(db, {
      nom: `Programme PCAET ${siren}`,
      siren,
      natureInsee: 'CC',
      population: 50_000,
      ...args,
    });
    const { user } = await addTestUser(db, {
      collectiviteId: collectivite.id,
      role: CollectiviteRole.EDITION,
    });
    return { collectivite, userId: user.id };
  };

  const addDemarche = async (
    collectiviteId: number,
    status: DemarchePcaetStatus = DemarchePcaetStatusEnum.PUBLIE
  ) => {
    const [demarche] = await db.db
      .insert(demarcheTable)
      .values({
        collectiviteId,
        type: DemarcheTypeEnum.PCAET,
        titre: 'Plan Climat 2025-2031',
        status,
        adoptedAt: '2025-03-24',
        publishedAt: '2025-03-24T12:00:00Z',
      })
      .returning();
    return demarche;
  };

  const addPlan = (
    collectiviteId: number,
    demarcheId: number,
    { nom, status }: { nom?: string; status?: PlanStatus } = {}
  ) =>
    attachTestPlanToDemarchePcaet(db, {
      collectiviteId,
      demarcheId,
      nom,
      status,
    });

  const addAxe = async (
    collectiviteId: number,
    { parent, plan, nom }: { parent: number; plan: number; nom: string }
  ) => {
    const [axe] = await db.db
      .insert(axeTable)
      .values({ nom, collectiviteId, parent, plan })
      .returning({ id: axeTable.id });
    return axe;
  };

  const addFiche = async (
    {
      collectiviteId,
      axeId,
      userId,
    }: { collectiviteId: number; axeId: number; userId: string },
    values: Partial<typeof ficheActionTable.$inferInsert> = {}
  ) => {
    const [fiche] = await db.db
      .insert(ficheActionTable)
      .values({ collectiviteId, titre: 'Fiche publique', ...values })
      .returning({ id: ficheActionTable.id });
    await db.db
      .insert(ficheActionAxeTable)
      .values({ ficheId: fiche.id, axeId, createdBy: userId });
    return fiche;
  };

  test('un visiteur sans compte lit axes, sous-axes et fiches, champ par champ', async () => {
    const { collectivite, userId } = await addCollectivite();
    const demarche = await addDemarche(collectivite.id);
    const plan = await addPlan(collectivite.id, demarche.id, {
      nom: 'Programme 2025',
    });
    const axe = await addAxe(collectivite.id, {
      parent: plan.id,
      plan: plan.id,
      nom: '1. Habitat',
    });
    const sousAxe = await addAxe(collectivite.id, {
      parent: axe.id,
      plan: plan.id,
      nom: '1.1 Rénovation',
    });

    const ficheDuPlan = await addFiche({
      collectiviteId: collectivite.id,
      axeId: plan.id,
      userId,
    });
    const fiche = await addFiche(
      { collectiviteId: collectivite.id, axeId: sousAxe.id, userId },
      {
        titre: 'Rénover 3 000 logements par an',
        priorite: 'Élevé',
        statut: 'En cours',
        dateDebut: '2025-01-01T00:00:00Z',
        dateFin: '2028-12-31T00:00:00Z',
        jauge: 40,
        description: SECRET,
        objectifs: SECRET,
        ressources: SECRET,
        financements: SECRET,
        budgetPrevisionnel: '987654321',
        participationCitoyenne: SECRET,
        createdBy: userId,
        modifiedBy: userId,
      }
    );
    await db.db.insert(ficheActionNoteTable).values({
      ficheId: fiche.id,
      dateNote: '2025-06-01',
      note: SECRET,
      createdBy: userId,
      modifiedBy: userId,
    });
    const tag = await createPersonneTag({
      database: db,
      tagData: { collectiviteId: collectivite.id, nom: 'Élise Martin' },
    });
    await db.db.insert(ficheActionPiloteTable).values([
      { ficheId: fiche.id, tagId: tag.id, createdBy: userId },
      { ficheId: fiche.id, userId, createdBy: userId },
    ]);

    const programme = await anonymousCaller().getPagePcaetProgramme({
      pcaetId: demarche.id,
    });

    expect(sortedKeys(programme)).toEqual(['plans']);
    expect(programme.plans).toHaveLength(1);
    const [planLu] = programme.plans;
    expect(sortedKeys(planLu)).toEqual(
      ['axes', 'fiches', 'id', 'nbFiches', 'nom', 'status'].sort()
    );
    expect(planLu).toMatchObject({
      id: plan.id,
      nom: 'Programme 2025',
      status: PlanStatusEnum.ACTIVE,
      nbFiches: 2,
    });
    expect(planLu.fiches.map(({ id }) => id)).toEqual([ficheDuPlan.id]);
    expect(
      planLu.axes.map(({ id, nom, depth }) => ({ id, nom, depth }))
    ).toEqual([
      { id: axe.id, nom: '1. Habitat', depth: 1 },
      { id: sousAxe.id, nom: '1.1 Rénovation', depth: 2 },
    ]);
    for (const axeLu of planLu.axes) {
      expect(sortedKeys(axeLu)).toEqual(['depth', 'fiches', 'id', 'nom']);
    }

    const [ficheLue] = planLu.axes[1].fiches;
    for (const ficheVue of [ficheLue, ...planLu.fiches]) {
      expect(sortedKeys(ficheVue)).toEqual(CHAMPS_FICHE);
    }
    expect(ficheLue).toMatchObject({
      id: fiche.id,
      titre: 'Rénover 3 000 logements par an',
      priorite: 'Élevé',
      statut: 'En cours',
      jauge: 40,
    });
    expect(ficheLue.dateDebut).toMatch(/^2025-01-01/);
    expect(ficheLue.dateFin).toMatch(/^2028-12-31/);
    expect(ficheLue.modifieLe).toEqual(expect.any(String));
    expect(ficheLue.pilotes).toHaveLength(2);
    expect(ficheLue.pilotes.map(sortedKeys)).toEqual([['nom'], ['nom']]);
    expect(ficheLue.pilotes.map(({ nom }) => nom)).toContain('Élise Martin');

    const json = JSON.stringify(programme);
    expect(json).not.toContain(SECRET);
    expect(json).not.toContain('987654321');
    expect(json).not.toContain(userId);
    expect(json).not.toContain('restreint');
    expect(json).not.toContain('collectiviteId');
  });

  test('les fiches restreintes, supprimées et les sous-fiches ne sortent pas', async () => {
    const { collectivite, userId } = await addCollectivite();
    const demarche = await addDemarche(collectivite.id);
    const plan = await addPlan(collectivite.id, demarche.id);
    const axe = await addAxe(collectivite.id, {
      parent: plan.id,
      plan: plan.id,
      nom: '1. Mobilités',
    });
    const contexte = { collectiviteId: collectivite.id, userId };

    const publique = await addFiche({ ...contexte, axeId: axe.id });
    await addFiche(
      { ...contexte, axeId: axe.id },
      { titre: `Restreinte ${SECRET}`, restreint: true }
    );
    await addFiche(
      { ...contexte, axeId: plan.id },
      { titre: `Restreinte du plan ${SECRET}`, restreint: true }
    );
    await addFiche(
      { ...contexte, axeId: axe.id },
      { titre: `Supprimée ${SECRET}`, deleted: true }
    );
    await addFiche(
      { ...contexte, axeId: axe.id },
      { titre: `Sous-fiche ${SECRET}`, parentId: publique.id }
    );

    const programme = await anonymousCaller().getPagePcaetProgramme({
      pcaetId: demarche.id,
    });

    const [planLu] = programme.plans;
    expect(planLu.fiches).toEqual([]);
    expect(planLu.axes[0].fiches.map(({ id }) => id)).toEqual([publique.id]);
    expect(planLu.nbFiches).toBe(1);
    expect(JSON.stringify(programme)).not.toContain(SECRET);
  });

  test.each([
    PlanStatusEnum.IMPORTING,
    PlanStatusEnum.TO_VERIFY,
    PlanStatusEnum.FAILED,
  ])('un plan au statut %s ne sort pas', async (status) => {
    const { collectivite, userId } = await addCollectivite();
    const demarche = await addDemarche(collectivite.id);
    const planActif = await addPlan(collectivite.id, demarche.id);
    const planInactif = await addPlan(collectivite.id, demarche.id, {
      nom: `Plan ${SECRET}`,
      status,
    });
    await addFiche(
      { collectiviteId: collectivite.id, axeId: planInactif.id, userId },
      { titre: `Fiche ${SECRET}` }
    );

    const programme = await anonymousCaller().getPagePcaetProgramme({
      pcaetId: demarche.id,
    });

    expect(programme.plans.map(({ id }) => id)).toEqual([planActif.id]);
    expect(JSON.stringify(programme)).not.toContain(SECRET);
  });

  test.each(DEMARCHE_PCAET_EN_COURS_STATUSES)(
    'un dépôt au statut %s est introuvable',
    async (status) => {
      const { collectivite } = await addCollectivite();
      const demarche = await addDemarche(collectivite.id, status);

      await expect(
        anonymousCaller().getPagePcaetProgramme({ pcaetId: demarche.id })
      ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    }
  );

  test('le programme d’une collectivité en accès restreint est introuvable', async () => {
    const { collectivite } = await addCollectivite({ accesRestreint: true });
    const demarche = await addDemarche(collectivite.id);

    await expect(
      anonymousCaller().getPagePcaetProgramme({ pcaetId: demarche.id })
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  test('un PCAET archivé garde son programme lisible', async () => {
    const { collectivite } = await addCollectivite();
    const demarche = await addDemarche(
      collectivite.id,
      DemarchePcaetStatusEnum.ARCHIVE
    );
    await addPlan(collectivite.id, demarche.id);

    const programme = await anonymousCaller().getPagePcaetProgramme({
      pcaetId: demarche.id,
    });

    expect(programme.plans).toHaveLength(1);
  });
});
