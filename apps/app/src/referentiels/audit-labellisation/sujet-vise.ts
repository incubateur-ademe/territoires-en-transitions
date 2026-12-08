import {
  Etoile,
  EtoileEnum,
  SujetDemande,
  SujetDemandeEnum,
} from '@tet/domain/referentiels';

export type SujetCotVise =
  | typeof SujetDemandeEnum.LABELLISATION_COT
  | typeof SujetDemandeEnum.COT;

/**
 * La 1ère étoile s'obtient sans audit : en COT, « avec labellisation » vise
 * alors la 1ère étoile seule, sans audit COT.
 */
export const toSujetVise = ({
  isCOT,
  sujetCotVise,
  etoile,
}: {
  isCOT: boolean;
  sujetCotVise: SujetCotVise;
  etoile: Etoile;
}): SujetDemande => {
  if (!isCOT) {
    return SujetDemandeEnum.LABELLISATION;
  }
  if (sujetCotVise === SujetDemandeEnum.COT) {
    return SujetDemandeEnum.COT;
  }
  return etoile === EtoileEnum.PREMIERE_ETOILE
    ? SujetDemandeEnum.LABELLISATION
    : SujetDemandeEnum.LABELLISATION_COT;
};

/**
 * Une demande déjà envoyée garde son sujet. Sinon, une collectivité en COT qui
 * vise la 1ère étoile demande l'audit COT : c'est le plus souvent ce qu'elle
 * attend.
 */
export const toSujetCotViseParDefaut = ({
  etoile,
  sujetEnvoye,
}: {
  etoile: Etoile;
  sujetEnvoye: SujetDemande | null;
}): SujetCotVise => {
  if (sujetEnvoye) {
    return sujetEnvoye === SujetDemandeEnum.COT
      ? SujetDemandeEnum.COT
      : SujetDemandeEnum.LABELLISATION_COT;
  }
  return etoile === EtoileEnum.PREMIERE_ETOILE
    ? SujetDemandeEnum.COT
    : SujetDemandeEnum.LABELLISATION_COT;
};

export const isLabellisationVisee = (sujet: SujetDemande): boolean =>
  sujet !== SujetDemandeEnum.COT;
