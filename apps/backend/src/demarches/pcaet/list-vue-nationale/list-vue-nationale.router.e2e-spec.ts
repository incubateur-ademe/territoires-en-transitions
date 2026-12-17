import { INestApplication } from '@nestjs/common';
import { addTestCollectivite } from '@tet/backend/collectivites/collectivites/collectivites.test-fixture';
import { demarchePcaetCollectiviteCouverteTable } from '@tet/backend/demarches/shared/models/demarche-pcaet-collectivite-couverte.table';
import { demarcheTable } from '@tet/backend/demarches/shared/models/demarche.table';
import { labellisationTable } from '@tet/backend/referentiels/labellisations/labellisation.table';
import { getTestApp, getTestDatabase, getTestRouter } from '@tet/backend/test';
import { DatabaseService } from '@tet/backend/utils/database/database.service';
import { TrpcRouter } from '@tet/backend/utils/trpc/trpc.router';
import { eq } from 'drizzle-orm';
import type { Collectivite } from '@tet/domain/collectivites';
import {
  DemarchePcaetObligationEnum,
  DemarchePcaetStatusEnum,
  DemarcheTypeEnum,
  PcaetStatutPublicEnum,
  type DemarchePcaetObligation,
  type DemarchePcaetStatus,
} from '@tet/domain/demarches';
import type { Etoile, ReferentielId } from '@tet/domain/referentiels';
import { VUE_NATIONALE_RATE_LIMIT } from './list-vue-nationale.router';

const CHAMPS_AUTORISES = [
  'code',
  'dateAdoption',
  'dateTransmission',
  'departement',
  'epciCouvertes',
  'etapeDemarche',
  'labels',
  'nature',
  'nom',
  'obligation',
  'pcaetId',
  'population',
  'porteur',
  'precedent',
  'region',
  'statut',
].sort();

