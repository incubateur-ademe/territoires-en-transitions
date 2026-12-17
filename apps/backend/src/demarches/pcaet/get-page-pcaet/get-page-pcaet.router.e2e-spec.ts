import { INestApplication } from '@nestjs/common';
import { addTestCollectivite } from '@tet/backend/collectivites/collectivites/collectivites.test-fixture';
import { collectiviteRelationsTable } from '@tet/backend/collectivites/shared/models/collectivite-relations.table';
import { createPersonneTag } from '@tet/backend/collectivites/tags/personnes/personne-tag.fixture';
import { demarchePcaetCollectiviteCouverteTable } from '@tet/backend/demarches/shared/models/demarche-pcaet-collectivite-couverte.table';
import { demarchePiloteTable } from '@tet/backend/demarches/shared/models/demarche-pilote.table';
import { demarcheTable } from '@tet/backend/demarches/shared/models/demarche.table';
import { getTestApp, getTestDatabase, getTestRouter } from '@tet/backend/test';
import { DatabaseService } from '@tet/backend/utils/database/database.service';
import { TrpcRouter } from '@tet/backend/utils/trpc/trpc.router';
import {
  collectiviteTypeEnum,
  type Collectivite,
} from '@tet/domain/collectivites';
import {
  DEMARCHE_PCAET_EN_COURS_STATUSES,
  DemarchePcaetStatusEnum,
  DemarcheTypeEnum,
  PagePcaetStatutEnum,
  type DemarchePcaetStatus,
} from '@tet/domain/demarches';
import { PAGE_PCAET_RATE_LIMIT } from './get-page-pcaet.router';

const sortedKeys = (objet: object) => Object.keys(objet).sort();

