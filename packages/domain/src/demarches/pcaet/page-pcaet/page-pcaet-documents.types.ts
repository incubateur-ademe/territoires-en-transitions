import type {
  DemarcheDocumentDefinition,
  DemarcheDocumentEtape,
} from '../../demarche-document.schema';
import type { PcaetAvisAuTitreDe } from '../pcaet-avis-au-titre-de.enum.schema';

export type PagePcaetFichier = {
  id: number;
  filename: string;
  filesize: number | null;
};

export type PagePcaetPieceDefinition = Pick<
  DemarcheDocumentDefinition,
  | 'id'
  | 'nom'
  | 'description'
  | 'requis'
  | 'ordre'
  | 'etape'
  | 'substituts'
  | 'substitutsDeclarables'
>;

export type PagePcaetPiece = {
  id: number;
  documentId: string;
  etape: DemarcheDocumentEtape;
  ajouteLe: string;
  fichier: PagePcaetFichier | null;
};

export type PagePcaetPieceAdditionnelle = {
  id: number;
  etape: DemarcheDocumentEtape;
  titre: string;
  ajouteLe: string;
  fichier: PagePcaetFichier | null;
};

export type PagePcaetAvis = {
  id: string;
  auTitreDe: PcaetAvisAuTitreDe;
  emetteur: string;
  renduLe: string;
  pieces: PagePcaetFichier[];
};

export type PagePcaetDocuments = {
  horsPlateforme: boolean;
  definitions: PagePcaetPieceDefinition[];
  pieces: PagePcaetPiece[];
  piecesAdditionnelles: PagePcaetPieceAdditionnelle[];
  avis: PagePcaetAvis[];
};
