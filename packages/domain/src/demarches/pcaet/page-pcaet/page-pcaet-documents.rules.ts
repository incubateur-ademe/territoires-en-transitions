import { DEMARCHE_DOCUMENTS_CONFIG_DEFAULT } from '../../demarche-definition.schema';
import type {
  DemarcheDocumentFichier,
  DemarcheDocumentsSnapshot,
} from '../../demarche-document.schema';
import type { PcaetAvisAuTitreDe } from '../pcaet-avis-au-titre-de.enum.schema';
import type {
  PagePcaetDocuments,
  PagePcaetFichier,
} from './page-pcaet-documents.types';

export type PagePcaetAvisSource = {
  id: string;
  auTitreDe: PcaetAvisAuTitreDe;
  emetteur: string;
  valideLe: string | null;
  pieces: PagePcaetFichier[];
};

const toFichier = ({
  id,
  filename,
  filesize,
}: PagePcaetFichier): PagePcaetFichier => ({ id, filename, filesize });

export const toPagePcaetDocuments = ({
  snapshot,
  horsPlateforme,
  fichierIdsConfidentiels,
  avis,
}: {
  snapshot: DemarcheDocumentsSnapshot;
  horsPlateforme: boolean;
  fichierIdsConfidentiels: ReadonlySet<number>;
  avis: PagePcaetAvisSource[];
}): PagePcaetDocuments => {
  const isPublic = ({ fichier }: { fichier: { id: number } | null }) =>
    fichier === null || !fichierIdsConfidentiels.has(fichier.id);

  return {
    horsPlateforme,
    definitions: snapshot.definitions.map((definition) => ({
      id: definition.id,
      nom: definition.nom,
      description: definition.description,
      requis: definition.requis,
      ordre: definition.ordre,
      etape: definition.etape,
      substituts: definition.substituts,
      substitutsDeclarables: definition.substitutsDeclarables,
    })),
    pieces: snapshot.documents.filter(isPublic).map((piece) => ({
      id: piece.id,
      documentId: piece.documentId,
      etape: piece.etape,
      ajouteLe: piece.modifiedAt,
      fichier: piece.fichier && toFichier(piece.fichier),
    })),
    piecesAdditionnelles: snapshot.documentsAdditional
      .filter(isPublic)
      .map((piece) => ({
        id: piece.id,
        etape: piece.etape,
        titre: piece.titre,
        ajouteLe: piece.modifiedAt,
        fichier: piece.fichier && toFichier(piece.fichier),
      })),
    avis: avis.flatMap((unAvis) =>
      unAvis.valideLe === null || unAvis.pieces.length === 0
        ? []
        : [
            {
              id: unAvis.id,
              auTitreDe: unAvis.auTitreDe,
              emetteur: unAvis.emetteur,
              renduLe: unAvis.valideLe,
              pieces: unAvis.pieces.map(toFichier),
            },
          ]
    ),
  };
};

export const listPagePcaetFichierIds = (
  documents: PagePcaetDocuments
): number[] => [
  ...[...documents.pieces, ...documents.piecesAdditionnelles].flatMap(
    ({ fichier }) => (fichier ? [fichier.id] : [])
  ),
  ...documents.avis.flatMap(({ pieces }) => pieces.map(({ id }) => id)),
];

const toFichierVue = (
  fichier: PagePcaetFichier | null
): DemarcheDocumentFichier | null =>
  fichier && { ...toFichier(fichier), hash: '', bucketId: null };

export const toDemarcheDocumentsVue = (
  documents: PagePcaetDocuments
): DemarcheDocumentsSnapshot => ({
  config: DEMARCHE_DOCUMENTS_CONFIG_DEFAULT,
  definitions: documents.definitions.map((definition) => ({
    ...definition,
    formatsAutorises: null,
    mimeTypesAutorises: null,
  })),
  documents: documents.pieces.map((piece) => ({
    id: piece.id,
    documentId: piece.documentId,
    etape: piece.etape,
    commentaire: '',
    modifiedAt: piece.ajouteLe,
    modifiedBy: null,
    fichier: toFichierVue(piece.fichier),
  })),
  documentsAdditional: documents.piecesAdditionnelles.map((piece) => ({
    id: piece.id,
    etape: piece.etape,
    titre: piece.titre,
    commentaire: '',
    modifiedAt: piece.ajouteLe,
    modifiedBy: null,
    fichier: toFichierVue(piece.fichier),
  })),
});