describe('page publique d’un PCAET', () => {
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

  let ipSuivante = 1;
  const anonymousCaller = (clientIp = `198.51.101.${ipSuivante++}`) =>
    router.createCaller({ user: null, clientIp }).demarches.pcaet;

  const addCollectivite = async (
    args: Partial<Collectivite> = {}
  ): Promise<Collectivite> => {
    const siren = `8${Math.random().toString().substring(2, 10)}`;
    const { collectivite, cleanup } = await addTestCollectivite(db, {
      nom: `Page PCAET ${siren}`,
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
    }: { status: DemarchePcaetStatus; adoptedAt?: string | null }
  ) => {
    const [demarche] = await db.db
      .insert(demarcheTable)
      .values({
        collectiviteId,
        type: DemarcheTypeEnum.PCAET,
        titre: 'Plan Climat 2025-2031',
        description: 'Description interne',
        status,
        adoptedAt,
        launchedAt: '2023-02-01T10:00:00Z',
        transmittedAt: '2024-06-01T10:00:00Z',
        publishedAt: adoptedAt ? `${adoptedAt}T12:00:00Z` : null,
        avisDeadlineAt: '2024-09-01T10:00:00Z',
      })
      .returning();
    return demarche;
  };

  const couvrir = async (demarcheId: number, collectiviteId: number) => {
    await db.db
      .insert(demarchePcaetCollectiviteCouverteTable)
      .values({ demarcheId, collectiviteId });
  };

  describe('getPagePcaetEnTete', () => {
    test('un visiteur sans compte lit l’en-tête d’un PCAET adopté, champ par champ', async () => {
      const collectivite = await addCollectivite();
      const demarche = await addDemarche(collectivite.id, {
        status: DemarchePcaetStatusEnum.PUBLIE,
        adoptedAt: '2025-03-24',
      });
      const tag = await createPersonneTag({
        database: db,
        tagData: { collectiviteId: collectivite.id, nom: 'Élise Martin' },
      });
      cleanups.push(tag.cleanup);
      await db.db
        .insert(demarchePiloteTable)
        .values({ demarcheId: demarche.id, tagId: tag.id });

      const enTete = await anonymousCaller().getPagePcaetEnTete({
        pcaetId: demarche.id,
      });

      expect(sortedKeys(enTete)).toEqual(
        [
          'adopteLe',
          'deposeLe',
          'id',
          'lanceLe',
          'modifieLe',
          'historique',
          'pilotes',
          'porteur',
          'remplacePar',
          'statut',
          'territoireCouvert',
          'titre',
        ].sort()
      );
      expect(enTete).toMatchObject({
        id: demarche.id,
        titre: 'Plan Climat 2025-2031',
        statut: PagePcaetStatutEnum.ADOPTE,
        adopteLe: '2025-03-24',
        pilotes: [{ nom: 'Élise Martin' }],
        porteur: { code: collectivite.siren, nom: collectivite.nom },
      });
      expect(enTete.lanceLe).not.toBeNull();
      expect(enTete.deposeLe).not.toBeNull();
      expect(sortedKeys(enTete.porteur)).toEqual(['code', 'nom']);
      expect(enTete.pilotes.map(sortedKeys)).toEqual([['nom']]);
      expect(enTete.territoireCouvert).toEqual({
        nbCommunes: 0,
        nbEpciCouvertes: 0,
      });
    });

    test('un PCAET archivé reste lisible, avec le statut archivé', async () => {
      const collectivite = await addCollectivite();
      const demarche = await addDemarche(collectivite.id, {
        status: DemarchePcaetStatusEnum.ARCHIVE,
        adoptedAt: '2019-01-10',
      });

      const enTete = await anonymousCaller().getPagePcaetEnTete({
        pcaetId: demarche.id,
      });

      expect(enTete.statut).toBe(PagePcaetStatutEnum.ARCHIVE);
    });

    test('le PCAET en vigueur liste ses précédents, champ par champ, du plus récent au plus ancien', async () => {
      const collectivite = await addCollectivite();
      const plusAncien = await addDemarche(collectivite.id, {
        status: DemarchePcaetStatusEnum.ARCHIVE,
        adoptedAt: '2012-05-01',
      });
      const precedent = await addDemarche(collectivite.id, {
        status: DemarchePcaetStatusEnum.ARCHIVE,
        adoptedAt: '2019-06-01',
      });
      const enVigueur = await addDemarche(collectivite.id, {
        status: DemarchePcaetStatusEnum.PUBLIE,
        adoptedAt: '2025-03-24',
      });
      await addDemarche(collectivite.id, {
        status: DemarchePcaetStatusEnum.EN_ELABORATION,
      });

      const enTete = await anonymousCaller().getPagePcaetEnTete({
        pcaetId: enVigueur.id,
      });

      expect(enTete.statut).toBe(PagePcaetStatutEnum.ADOPTE);
      expect(enTete.remplacePar).toBeNull();
      expect(enTete.historique).toEqual([
        {
          id: precedent.id,
          titre: 'Plan Climat 2025-2031',
          adopteLe: '2019-06-01',
          porteur: { code: collectivite.siren, nom: collectivite.nom },
        },
        {
          id: plusAncien.id,
          titre: 'Plan Climat 2025-2031',
          adopteLe: '2012-05-01',
          porteur: { code: collectivite.siren, nom: collectivite.nom },
        },
      ]);
      for (const lien of enTete.historique) {
        expect(sortedKeys(lien)).toEqual([
          'adopteLe',
          'id',
          'porteur',
          'titre',
        ]);
        expect(sortedKeys(lien.porteur)).toEqual(['code', 'nom']);
      }
      expect(JSON.stringify(enTete.historique)).not.toMatch(
        /Description interne|avisDeadline|collectiviteId/
      );
    });

    test('un PCAET de l’historique est archivé et mène au PCAET en vigueur', async () => {
      const collectivite = await addCollectivite();
      const archive = await addDemarche(collectivite.id, {
        status: DemarchePcaetStatusEnum.ARCHIVE,
        adoptedAt: '2019-06-01',
      });
      const enVigueur = await addDemarche(collectivite.id, {
        status: DemarchePcaetStatusEnum.PUBLIE,
        adoptedAt: '2025-03-24',
      });

      const enTete = await anonymousCaller().getPagePcaetEnTete({
        pcaetId: archive.id,
      });

      expect(enTete.statut).toBe(PagePcaetStatutEnum.ARCHIVE);
      expect(enTete.remplacePar).toEqual({
        id: enVigueur.id,
        titre: 'Plan Climat 2025-2031',
        adopteLe: '2025-03-24',
        porteur: { code: collectivite.siren, nom: collectivite.nom },
      });
      expect(sortedKeys(enTete.remplacePar ?? {})).toEqual([
        'adopteLe',
        'id',
        'porteur',
        'titre',
      ]);
    });

    test('le PCAET propre encore publié d’une EPCI couverte par un Supra plus récent est archivé', async () => {
      const epci = await addCollectivite();
      const supra = await addCollectivite({ natureInsee: 'PETR' });
      const propre = await addDemarche(epci.id, {
        status: DemarchePcaetStatusEnum.PUBLIE,
        adoptedAt: '2018-01-01',
      });
      const demarcheSupra = await addDemarche(supra.id, {
        status: DemarchePcaetStatusEnum.PUBLIE,
        adoptedAt: '2024-01-01',
      });
      await couvrir(demarcheSupra.id, epci.id);

      const enTete = await anonymousCaller().getPagePcaetEnTete({
        pcaetId: propre.id,
      });

      expect(enTete.statut).toBe(PagePcaetStatutEnum.ARCHIVE);
      expect(enTete.remplacePar).toMatchObject({
        id: demarcheSupra.id,
        porteur: { code: supra.siren, nom: supra.nom },
      });
    });

    test('un Supra en accès restreint ne fait pas passer le PCAET propre en historique', async () => {
      const epci = await addCollectivite();
      const supra = await addCollectivite({
        natureInsee: 'PETR',
        accesRestreint: true,
      });
      const propre = await addDemarche(epci.id, {
        status: DemarchePcaetStatusEnum.PUBLIE,
        adoptedAt: '2018-01-01',
      });
      const demarcheSupra = await addDemarche(supra.id, {
        status: DemarchePcaetStatusEnum.PUBLIE,
        adoptedAt: '2024-01-01',
      });
      await couvrir(demarcheSupra.id, epci.id);

      const enTete = await anonymousCaller().getPagePcaetEnTete({
        pcaetId: propre.id,
      });

      expect(enTete.statut).toBe(PagePcaetStatutEnum.ADOPTE);
      expect(enTete.remplacePar).toBeNull();
    });

    test.each(DEMARCHE_PCAET_EN_COURS_STATUSES)(
      'un dépôt non adopté (%s) est introuvable',
      async (status) => {
        const collectivite = await addCollectivite();
        const demarche = await addDemarche(collectivite.id, { status });

        await expect(
          anonymousCaller().getPagePcaetEnTete({ pcaetId: demarche.id })
        ).rejects.toThrow(/n'a pas été trouvé/);
        await expect(
          anonymousCaller().getPagePcaetDiagnostic({ pcaetId: demarche.id })
        ).rejects.toThrow(/n'a pas été trouvé/);
      }
    );

    test('le PCAET d’une collectivité en accès restreint est introuvable', async () => {
      const collectivite = await addCollectivite({ accesRestreint: true });
      const demarche = await addDemarche(collectivite.id, {
        status: DemarchePcaetStatusEnum.PUBLIE,
        adoptedAt: '2025-01-01',
      });

      await expect(
        anonymousCaller().getPagePcaetEnTete({ pcaetId: demarche.id })
      ).rejects.toThrow(/n'a pas été trouvé/);
      await expect(
        anonymousCaller().getPagePcaetDiagnostic({ pcaetId: demarche.id })
      ).rejects.toThrow(/n'a pas été trouvé/);
    });

    test('le PCAET d’une collectivité de test est introuvable', async () => {
      const collectivite = await addCollectivite({
        type: collectiviteTypeEnum.TEST,
      });
      const demarche = await addDemarche(collectivite.id, {
        status: DemarchePcaetStatusEnum.PUBLIE,
        adoptedAt: '2025-01-01',
      });

      await expect(
        anonymousCaller().getPagePcaetEnTete({ pcaetId: demarche.id })
      ).rejects.toThrow(/n'a pas été trouvé/);
    });
  });

  describe('getPagePcaetDiagnostic', () => {
    test('aucun champ ne sort hors de la liste autorisée', async () => {
      const collectivite = await addCollectivite();
      const demarche = await addDemarche(collectivite.id, {
        status: DemarchePcaetStatusEnum.PUBLIE,
        adoptedAt: '2025-01-01',
      });

      const diagnostic = await anonymousCaller().getPagePcaetDiagnostic({
        pcaetId: demarche.id,
      });

      expect(sortedKeys(diagnostic)).toEqual([
        'indicateurs',
        'valeurs',
        'vulnerabilite',
      ]);
      expect(sortedKeys(diagnostic.vulnerabilite)).toEqual([
        'lignes',
        'thematiques',
      ]);
      for (const indicateur of diagnostic.indicateurs) {
        expect(sortedKeys(indicateur)).toEqual(
          [
            'id',
            'identifiantReferentiel',
            'isApplicable',
            'periodicite',
            'precision',
            'titre',
            'unite',
          ].sort()
        );
      }
      for (const valeur of diagnostic.valeurs) {
        expect(sortedKeys(valeur)).toEqual(
          [
            'dateValeur',
            'id',
            'indicateurId',
            'objectif',
            'periodicite',
            'resultat',
          ].sort()
        );
      }
      for (const thematique of diagnostic.vulnerabilite.thematiques) {
        expect(sortedKeys(thematique)).toEqual([
          'code',
          'id',
          'label',
          'parentId',
        ]);
      }
      for (const ligne of diagnostic.vulnerabilite.lignes) {
        expect(sortedKeys(ligne)).toEqual(
          [
            'niveau2050',
            'niveau2100',
            'niveauMaintenant',
            'objectifs2050',
            'objectifs2100',
            'thematiqueId',
          ].sort()
        );
      }
      expect(JSON.stringify(diagnostic)).not.toMatch(
        /createdBy|modifiedBy|Commentaire|collectiviteId/
      );
    });
  });

  describe('getPcaetApplicable', () => {
    test('une EPCI mène à son PCAET en vigueur', async () => {
      const epci = await addCollectivite();
      await addDemarche(epci.id, {
        status: DemarchePcaetStatusEnum.ARCHIVE,
        adoptedAt: '2018-01-01',
      });
      const enVigueur = await addDemarche(epci.id, {
        status: DemarchePcaetStatusEnum.PUBLIE,
        adoptedAt: '2024-01-01',
      });
      await addDemarche(epci.id, {
        status: DemarchePcaetStatusEnum.EN_ELABORATION,
      });

      expect(
        await anonymousCaller().getPcaetApplicable({
          collectiviteCode: epci.siren ?? '',
        })
      ).toEqual({
        id: enVigueur.id,
        porteur: { code: epci.siren, nom: epci.nom },
      });
    });

    test('une EPCI couverte mène au PCAET plus récent de son Supra', async () => {
      const epci = await addCollectivite();
      const supra = await addCollectivite({ natureInsee: 'PETR' });
      await addDemarche(epci.id, {
        status: DemarchePcaetStatusEnum.PUBLIE,
        adoptedAt: '2018-01-01',
      });
      const demarcheSupra = await addDemarche(supra.id, {
        status: DemarchePcaetStatusEnum.PUBLIE,
        adoptedAt: '2024-01-01',
      });
      await couvrir(demarcheSupra.id, epci.id);

      expect(
        await anonymousCaller().getPcaetApplicable({
          collectiviteCode: epci.siren ?? '',
        })
      ).toEqual({
        id: demarcheSupra.id,
        porteur: { code: supra.siren, nom: supra.nom },
      });
    });

    test('une commune mène au PCAET de son EPCI', async () => {
      const epci = await addCollectivite();
      const communeCode = `9${Math.random().toString().substring(2, 6)}`;
      const commune = await addCollectivite({
        type: collectiviteTypeEnum.COMMUNE,
        natureInsee: null,
        siren: null,
        communeCode,
      });
      await db.db
        .insert(collectiviteRelationsTable)
        .values({ id: commune.id, parentId: epci.id });
      const demarche = await addDemarche(epci.id, {
        status: DemarchePcaetStatusEnum.PUBLIE,
        adoptedAt: '2024-01-01',
      });

      expect(
        await anonymousCaller().getPcaetApplicable({
          collectiviteCode: communeCode,
        })
      ).toEqual({
        id: demarche.id,
        porteur: { code: epci.siren, nom: epci.nom },
      });
    });

    test('une collectivité sans PCAET adopté ne mène à rien', async () => {
      const epci = await addCollectivite();
      await addDemarche(epci.id, {
        status: DemarchePcaetStatusEnum.TRANSMIS_POUR_AVIS,
      });

      expect(
        await anonymousCaller().getPcaetApplicable({
          collectiviteCode: epci.siren ?? '',
        })
      ).toBeNull();
    });

    test('une collectivité en accès restreint ne mène à rien', async () => {
      const epci = await addCollectivite({ accesRestreint: true });
      await addDemarche(epci.id, {
        status: DemarchePcaetStatusEnum.PUBLIE,
        adoptedAt: '2024-01-01',
      });

      expect(
        await anonymousCaller().getPcaetApplicable({
          collectiviteCode: epci.siren ?? '',
        })
      ).toBeNull();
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

      expect(
        await anonymousCaller().getPcaetApplicable({
          collectiviteCode: epci.siren ?? '',
        })
      ).toBeNull();
    });
  });

  test('limite le nombre d’appels par IP', async () => {
    const ip = '198.51.101.250';

    for (let i = 0; i < PAGE_PCAET_RATE_LIMIT.limit; i++) {
      await anonymousCaller(ip).getPcaetApplicable({
        collectiviteCode: '000000000',
      });
    }

    await expect(
      anonymousCaller(ip).getPagePcaetEnTete({ pcaetId: 1 })
    ).rejects.toThrow(/Trop de requêtes/);
    await expect(
      anonymousCaller('198.51.101.251').getPcaetApplicable({
        collectiviteCode: '000000000',
      })
    ).resolves.toBeNull();
  });
});
