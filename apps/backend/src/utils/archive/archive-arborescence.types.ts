import type { Result } from '@tet/backend/utils/result.type';
import type { ArchiveLink } from './build-links-csv.utils';

export interface ArchiveFile {
  folderSegments: string[];
  filename: string;
  bucketId: string;
  /** La clé de l'objet dans son bucket : le hash pour la bibliothèque. */
  key: string;
  filesize: number;
}

/**
 * Un fichier qui n'existe pas dans le stockage : construit au moment de
 * l'écrire dans l'archive, un à la fois, pour ne tenir qu'un fichier en
 * mémoire. Un échec, ou rien à écrire, le consigne dans les fichiers
 * manquants avec la raison donnée.
 */
export interface GeneratedArchiveFile {
  folderSegments: string[];
  filename: string;
  build: () => Promise<Result<Buffer, string>>;
}

export interface ArchiveLinkFolder {
  folderSegments: string[];
  links: ArchiveLink[];
}

export interface SkippedFile {
  filename: string;
  emplacement: string;
  raison: string;
}

export interface ArchiveFolderArborescence {
  files: ArchiveFile[];
  linkFolders: ArchiveLinkFolder[];
  skippedFiles: SkippedFile[];
  /** Écrits après les fichiers stockés. */
  generatedFiles?: GeneratedArchiveFile[];
}
