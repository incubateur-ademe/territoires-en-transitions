import { describe, expect, it } from 'vitest';
import { DEMARCHE_DOCUMENTS_CONFIG_DEFAULT } from '../../demarche-definition.schema';
import type { DemarcheDocumentsSnapshot } from '../../demarche-document.schema';
import {
  listPagePcaetFichierIds,
  toDemarcheDocumentsVue,
  toPagePcaetDocuments,
  type PagePcaetAvisSource,
} from './page-pcaet-documents.rules';

const AUTEUR = '17440546-f389-4d4f-bfdb-b0c94a1bd0f9';

const fichier = (id: number) => ({
  id,
  filename: `piece-${id}.pdf`,
  hash: `hash-${id}`,
  bucketId: 'bucket-prive',
  filesize: 1024,
});

const snapshot: DemarcheDocumentsSnapshot = {
  config: {
    additionalAmont: true,
    additionalAval: true,
    formatsAutorises: ['pdf'],
    mimeTypesAutorises: ['application/pdf'],
  },
  definitions: [
    {
      id: 'pcaet_diagnostic',
      nom: 'Diagnostic',
      description: '',
      requis: true,
      ordre: 1,
      etape: 'amont',
      substituts: [],
      substitutsDeclarables: [],
      formatsAutorises: ['pdf'],
      mimeTypesAutorises: ['application/pdf'],
    },
  ],
  documents: [
    {
      id: 1,
      documentId: 'pcaet_diagnostic',
      etape: 'amont',
      commentaire: 'Note interne',
      modifiedAt: '2025-01-10T10:00:00.000Z',
      modifiedBy: AUTEUR,
      fichier: fichier(10),
    },
    {
      id: 2,
      documentId: 'pcaet_strategie',
      etape: 'amont',
      commentaire: '',
      modifiedAt: '2025-01-11T10:00:00.000Z',
      modifiedBy: AUTEUR,
      fichier: fichier(20),
    },
    {
      id: 3,
      documentId: 'pcaet_ees',
      etape: 'amont',
      commentaire: '',
      modifiedAt: '2025-01-12T10:00:00.000Z',
      modifiedBy: AUTEUR,
      fichier: null,
    },
  ],
  documentsAdditional: [
    {
      id: 4,
      etape: 'aval',
      titre: 'Annexe publique',
      commentaire: 'Note interne',
      modifiedAt: '2025-02-01T10:00:00.000Z',
      modifiedBy: AUTEUR,
      fichier: fichier(30),
    },
    {
      id: 5,
      etape: 'aval',
      titre: 'Annexe confidentielle',
      commentaire: '',
      modifiedAt: '2025-02-02T10:00:00.000Z',
      modifiedBy: AUTEUR,
      fichier: fichier(40),
    },
  ],
};

const avisValide: PagePcaetAvisSource = {
  id: 'avis-prefet',
  auTitreDe: 'prefet_region',
  emetteur: 'DREAL Bretagne',
  valideLe: '2025-03-01T10:00:00.000Z',
  pieces: [{ id: 50, filename: 'avis-prefet.pdf', filesize: 2048 }],
};

const build = (avis: PagePcaetAvisSource[] = [avisValide]) =>
  toPagePcaetDocuments({
    snapshot,
    horsPlateforme: false,
    fichierIdsConfidentiels: new Set([20, 40]),
    avis,
  });

describe('toPagePcaetDocuments', () => {
  it('écarte les pièces dont le fichier est confidentiel, ligne comprise', () => {
    const documents = build();

    expect(documents.pieces.map(({ id }) => id)).toEqual([1, 3]);
    expect(documents.piecesAdditionnelles.map(({ id }) => id)).toEqual([4]);
  });

  it('ne garde que les champs autorisés des pièces', () => {
    const [piece] = build().pieces;

    expect(piece).toEqual({
      id: 1,
      documentId: 'pcaet_diagnostic',
      etape: 'amont',
      ajouteLe: '2025-01-10T10:00:00.000Z',
      fichier: { id: 10, filename: 'piece-10.pdf', filesize: 1024 },
    });
  });

  it('ne garde que les champs autorisés des pièces additionnelles', () => {
    const [piece] = build().piecesAdditionnelles;

    expect(piece).toEqual({
      id: 4,
      etape: 'aval',
      titre: 'Annexe publique',
      ajouteLe: '2025-02-01T10:00:00.000Z',
      fichier: { id: 30, filename: 'piece-30.pdf', filesize: 1024 },
    });
  });

  it('ne garde que les champs autorisés du catalogue', () => {
    const [definition] = build().definitions;

    expect(Object.keys(definition).sort()).toEqual(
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
  });

  it("ne sort ni le stockage, ni l'auteur, ni le commentaire", () => {
    const serialise = JSON.stringify(build());

    expect(serialise).not.toContain('bucket-prive');
    expect(serialise).not.toContain('hash-');
    expect(serialise).not.toContain(AUTEUR);
    expect(serialise).not.toContain('Note interne');
    expect(serialise).not.toContain('formatsAutorises');
  });

  it('garde les avis validés qui ont une pièce, champ par champ', () => {
    const documents = build([
      avisValide,
      { ...avisValide, id: 'avis-brouillon', valideLe: null },
      { ...avisValide, id: 'avis-vide', pieces: [] },
    ]);

    expect(documents.avis).toEqual([
      {
        id: 'avis-prefet',
        auTitreDe: 'prefet_region',
        emetteur: 'DREAL Bretagne',
        renduLe: '2025-03-01T10:00:00.000Z',
        pieces: [{ id: 50, filename: 'avis-prefet.pdf', filesize: 2048 }],
      },
    ]);
  });
});

describe('listPagePcaetFichierIds', () => {
  it('liste les fichiers de pièces et d’avis exposés, sans les confidentiels', () => {
    expect(listPagePcaetFichierIds(build())).toEqual([10, 30, 50]);
  });
});

describe('toDemarcheDocumentsVue', () => {
  it('remet la forme attendue par la liste des documents, champs privés à vide', () => {
    const vue = toDemarcheDocumentsVue(build());

    expect(vue.config).toEqual(DEMARCHE_DOCUMENTS_CONFIG_DEFAULT);
    expect(vue.documents[0]).toEqual({
      id: 1,
      documentId: 'pcaet_diagnostic',
      etape: 'amont',
      commentaire: '',
      modifiedAt: '2025-01-10T10:00:00.000Z',
      modifiedBy: null,
      fichier: {
        id: 10,
        filename: 'piece-10.pdf',
        filesize: 1024,
        hash: '',
        bucketId: null,
      },
    });
    expect(vue.documentsAdditional.map(({ id }) => id)).toEqual([4]);
    expect(vue.definitions[0]).toMatchObject({
      formatsAutorises: null,
      mimeTypesAutorises: null,
    });
  });
});