describe('demarches.pcaet.listVueNationale', () => {
  let app: INestApplication;
  let router: TrpcRouter;
  let db: DatabaseService;
  const cleanups: (() => Promise<void>)[] = [];

  beforeAll(async () => {
    app = await getTestApp();
    router = await getTestRouter(app);
    db = await getTestDatabase(app);

    return async () => {
      for (const cleanup of cleanups.reverse()) {
        await cleanup();
      }
      await app.close();
    };
  });

  const anonymousCaller = (clientIp = '198.51.100.40') =>
    router.createCaller({ user: null, clientIp }).demarches.pcaet;

  let ipSuivante = 41;
  const listVueNationale = () =>
    anonymousCaller(`198.51.100.${ipSuivante++}`).listVueNationale();

  const addCollectivite = async (
    args: Partial<Collectivite> = {}
  ): Promise<Collectivite> => {
    const siren = `8${Math.random().toString().substring(2, 10)}`;
    const { collectivite, cleanup } = await addTestCollectivite(db, {
      nom: `Vue nationale ${siren}`,
      siren,
      natureInsee: 'CC',
      population: 50_000,
      ...args,
    });
    cleanups.push(cleanup);
    return collectivite;
  };

  const addDemarche = async (
    collectiviteId: number,
    {
      status,
      adoptedAt = null,
      obligation = DemarchePcaetObligationEnum.OBLIGATOIRE,
    }: {
      status: DemarchePcaetStatus;
      adoptedAt?: string | null;
      obligation?: DemarchePcaetObligation;
    }
  ) => {
    const [demarche] = await db.db
      .insert(demarcheTable)
      .values({
        collectiviteId,
        type: DemarcheTypeEnum.PCAET,
        titre: 'PCAET réglementaire',
        status,
        obligation,
        adoptedAt,
        publishedAt: adoptedAt ? `${adoptedAt}T12:00:00Z` : null,
      })
      .returning();
    return demarche;
  };

  const addCouverture = async (demarcheId: number, collectiviteId: number) => {
    await db.db
      .insert(demarchePcaetCollectiviteCouverteTable)
      .values({ demarcheId, collectiviteId });
  };

  const addSupraCouvrant = async (
    epcis: Collectivite[],
    { adoptedAt = '2024-05-10' }: { adoptedAt?: string } = {}
  ) => {
    const supra = await addCollectivite({
      natureInsee: 'PETR',
      population: null,
    });
    const demarche = await addDemarche(supra.id, {
      status: DemarchePcaetStatusEnum.PUBLIE,
      adoptedAt,
    });
    for (const epci of epcis) {
      await addCouverture(demarche.id, epci.id);
    }
    return { supra, demarche };
  };

  const addLabellisation = async (
    collectiviteId: number,
    {
      referentiel,
      etoiles,
      obtenueLe,
    }: { referentiel: ReferentielId; etoiles: Etoile | 0; obtenueLe: string }
  ) => {
    await db.db.insert(labellisationTable).values({
      collectiviteId,
      referentiel,
      etoiles: etoiles as Etoile,
      obtenueLe: `${obtenueLe}T00:00:00Z`,
    });
    cleanups.push(async () => {
      await db.db
        .delete(labellisationTable)
        .where(eq(labellisationTable.collectiviteId, collectiviteId));
    });
  };

  const findLigne = async (collectivite: Collectivite) =>
    (await listVueNationale()).find(
      (ligne) => ligne.code === collectivite.siren
    );

  test('un visiteur sans compte lit le PCAET adopté d’une EPCI, champ par champ', async () => {
    const collectivite = await addCollectivite();
    const demarche = await addDemarche(collectivite.id, {
      status: DemarchePcaetStatusEnum.PUBLIE,
      adoptedAt: '2025-12-03',
    });

    expect(await findLigne(collectivite)).toEqual({
      code: collectivite.siren,
      nom: collectivite.nom,
      nature: 'CC',
      region: null,
      departement: null,
      population: 50_000,
      statut: PcaetStatutPublicEnum.ADOPTE,
      etapeDemarche: null,
      obligation: 'obligatoire',
      dateAdoption: '2025-12-03',
      dateTransmission: null,
      porteur: null,
      epciCouvertes: null,
      pcaetId: demarche.id,
      precedent: null,
      labels: [],
    });
  });

  test('aucune ligne ne sort de champ hors de la liste autorisée', async () => {
    const lignes = await listVueNationale();

    expect(lignes.length).toBeGreaterThan(0);
    for (const ligne of lignes) {
      expect(Object.keys(ligne).sort()).toEqual(CHAMPS_AUTORISES);
      if (ligne.porteur) {
        expect(Object.keys(ligne.porteur).sort()).toEqual([
          'code',
          'nature',
          'nom',
        ]);
      }
      for (const epci of ligne.epciCouvertes ?? []) {
        expect(Object.keys(epci).sort()).toEqual(['code', 'nom']);
      }
    }
  });

  test.each([
    DemarchePcaetStatusEnum.EN_ELABORATION,
    DemarchePcaetStatusEnum.TRANSMIS_POUR_AVIS,
    DemarchePcaetStatusEnum.INSTRUIT,
    DemarchePcaetStatusEnum.INSTRUIT_HORS_PLATEFORME,
  ])(
    'un dépôt %s sort en Démarche en cours, avec son étape',
    async (status) => {
      const collectivite = await addCollectivite();
      await addDemarche(collectivite.id, { status });

      expect(await findLigne(collectivite)).toMatchObject({
        statut: PcaetStatutPublicEnum.DEMARCHE_EN_COURS,
        etapeDemarche: status,
        dateAdoption: null,
        pcaetId: null,
        porteur: null,
      });
    }
  );

  test('un PCAET archivé sans successeur sort en Archivé, avec sa date d’adoption', async () => {
    const collectivite = await addCollectivite();
    await addDemarche(collectivite.id, {
      status: DemarchePcaetStatusEnum.ARCHIVE,
      adoptedAt: '2018-01-15',
    });
    await addDemarche(collectivite.id, {
      status: DemarchePcaetStatusEnum.ARCHIVE,
      adoptedAt: '2012-03-01',
    });

    expect(await findLigne(collectivite)).toMatchObject({
      statut: PcaetStatutPublicEnum.ARCHIVE,
      etapeDemarche: null,
      dateAdoption: '2018-01-15',
      pcaetId: null,
      porteur: null,
    });
  });

  test('un renouvellement en cours passe en Démarche en cours, avec le PCAET précédent', async () => {
    const collectivite = await addCollectivite();
    const adopte = await addDemarche(collectivite.id, {
      status: DemarchePcaetStatusEnum.PUBLIE,
      adoptedAt: '2019-06-01',
    });
    await addDemarche(collectivite.id, {
      status: DemarchePcaetStatusEnum.TRANSMIS_POUR_AVIS,
      obligation: DemarchePcaetObligationEnum.VOLONTAIRE,
    });

    expect(await findLigne(collectivite)).toMatchObject({
      statut: PcaetStatutPublicEnum.DEMARCHE_EN_COURS,
      etapeDemarche: DemarchePcaetStatusEnum.TRANSMIS_POUR_AVIS,
      dateAdoption: null,
      pcaetId: null,
      obligation: 'obligatoire',
      precedent: { dateAdoption: '2019-06-01', pcaetId: adopte.id },
    });
  });

  test('l’obligation vient de la démarche adoptée, sinon du calcul existant', async () => {
    const volontaire = await addCollectivite({ population: 8_000 });
    await addDemarche(volontaire.id, {
      status: DemarchePcaetStatusEnum.PUBLIE,
      adoptedAt: '2023-03-01',
      obligation: DemarchePcaetObligationEnum.VOLONTAIRE,
    });
    const nonObligee = await addCollectivite({ population: 8_000 });
    const populationInconnue = await addCollectivite({ population: null });

    expect((await findLigne(volontaire))?.obligation).toBe('volontaire');
    expect((await findLigne(nonObligee))?.obligation).toBe('non_oblige');
    expect((await findLigne(populationInconnue))?.obligation).toBeNull();
  });

  test('une collectivité en accès restreint ne sort pas', async () => {
    const collectivite = await addCollectivite({ accesRestreint: true });
    await addDemarche(collectivite.id, {
      status: DemarchePcaetStatusEnum.PUBLIE,
      adoptedAt: '2025-01-01',
    });

    expect(await findLigne(collectivite)).toBeUndefined();
  });

  test('le PCAET d’un Supra en accès restreint ne sort pas par l’EPCI qu’il couvre', async () => {
    const epci = await addCollectivite();
    const supra = await addCollectivite({
      natureInsee: 'PETR',
      accesRestreint: true,
    });
    const demarcheSupra = await addDemarche(supra.id, {
      status: DemarchePcaetStatusEnum.PUBLIE,
      adoptedAt: '2025-01-01',
    });
    await addCouverture(demarcheSupra.id, epci.id);

    expect(await findLigne(epci)).toMatchObject({
      statut: PcaetStatutPublicEnum.AUCUN_PCAET_ADOPTE,
      porteur: null,
      pcaetId: null,
    });
  });

  test('un Supra qui porte un PCAET a sa ligne, avec les EPCI qu’il couvre', async () => {
    const epcis = [
      await addCollectivite({ nom: 'Vue nationale C' }),
      await addCollectivite({ nom: 'Vue nationale A' }),
      await addCollectivite({ nom: 'Vue nationale B' }),
    ];
    const { supra, demarche } = await addSupraCouvrant(epcis);

    expect(await findLigne(supra)).toEqual({
      code: supra.siren,
      nom: supra.nom,
      nature: 'PETR',
      region: null,
      departement: null,
      population: null,
      statut: PcaetStatutPublicEnum.ADOPTE,
      etapeDemarche: null,
      obligation: null,
      dateAdoption: '2024-05-10',
      dateTransmission: null,
      porteur: null,
      epciCouvertes: [epcis[1], epcis[2], epcis[0]].map(({ siren, nom }) => ({
        code: siren,
        nom,
      })),
      pcaetId: demarche.id,
      precedent: null,
      labels: [],
    });
  });

  test('une EPCI couverte sans PCAET propre affiche le PCAET du Supra', async () => {
    const epci = await addCollectivite();
    const { supra, demarche } = await addSupraCouvrant([epci]);

    expect(await findLigne(epci)).toMatchObject({
      statut: PcaetStatutPublicEnum.ADOPTE,
      dateAdoption: '2024-05-10',
      porteur: { code: supra.siren, nom: supra.nom, nature: 'PETR' },
      epciCouvertes: null,
      pcaetId: demarche.id,
      obligation: 'obligatoire',
    });
  });

  test('une EPCI couverte qui a son propre PCAET plus ancien affiche celui du Supra', async () => {
    const epci = await addCollectivite();
    await addDemarche(epci.id, {
      status: DemarchePcaetStatusEnum.PUBLIE,
      adoptedAt: '2018-02-01',
    });
    const { supra, demarche } = await addSupraCouvrant([epci]);

    expect(await findLigne(epci)).toMatchObject({
      dateAdoption: '2024-05-10',
      porteur: { code: supra.siren },
      pcaetId: demarche.id,
    });
  });

  test('une EPCI couverte qui a son propre PCAET plus récent garde le sien', async () => {
    const epci = await addCollectivite();
    const propre = await addDemarche(epci.id, {
      status: DemarchePcaetStatusEnum.PUBLIE,
      adoptedAt: '2025-09-01',
    });
    const { supra } = await addSupraCouvrant([epci]);

    expect(await findLigne(epci)).toMatchObject({
      dateAdoption: '2025-09-01',
      porteur: null,
      pcaetId: propre.id,
    });
    expect((await findLigne(supra))?.epciCouvertes).toEqual([
      { code: epci.siren, nom: epci.nom },
    ]);
  });

  test('un Supra sans PCAET adopté n’a pas de ligne', async () => {
    const supra = await addCollectivite({ natureInsee: 'PETR' });
    await addDemarche(supra.id, {
      status: DemarchePcaetStatusEnum.EN_ELABORATION,
    });

    expect(await findLigne(supra)).toBeUndefined();
  });

  test('un Supra sans EPCI couverte déclarée a une liste vide', async () => {
    const { supra } = await addSupraCouvrant([]);

    expect((await findLigne(supra))?.epciCouvertes).toEqual([]);
  });

  test('une EPCI couverte en accès restreint ne sort pas par le Supra', async () => {
    const publique = await addCollectivite();
    const restreinte = await addCollectivite({ accesRestreint: true });
    const { supra } = await addSupraCouvrant([publique, restreinte]);

    expect((await findLigne(supra))?.epciCouvertes).toEqual([
      { code: publique.siren, nom: publique.nom },
    ]);
  });

  test('renvoie le dernier label obtenu par référentiel, CAE puis ECI', async () => {
    const collectivite = await addCollectivite();
    await addLabellisation(collectivite.id, {
      referentiel: 'eci',
      etoiles: 2,
      obtenueLe: '2023-03-01',
    });
    await addLabellisation(collectivite.id, {
      referentiel: 'cae',
      etoiles: 3,
      obtenueLe: '2019-06-01',
    });
    await addLabellisation(collectivite.id, {
      referentiel: 'cae',
      etoiles: 4,
      obtenueLe: '2023-06-01',
    });

    expect((await findLigne(collectivite))?.labels).toEqual([
      { referentiel: 'cae', etoiles: 4 },
      { referentiel: 'eci', etoiles: 2 },
    ]);
  });

  test('une dernière labellisation à 0 étoile ne donne pas de label', async () => {
    const collectivite = await addCollectivite();
    await addLabellisation(collectivite.id, {
      referentiel: 'cae',
      etoiles: 2,
      obtenueLe: '2018-06-01',
    });
    await addLabellisation(collectivite.id, {
      referentiel: 'cae',
      etoiles: 0,
      obtenueLe: '2022-06-01',
    });

    expect((await findLigne(collectivite))?.labels).toEqual([]);
  });

  test('les labels d’un Supra sortent sur sa ligne', async () => {
    const { supra } = await addSupraCouvrant([]);
    await addLabellisation(supra.id, {
      referentiel: 'eci',
      etoiles: 1,
      obtenueLe: '2024-02-01',
    });

    expect((await findLigne(supra))?.labels).toEqual([
      { referentiel: 'eci', etoiles: 1 },
    ]);
  });

  test('limite le nombre d’appels par IP', async () => {
    const ip = '198.51.100.250';

    for (let i = 0; i < VUE_NATIONALE_RATE_LIMIT.limit; i++) {
      await anonymousCaller(ip).listVueNationale();
    }

    await expect(anonymousCaller(ip).listVueNationale()).rejects.toThrow(
      /Trop de requêtes/
    );
    await expect(
      anonymousCaller('198.51.100.251').listVueNationale()
    ).resolves.toBeDefined();
  });
});
