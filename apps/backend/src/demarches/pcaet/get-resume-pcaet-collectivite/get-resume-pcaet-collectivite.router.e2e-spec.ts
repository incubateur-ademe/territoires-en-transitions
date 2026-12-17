import { INestApplication } from '@nestjs/common';
import { addTestCollectivite } from '@tet/backend/collectivites/collectivites/collectivites.test-fixture';
import { collectiviteRelationsTable } from '@tet/backend/collectivites/shared/models/collectivite-relations.table';
import { createPersonneTag } from '@tet/backend/collectivites/tags/personnes/personne-tag.fixture';
import { demarchePcaetCollectiviteCouverteTable } from '@tet/backend/demarches/shared/models/demarche-pcaet-collectivite-couverte.table';
import { demarchePiloteTable } from '@tet/backend/demarches/shared/models/demarche-pilote.table';
import { demarchePlanActionTable } from '@tet/backend/demarches/shared/models/demarche-plan-action.table';
import { demarcheTable } from '@tet/backend/demarches/shared/models/demarche.table';
import { axeTable } from '@tet/backend/plans/fiches/shared/models/axe.table';
import { ficheActionAxeTable } from '@tet/backend/plans/fiches/shared/models/fiche-action-axe.table';
import { ficheActionTable } from '@tet/backend/plans/fiches/shared/models/fiche-action.table';
import { getTestApp, getTestDatabase, getTestRouter } from '@tet/backend/test';
import { addTestUser } from '@tet/backend/users/users/users.test-fixture';
import { DatabaseService } from '@tet/backend/utils/database/database.service';
import { TrpcRouter } from '@tet/backend/utils/trpc/trpc.router';
import {
  collectiviteTypeEnum,
  type Collectivite,
} from '@tet/domain/collectivites';
import {
  CollectivitePcaetObligationEnum,
  DEMARCHE_PCAET_EN_COURS_STATUSES,
  DemarchePcaetStatusEnum,
  DemarcheTypeEnum,
  PcaetStatutPublicEnum,
  ResumePcaetCouvertureEnum,
  type DemarchePcaetStatus,
} from '@tet/domain/demarches';
import {
  PlanStatusEnum,
  StatutEnum,
  type PlanStatus,
  type Statut,
} from '@tet/domain/plans';
import { eq, inArray } from 'drizzle-orm';
import { RESUME_PCAET_COLLECTIVITE_RATE_LIMIT } from './get-resume-pcaet-collectivite.router';

const sortedKeys = (objet: object) => Object.keys(objet).sort();

