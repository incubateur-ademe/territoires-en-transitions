import { INestApplication } from '@nestjs/common';
import { addTestCollectivite } from '@tet/backend/collectivites/collectivites/collectivites.test-fixture';
import { seedTestDocument } from '@tet/backend/collectivites/documents/documents.test-fixture';
import { collectiviteBucketTable } from '@tet/backend/collectivites/shared/models/collectivite-bucket.table';
import { demarcheDocumentAdditionalTable } from '@tet/backend/demarches/shared/models/demarche-document-additional.table';
import { demarcheDocumentTable } from '@tet/backend/demarches/shared/models/demarche-document.table';
import { demarcheTable } from '@tet/backend/demarches/shared/models/demarche.table';
import { getTestApp, getTestDatabase, getTestRouter } from '@tet/backend/test';
import { DatabaseService } from '@tet/backend/utils/database/database.service';
import { DocumentStorageService } from '@tet/backend/utils/supabase/document-storage.service';
import { TrpcRouter } from '@tet/backend/utils/trpc/trpc.router';
import {
  collectiviteTypeEnum,
  type Collectivite,
  type DocumentHash,
} from '@tet/domain/collectivites';
import {
  DEMARCHE_PCAET_EN_COURS_STATUSES,
  DemarchePcaetStatusEnum,
  DemarcheTypeEnum,
  PcaetAvisAuTitreDeEnum,
  type DemarchePcaetStatus,
} from '@tet/domain/demarches';
import { eq } from 'drizzle-orm';
import {
  PCAET_DOCUMENT_GLOBAL_ID,
  pickFreeRegionCode,
} from '../demarches-pcaet.test-fixture';
import { PAGE_PCAET_RATE_LIMIT } from '../get-page-pcaet/get-page-pcaet.router';
import { pcaetAvisTable } from '../shared/models/pcaet-avis.table';
import { pcaetDemandeAvisTable } from '../shared/models/pcaet-demande-avis.table';

const sortedKeys = (objet: object) => Object.keys(objet).sort();

const FICHIER_KEYS = ['filename', 'filesize', 'id'];

