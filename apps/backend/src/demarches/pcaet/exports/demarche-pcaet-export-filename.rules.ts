import { unaccent } from '@tet/backend/utils/unaccent.utils';
import {
  DemarchePcaetTransitionEnum,
  getDateCivileFrance,
} from '@tet/domain/demarches';
import type {
  DemarchePcaetExportTransition,
  DemarchePcaetExportType,
} from '../shared/models/demarche-pcaet-export.table';

/**
 * Les deux variantes du plan portent le même libellé : un lecteur ne reçoit
 * jamais que l'une des deux.
 */
const TYPE_LABELS: Record<DemarchePcaetExportType, string> = {
  plan: 'Plan',
  plan_expurge: 'Plan',
  indicateurs: 'Indicateurs',
};

const TRANSITION_LABELS: Record<DemarchePcaetExportTransition, string> = {
  [DemarchePcaetTransitionEnum.TRANSMETTRE_POUR_AVIS]: 'transmis-pour-avis',
  [DemarchePcaetTransitionEnum.PUBLIER]: 'publie',
};

/** Caractères refusés dans un nom de fichier par au moins un système. */
const FORBIDDEN_FILENAME_CHARS = /[\\/:*?"<>|]/g;

/**
 * Nom proposé au téléchargement d'un classeur :
 * `PCAET_<collectivité>_<Plan|Indicateurs>_<transmis-pour-avis|publie>_<AAAA-MM-JJ>.xlsx`.
 * Sans transition, c'est un export du jour : le nom ne porte que la date.
 *
 * `maxLength` borne le nom en raccourcissant la seule collectivité : une
 * archive tronque sinon par la fin, et perdrait la transition et la date.
 */
export const buildDemarchePcaetExportFilename = ({
  collectiviteNom,
  type,
  transition,
  date,
  maxLength,
}: {
  collectiviteNom: string;
  type: DemarchePcaetExportType;
  transition?: DemarchePcaetExportTransition;
  date: Date;
  maxLength?: number;
}): string => {
  const toFilename = (nom: string) =>
    unaccent(
      [
        'PCAET',
        nom,
        TYPE_LABELS[type],
        ...(transition ? [TRANSITION_LABELS[transition]] : []),
        getDateCivileFrance(date),
      ].join('_')
    ).replace(FORBIDDEN_FILENAME_CHARS, '-') + '.xlsx';

  // Normalisé d'abord : la troncature compte alors les caractères du nom tel
  // qu'il paraît dans le fichier, accents combinants déjà retirés.
  const nom = unaccent(collectiviteNom.trim());
  const filename = toFilename(nom);
  const excess =
    maxLength === undefined ? 0 : Array.from(filename).length - maxLength;
  if (excess <= 0) {
    return filename;
  }
  const chars = Array.from(nom);
  return toFilename(
    chars
      .slice(0, Math.max(1, chars.length - excess))
      .join('')
      .trimEnd()
  );
};
