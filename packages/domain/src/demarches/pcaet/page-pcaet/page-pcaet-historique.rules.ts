import {
  comparePcaetPlusRecent,
  getPcaetApplicable,
  type PcaetCandidat,
} from '../vue-nationale/pcaet-applicable.rules';
import { isDemarchePcaetPublic } from '../workflow/demarche-pcaet-state';
import {
  PagePcaetStatutEnum,
  type PagePcaetEnTete,
  type PagePcaetLien,
  type PagePcaetPorteur,
} from './page-pcaet.types';

export type PcaetHistoriqueEntree<T extends PcaetCandidat> = {
  propres: T[];
  couvrants: T[];
};

export type PcaetHistorique<T extends PcaetCandidat> = {
  applicable: T | null;
  historique: T[];
};

export const getPcaetHistorique = <T extends PcaetCandidat>({
  propres,
  couvrants,
}: PcaetHistoriqueEntree<T>): PcaetHistorique<T> => {
  const applicableId = getPcaetApplicable({ propres, couvrants })?.id;
  const applicable =
    [...propres, ...couvrants].find(({ id }) => id === applicableId) ?? null;
  const historique = propres
    .filter(({ status }) => isDemarchePcaetPublic(status))
    .filter(
      (pcaet) =>
        applicable === null || comparePcaetPlusRecent(applicable, pcaet) < 0
    )
    .sort(comparePcaetPlusRecent);
  return { applicable, historique };
};

export type PagePcaetHistoriqueCandidat = PcaetCandidat & {
  titre: string;
  porteurCode: string;
};

export const toPagePcaetLien = ({
  id,
  titre,
  adoptedAt,
  porteur,
  porteurCode,
}: PagePcaetHistoriqueCandidat): PagePcaetLien => ({
  id,
  titre,
  adopteLe: adoptedAt,
  porteur: { code: porteurCode, nom: porteur.nom },
});

export const getPagePcaetHistorique = (
  pcaetId: number,
  entree: PcaetHistoriqueEntree<PagePcaetHistoriqueCandidat>
): Pick<PagePcaetEnTete, 'statut' | 'remplacePar' | 'historique'> => {
  const { applicable, historique } = getPcaetHistorique(entree);
  const enVigueur = applicable?.id === pcaetId;
  return {
    statut: enVigueur
      ? PagePcaetStatutEnum.ADOPTE
      : PagePcaetStatutEnum.ARCHIVE,
    remplacePar: !enVigueur && applicable ? toPagePcaetLien(applicable) : null,
    historique: historique
      .filter(({ id }) => id !== pcaetId)
      .map(toPagePcaetLien),
  };
};

export const getLibellePcaetRemplacePar = (
  remplacePar: PagePcaetLien,
  porteurDeLaPage: PagePcaetPorteur
): string => {
  const annee = remplacePar.adopteLe?.slice(0, 4);
  const pcaet = annee ? `le PCAET ${annee}` : 'le PCAET en vigueur';
  const porteur =
    remplacePar.porteur.code === porteurDeLaPage.code
      ? ''
      : ` porté par ${remplacePar.porteur.nom}`;
  return `PCAET archivé, remplacé par ${pcaet}${porteur}`;
};