describe('résumé du PCAET sur la fiche collectivité', () => {
  let app: INestApplication;
  let router: TrpcRouter;
  let db: DatabaseService;
  let auteurId: string;
  const cleanups: (() => Promise<void>)[] = [];

  beforeAll(async () => {
    app = await getTestApp();
    router = await getTestRouter(app);
    db = await getTestDatabase(app);
    const auteur = await addTestUser(db);
    auteurId = auteur.user.id;
    cleanups.push(auteur.cleanup);

    return async () => {
      for (const cleanup of cleanups.reverse()) {
        await cleanup();
      }
      await app.close();
    };
  });

  let ipSuivante = 1;
  const anonymousCaller = (clientIp = `198.51.102.${ipSuivante++}`) =>
    router.createCaller({ user: null, clientIp }).demarches.pcaet;

  const getResume = (collectiviteCode: string) =>
    anonymousCaller().getResumePcaetCollectivite({ collectiviteCode });

  const addCollectivite = async (
    args: Partial<Collectivite> = {}
  ): Promise<Collectivite> => {
    const siren = `7${Math.random().toString().substring(2, 10)}`;
    const { collectivite, cleanup } = await addTestCollectivite(db, {
      nom: `Fiche PCAET ${siren}`,
      siren,
      natureInsee: 'CC',
      population: 50_000,
      ...args,
    });
    cleanups.push(cleanup);
    return collectivite;
  };

  const addCommune = async (epciId: number) => {
    const communeCode = `9${Math.random().toString().substring(2, 6)}`;
    const commune = await addCollectivite({
      type: collectiviteTypeEnum.COMMUNE,
      natureInsee: null,
      siren: null,
      communeCode,
      population: 3_000,
    });
    await db.db
      .insert(collectiviteRelationsTable)
      .values({ id: commune.id, parentId: epciId });
    return { commune, communeCode };
  };

  const addDemarche = async (
    collectiviteId: number,
    {
      status,
      adoptedAt = null,
    }: { status: DemarchePcaetStatus; adoptedAt?: string | null }
  ) => {
    const [demarche] = await db.db
      .insert(demarcheTable)
      .values({
        collectiviteId,
        type: DemarcheTypeEnum.PCAET,
        titre: 'Plan Climat 2022-2028',
        description: 'Description interne',
        status,
        adoptedAt,
        launchedAt: '2020-02-01T10:00:00Z',
        transmittedAt: '2021-06-01T10:00:00Z',
        publishedAt: adoptedAt ? `${adoptedAt}T12:00:00Z` : null,
        avisDeadlineAt: '2021-09-01T10:00:00Z',
      })
      .returning();
    return demarche;
  };

  const couvrir = async (demarcheId: number, collectiviteId: number) => {
    await db.db
      .insert(demarchePcaetCollectiviteCouverteTable)
      .values({ demarcheId, collectiviteId });
  };

  const addPlan = async (
    collectiviteId: number,
    demarcheId: number,
    fiches: { statut: Statut | null; restreint?: boolean; deleted?: boolean }[],
    status: PlanStatus = PlanStatusEnum.ACTIVE
  ) => {
    const [plan] = await db.db
      .insert(axeTable)
      .values({ nom: 'Programme', collectiviteId, status })
      .returning({ id: axeTable.id });
    const [axe] = await db.db
      .insert(axeTable)
      .values({ nom: 'Axe 1', collectiviteId, plan: plan.id, parent: plan.id })
      .returning({ id: axeTable.id });
    const ficheIds: number[] = [];
    for (const [index, fiche] of fiches.entries()) {
      const [row] = await db.db
        .insert(ficheActionTable)
        .values({
          titre: `Fiche ${index}`,
          collectiviteId,
          statut: fiche.statut,
          restreint: fiche.restreint ?? false,
          deleted: fiche.deleted ?? false,
        })
        .returning({ id: ficheActionTable.id });
      ficheIds.push(row.id);
      await db.db.insert(ficheActionAxeTable).values({
        ficheId: row.id,
        axeId: index % 2 === 0 ? plan.id : axe.id,
        createdBy: auteurId,
      });
    }
    await db.db
      .insert(demarchePlanActionTable)
      .values({ demarcheId, planActionId: plan.id });

    cleanups.push(async () => {
      await db.db
        .delete(demarchePlanActionTable)
        .where(eq(demarchePlanActionTable.planActionId, plan.id));
      if (ficheIds.length > 0) {
        await db.db
          .delete(ficheActionAxeTable)
          .where(inArray(ficheActionAxeTable.ficheId, ficheIds));
        await db.db
          .delete(ficheActionTable)
          .where(inArray(ficheActionTable.id, ficheIds));
      }
      await db.db.delete(axeTable).where(eq(axeTable.id, axe.id));
      await db.db.delete(axeTable).where(eq(axeTable.id, plan.id));
    });
  };

  test('un visiteur sans compte lit le résumé d’un PCAET adopté propre, champ par champ', async () => {
    const epci = await addCollectivite();
    await addCommune(epci.id);
    await addCommune(epci.id);
    const demarche = await addDemarche(epci.id, {
      status: DemarchePcaetStatusEnum.PUBLIE,
      adoptedAt: '2022-03-24',
    });
    const tag = await createPersonneTag({
      database: db,
      tagData: { collectiviteId: epci.id, nom: 'Élise Martin' },
    });
    cleanups.push(tag.cleanup);
    await db.db
      .insert(demarchePiloteTable)
      .values({ demarcheId: demarche.id, tagId: tag.id });
    await addPlan(epci.id, demarche.id, [
      { statut: StatutEnum.EN_COURS },
      { statut: StatutEnum.REALISE },
      { statut: StatutEnum.A_VENIR },
      { statut: null },
      { statut: StatutEnum.EN_COURS, restreint: true },
      { statut: StatutEnum.EN_COURS, deleted: true },
    ]);
    await addPlan(
      epci.id,
      demarche.id,
      [{ statut: StatutEnum.EN_COURS }],
      PlanStatusEnum.IMPORTING
    );

    const resume = await getResume(epci.siren ?? '');

    expect(resume).not.toBeNull();
    expect(sortedKeys(resume ?? {})).toEqual(
      [
        'dateAdoption',
        'dateTransmission',
        'etapeDemarche',
        'obligation',
        'pcaet',
        'precedent',
        'statut',
      ].sort()
    );
    const pcaet = resume?.pcaet;
    expect(sortedKeys(pcaet ?? {})).toEqual(
      [
        'adopteLe',
        'couverture',
        'id',
        'nbActions',
        'partActionsEngagees',
        'periode',
        'pilotes',
        'porteur',
        'territoireCouvert',
        'titre',
      ].sort()
    );
    expect(sortedKeys(pcaet?.porteur ?? {})).toEqual(['code', 'nom']);
    expect(sortedKeys(pcaet?.periode ?? {})).toEqual(['debut', 'fin']);
    expect(sortedKeys(pcaet?.territoireCouvert ?? {})).toEqual([
      'nbCommunes',
      'nbEpciCouvertes',
    ]);
    expect(pcaet?.pilotes.map(sortedKeys)).toEqual([['nom']]);
    expect(resume).toEqual({
      statut: PcaetStatutPublicEnum.ADOPTE,
      etapeDemarche: null,
      dateTransmission: null,
      dateAdoption: '2022-03-24',
      obligation: CollectivitePcaetObligationEnum.OBLIGATOIRE,
      precedent: null,
      pcaet: {
        id: demarche.id,
        titre: 'Plan Climat 2022-2028',
        couverture: ResumePcaetCouvertureEnum.PROPRE,
        adopteLe: '2022-03-24',
        periode: { debut: 2022, fin: 2028 },
        porteur: { code: epci.siren, nom: epci.nom },
        pilotes: [{ nom: 'Élise Martin' }],
        territoireCouvert: { nbCommunes: 2, nbEpciCouvertes: 0 },
        nbActions: 4,
        partActionsEngagees: 50,
      },
    });
  });

  test('une EPCI couverte voit le PCAET plus récent de son Supra', async () => {
    const epci = await addCollectivite();
    const autreEpci = await addCollectivite();
    const epciRestreinte = await addCollectivite({ accesRestreint: true });
    const supra = await addCollectivite({ natureInsee: 'PETR' });
    await addDemarche(epci.id, {
      status: DemarchePcaetStatusEnum.PUBLIE,
      adoptedAt: '2018-01-01',
    });
    const demarcheSupra = await addDemarche(supra.id, {
      status: DemarchePcaetStatusEnum.PUBLIE,
      adoptedAt: '2021-11-18',
    });
    await couvrir(demarcheSupra.id, epci.id);
    await couvrir(demarcheSupra.id, autreEpci.id);
    await couvrir(demarcheSupra.id, epciRestreinte.id);

    const resume = await getResume(epci.siren ?? '');

    expect(resume?.statut).toBe(PcaetStatutPublicEnum.ADOPTE);
    expect(resume?.pcaet).toMatchObject({
      id: demarcheSupra.id,
      couverture: ResumePcaetCouvertureEnum.COUVRANTE,
      porteur: { code: supra.siren, nom: supra.nom },
      territoireCouvert: { nbEpciCouvertes: 2 },
      periode: { debut: 2021, fin: 2027 },
      nbActions: 0,
      partActionsEngagees: null,
    });
  });

  test('une commune voit le PCAET de son EPCI', async () => {
    const epci = await addCollectivite();
    const { communeCode } = await addCommune(epci.id);
    const demarche = await addDemarche(epci.id, {
      status: DemarchePcaetStatusEnum.PUBLIE,
      adoptedAt: '2024-01-01',
    });

    const resume = await getResume(communeCode);

    expect(resume).toMatchObject({
      statut: PcaetStatutPublicEnum.ADOPTE,
      obligation: null,
      pcaet: {
        id: demarche.id,
        couverture: ResumePcaetCouvertureEnum.COUVRANTE,
        porteur: { code: epci.siren, nom: epci.nom },
        territoireCouvert: { nbCommunes: 1 },
      },
    });
  });

  test.each(DEMARCHE_PCAET_EN_COURS_STATUSES)(
    'une collectivité obligée dont le seul dépôt n’est pas adopté (%s) a un PCAET en cours',
    async (status) => {
      const epci = await addCollectivite({ population: 50_000 });
      await addDemarche(epci.id, { status });

      expect(await getResume(epci.siren ?? '')).toMatchObject({
        statut: PcaetStatutPublicEnum.DEMARCHE_EN_COURS,
        etapeDemarche: status,
        dateAdoption: null,
        obligation: CollectivitePcaetObligationEnum.OBLIGATOIRE,
        pcaet: null,
        precedent: null,
      });
    }
  );

  test('une collectivité non obligée sans PCAET', async () => {
    const epci = await addCollectivite({ population: 8_000 });

    expect(await getResume(epci.siren ?? '')).toEqual({
      statut: PcaetStatutPublicEnum.AUCUN_PCAET_ADOPTE,
      etapeDemarche: null,
      dateTransmission: null,
      dateAdoption: null,
      obligation: CollectivitePcaetObligationEnum.NON_OBLIGE,
      pcaet: null,
      precedent: null,
    });
  });

  test('un PCAET archivé seul ne rend pas la collectivité « adoptée »', async () => {
    const epci = await addCollectivite();
    await addDemarche(epci.id, {
      status: DemarchePcaetStatusEnum.ARCHIVE,
      adoptedAt: '2015-01-01',
    });

    expect((await getResume(epci.siren ?? ''))?.pcaet).toBeNull();
  });

  test('rien ne sort pour une collectivité en accès restreint', async () => {
    const epci = await addCollectivite({ accesRestreint: true });
    await addDemarche(epci.id, {
      status: DemarchePcaetStatusEnum.PUBLIE,
      adoptedAt: '2024-01-01',
    });

    expect(await getResume(epci.siren ?? '')).toBeNull();
  });

  test('rien ne sort pour une collectivité de test', async () => {
    const epci = await addCollectivite({ type: collectiviteTypeEnum.TEST });

    expect(await getResume(epci.siren ?? '')).toBeNull();
  });

  test('le PCAET d’un Supra en accès restreint ne sort pas par l’EPCI qu’il couvre', async () => {
    const epci = await addCollectivite();
    const supra = await addCollectivite({
      natureInsee: 'PETR',
      accesRestreint: true,
    });
    const demarcheSupra = await addDemarche(supra.id, {
      status: DemarchePcaetStatusEnum.PUBLIE,
      adoptedAt: '2024-01-01',
    });
    await couvrir(demarcheSupra.id, epci.id);

    expect((await getResume(epci.siren ?? ''))?.pcaet).toBeNull();
  });

  test('limite le nombre d’appels par IP', async () => {
    const ip = '198.51.102.250';

    for (let i = 0; i < RESUME_PCAET_COLLECTIVITE_RATE_LIMIT.limit; i++) {
      await anonymousCaller(ip).getResumePcaetCollectivite({
        collectiviteCode: '000000000',
      });
    }

    await expect(
      anonymousCaller(ip).getResumePcaetCollectivite({
        collectiviteCode: '000000000',
      })
    ).rejects.toThrow(/Trop de requêtes/);
    await expect(
      anonymousCaller('198.51.102.251').getResumePcaetCollectivite({
        collectiviteCode: '000000000',
      })
    ).resolves.toBeNull();
  });
});