describe('documents de la page publique d’un PCAET', () => {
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
  const anonymousCaller = (clientIp = `198.51.102.${ipSuivante++}`) =>
    router.createCaller({ user: null, clientIp }).demarches.pcaet;

  const addCollectivite = async (
    args: Partial<Collectivite> = {}
  ): Promise<Collectivite> => {
    const siren = `8${Math.random().toString().substring(2, 10)}`;
    const { collectivite, cleanup } = await addTestCollectivite(db, {
      nom: `Documents PCAET ${siren}`,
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
    status: DemarchePcaetStatus = DemarchePcaetStatusEnum.PUBLIE
  ) => {
    const [demarche] = await db.db
      .insert(demarcheTable)
      .values({
        collectiviteId,
        type: DemarcheTypeEnum.PCAET,
        titre: 'Plan Climat 2025-2031',
        status,
        adoptedAt:
          status === DemarchePcaetStatusEnum.PUBLIE ? '2025-03-24' : null,
      })
      .returning();
    cleanups.push(async () => {
      await db.db
        .delete(demarcheTable)
        .where(eq(demarcheTable.id, demarche.id));
    });
    return demarche;
  };

  const addFichier = async (
    collectiviteId: number,
    filename: string,
    confidentiel = false
  ) => {
    const fichier = await seedTestDocument({
      databaseService: db,
      collectiviteId,
      filename,
      confidentiel,
      withStorageObject: false,
    });
    const [{ bucketId }] = await db.db
      .select({ bucketId: collectiviteBucketTable.bucketId })
      .from(collectiviteBucketTable)
      .where(eq(collectiviteBucketTable.collectiviteId, collectiviteId));
    const storage = app.get(DocumentStorageService);
    const stored = await storage.storeDocument({
      bucketId,
      key: fichier.hash,
      contentType: 'application/pdf',
      content: Buffer.from(`contenu de ${filename}`),
    });
    expect(stored.success).toBe(true);
    cleanups.push(async () => {
      await storage.removeDocument({ bucketId, key: fichier.hash });
    });
    return fichier;
  };

  const addPiece = async (
    collectiviteId: number,
    demarcheId: number,
    fichierId: number,
    etape: 'amont' | 'aval' = 'amont'
  ) => {
    await db.db.insert(demarcheDocumentTable).values({
      collectiviteId,
      demarcheId,
      documentId: PCAET_DOCUMENT_GLOBAL_ID,
      etape,
      fichierId,
      commentaire: 'Commentaire interne',
    });
  };

  const addPieceAdditionnelle = async (
    collectiviteId: number,
    demarcheId: number,
    fichierId: number,
    titre: string
  ) => {
    await db.db.insert(demarcheDocumentAdditionalTable).values({
      collectiviteId,
      demarcheId,
      etape: 'aval',
      titre,
      fichierId,
      commentaire: 'Commentaire interne',
    });
  };

  const addAvis = async ({
    demarcheId,
    emetteurCollectiviteId,
    auTitreDe,
    fichierRefs,
    valide,
  }: {
    demarcheId: number;
    emetteurCollectiviteId: number;
    auTitreDe: (typeof PcaetAvisAuTitreDeEnum)[keyof typeof PcaetAvisAuTitreDeEnum];
    fichierRefs: DocumentHash[];
    valide: boolean;
  }) => {
    const [demande] = await db.db
      .insert(pcaetDemandeAvisTable)
      .values({
        demarcheId,
        instructeurCollectiviteId: emetteurCollectiviteId,
        source: 'seed',
      })
      .returning({ id: pcaetDemandeAvisTable.id });
    cleanups.push(async () => {
      await db.db
        .delete(pcaetDemandeAvisTable)
        .where(eq(pcaetDemandeAvisTable.id, demande.id));
    });
    await db.db.insert(pcaetAvisTable).values({
      demandeAvisId: demande.id,
      emetteurCollectiviteId,
      auTitreDe,
      fichierRefs,
      valideLe: valide ? '2025-02-15T10:00:00Z' : null,
    });
  };

  const setupPcaetComplet = async () => {
    const collectivite = await addCollectivite();
    const dreal = await addCollectivite({
      nom: 'DREAL documents PCAET',
      type: collectiviteTypeEnum.DREAL,
      regionCode: await pickFreeRegionCode(db, collectiviteTypeEnum.DREAL),
    });
    const region = await addCollectivite({
      nom: 'Région documents PCAET',
      type: collectiviteTypeEnum.REGION,
      regionCode: await pickFreeRegionCode(db, collectiviteTypeEnum.REGION),
    });
    const demarche = await addDemarche(collectivite.id);

    const piecePublique = await addFichier(collectivite.id, 'pcaet.pdf');
    const pieceConfidentielle = await addFichier(
      collectivite.id,
      'note-interne.pdf',
      true
    );
    const annexePublique = await addFichier(collectivite.id, 'annexe.pdf');
    const annexeConfidentielle = await addFichier(
      collectivite.id,
      'annexe-interne.pdf',
      true
    );
    const horsDossier = await addFichier(collectivite.id, 'hors-dossier.pdf');
    await addPiece(collectivite.id, demarche.id, piecePublique.id, 'amont');
    await addPiece(
      collectivite.id,
      demarche.id,
      pieceConfidentielle.id,
      'aval'
    );
    await addPieceAdditionnelle(
      collectivite.id,
      demarche.id,
      annexePublique.id,
      'Annexe publique'
    );
    await addPieceAdditionnelle(
      collectivite.id,
      demarche.id,
      annexeConfidentielle.id,
      'Annexe interne'
    );

    const avisPrefet = await addFichier(dreal.id, 'avis-prefet.pdf', true);
    const avisRegionBrouillon = await addFichier(
      region.id,
      'avis-region-brouillon.pdf',
      true
    );
    await addAvis({
      demarcheId: demarche.id,
      emetteurCollectiviteId: dreal.id,
      auTitreDe: PcaetAvisAuTitreDeEnum.PREFET_REGION,
      fichierRefs: [avisPrefet.hash as DocumentHash],
      valide: true,
    });
    await addAvis({
      demarcheId: demarche.id,
      emetteurCollectiviteId: region.id,
      auTitreDe: PcaetAvisAuTitreDeEnum.PRESIDENT_REGION,
      fichierRefs: [avisRegionBrouillon.hash as DocumentHash],
      valide: false,
    });

    return {
      collectivite,
      dreal,
      demarche,
      fichiers: {
        piecePublique,
        pieceConfidentielle,
        annexePublique,
        annexeConfidentielle,
        horsDossier,
        avisPrefet,
        avisRegionBrouillon,
      },
    };
  };

  let pcaet: Awaited<ReturnType<typeof setupPcaetComplet>>;

  beforeAll(async () => {
    pcaet = await setupPcaetComplet();
  });

  describe('getPagePcaetDocuments', () => {
    test('un visiteur sans compte lit les pièces et les avis, champ par champ', async () => {
      const documents = await anonymousCaller().getPagePcaetDocuments({
        pcaetId: pcaet.demarche.id,
      });

      expect(sortedKeys(documents)).toEqual(
        [
          'avis',
          'definitions',
          'horsPlateforme',
          'pieces',
          'piecesAdditionnelles',
        ].sort()
      );
      expect(documents.horsPlateforme).toBe(false);

      expect(documents.pieces).toHaveLength(1);
      expect(sortedKeys(documents.pieces[0])).toEqual(
        ['ajouteLe', 'documentId', 'etape', 'fichier', 'id'].sort()
      );
      expect(sortedKeys(documents.pieces[0].fichier ?? {})).toEqual(
        FICHIER_KEYS
      );
      expect(documents.pieces[0]).toMatchObject({
        documentId: PCAET_DOCUMENT_GLOBAL_ID,
        etape: 'amont',
        fichier: { id: pcaet.fichiers.piecePublique.id, filename: 'pcaet.pdf' },
      });

      expect(documents.piecesAdditionnelles).toHaveLength(1);
      expect(sortedKeys(documents.piecesAdditionnelles[0])).toEqual(
        ['ajouteLe', 'etape', 'fichier', 'id', 'titre'].sort()
      );
      expect(documents.piecesAdditionnelles[0]).toMatchObject({
        titre: 'Annexe publique',
        fichier: { id: pcaet.fichiers.annexePublique.id },
      });

      expect(documents.definitions.length).toBeGreaterThan(0);
      for (const definition of documents.definitions) {
        expect(sortedKeys(definition)).toEqual(
          [
            'description',
            'etape',
            'id',
            'nom',
            'ordre',
            'requis',
            'substituts',
            'substitutsDeclarables',
          ].sort()
        );
      }

      expect(documents.avis).toHaveLength(1);
      expect(sortedKeys(documents.avis[0])).toEqual(
        ['auTitreDe', 'emetteur', 'id', 'pieces', 'renduLe'].sort()
      );
      expect(documents.avis[0]).toMatchObject({
        auTitreDe: PcaetAvisAuTitreDeEnum.PREFET_REGION,
        emetteur: pcaet.dreal.nom,
        pieces: [
          { id: pcaet.fichiers.avisPrefet.id, filename: 'avis-prefet.pdf' },
        ],
      });
      expect(sortedKeys(documents.avis[0].pieces[0])).toEqual(FICHIER_KEYS);
    });

    test('les pièces confidentielles et les avis non validés ne sortent pas', async () => {
      const documents = await anonymousCaller().getPagePcaetDocuments({
        pcaetId: pcaet.demarche.id,
      });
      const serialise = JSON.stringify(documents);

      for (const filename of [
        'note-interne.pdf',
        'annexe-interne.pdf',
        'avis-region-brouillon.pdf',
        'Annexe interne',
        'Commentaire interne',
      ]) {
        expect(serialise).not.toContain(filename);
      }
      for (const { hash } of Object.values(pcaet.fichiers)) {
        expect(serialise).not.toContain(hash);
      }
      expect(serialise).not.toContain('bucket');
    });

    test.each(DEMARCHE_PCAET_EN_COURS_STATUSES)(
      'un dépôt non adopté (%s) est introuvable',
      async (status) => {
        const collectivite = await addCollectivite();
        const demarche = await addDemarche(collectivite.id, status);
        const fichier = await addFichier(collectivite.id, 'pcaet.pdf');
        await addPiece(collectivite.id, demarche.id, fichier.id);

        await expect(
          anonymousCaller().getPagePcaetDocuments({ pcaetId: demarche.id })
        ).rejects.toMatchObject({ code: 'NOT_FOUND' });
        await expect(
          anonymousCaller().getPagePcaetDocumentUrl({
            pcaetId: demarche.id,
            fichierId: fichier.id,
          })
        ).rejects.toMatchObject({ code: 'NOT_FOUND' });
      }
    );

    test('le PCAET d’une collectivité en accès restreint est introuvable', async () => {
      const collectivite = await addCollectivite({ accesRestreint: true });
      const demarche = await addDemarche(collectivite.id);
      const fichier = await addFichier(collectivite.id, 'pcaet.pdf');
      await addPiece(collectivite.id, demarche.id, fichier.id);

      await expect(
        anonymousCaller().getPagePcaetDocuments({ pcaetId: demarche.id })
      ).rejects.toMatchObject({ code: 'NOT_FOUND' });
      await expect(
        anonymousCaller().getPagePcaetDocumentUrl({
          pcaetId: demarche.id,
          fichierId: fichier.id,
        })
      ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    });
  });

  describe('getPagePcaetDocumentUrl', () => {
    test.each([
      ['une pièce publique', 'piecePublique'],
      ['une pièce additionnelle publique', 'annexePublique'],
      ['la pièce d’un avis validé', 'avisPrefet'],
    ] as const)('donne un lien pour %s', async (_, cle) => {
      const fichier = pcaet.fichiers[cle];

      const result = await anonymousCaller().getPagePcaetDocumentUrl({
        pcaetId: pcaet.demarche.id,
        fichierId: fichier.id,
      });

      expect(sortedKeys(result)).toEqual(['filename', 'url']);
      expect(result.filename).toBe(fichier.filename);
      expect(result.url).toContain('/sign/');
      const response = await fetch(result.url);
      expect(response.status).toBe(200);
    });

    test.each([
      ['une pièce confidentielle', 'pieceConfidentielle'],
      ['une pièce additionnelle confidentielle', 'annexeConfidentielle'],
      ['un fichier de la bibliothèque hors du dossier', 'horsDossier'],
      ['la pièce d’un avis non validé', 'avisRegionBrouillon'],
    ] as const)('refuse %s', async (_, cle) => {
      await expect(
        anonymousCaller().getPagePcaetDocumentUrl({
          pcaetId: pcaet.demarche.id,
          fichierId: pcaet.fichiers[cle].id,
        })
      ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    });

    test('refuse un fichier public d’un autre PCAET', async () => {
      const autre = await addCollectivite();
      const autreDemarche = await addDemarche(autre.id);
      const fichier = await addFichier(autre.id, 'autre-pcaet.pdf');
      await addPiece(autre.id, autreDemarche.id, fichier.id);

      await expect(
        anonymousCaller().getPagePcaetDocumentUrl({
          pcaetId: pcaet.demarche.id,
          fichierId: fichier.id,
        })
      ).rejects.toMatchObject({ code: 'NOT_FOUND' });
      await expect(
        anonymousCaller().getPagePcaetDocumentUrl({
          pcaetId: autreDemarche.id,
          fichierId: fichier.id,
        })
      ).resolves.toMatchObject({ filename: 'autre-pcaet.pdf' });
    });
  });

  test('limite le nombre d’appels par IP, en commun avec la page', async () => {
    const ip = '198.51.102.250';

    for (let i = 0; i < PAGE_PCAET_RATE_LIMIT.limit; i++) {
      await anonymousCaller(ip).getPcaetApplicable({
        collectiviteCode: '000000000',
      });
    }

    await expect(
      anonymousCaller(ip).getPagePcaetDocuments({ pcaetId: pcaet.demarche.id })
    ).rejects.toThrow(/Trop de requêtes/);
    await expect(
      anonymousCaller(ip).getPagePcaetDocumentUrl({
        pcaetId: pcaet.demarche.id,
        fichierId: pcaet.fichiers.piecePublique.id,
      })
    ).rejects.toThrow(/Trop de requêtes/);
  });
});
