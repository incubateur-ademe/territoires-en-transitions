/**
 * Noms des transitions du cycle de vie. Chaque nom a sa propre opération côté
 * API (`transmettrePourAvis`, `publier`…) : il ne transite jamais en argument.
 *
 * Deux conventions de nommage, qui disent qui agit :
 * - **infinitif** — un acte de la collectivité, donc gardé par `estPilote` et
 *   proposé dans l'interface ;
 * - **participe passé** — un événement constaté par le système, sans acteur ni
 *   entrée de menu (`avis_tous_rendus`, `delai_avis_echu`,
 *   `pcaet_suivant_adopte`).
 *
 * Les deux dernières sont des corrections de super admin, gardées par
 * `estSuperAdmin` : elles ne sont jamais proposées à la collectivité.
 */
export const DemarchePcaetTransitionEnum = {
  TRANSMETTRE_POUR_AVIS: 'transmettre_pour_avis',
  AVIS_TOUS_RENDUS: 'avis_tous_rendus',
  DELAI_AVIS_ECHU: 'delai_avis_echu',
  PUBLIER: 'publier',
  PCAET_SUIVANT_ADOPTE: 'pcaet_suivant_adopte',
  DECLARER_INSTRUIT_HORS_PLATEFORME: 'declarer_instruit_hors_plateforme',
  REMETTRE_EN_ELABORATION: 'remettre_en_elaboration',
} as const;

export type DemarchePcaetTransition =
  (typeof DemarchePcaetTransitionEnum)[keyof typeof DemarchePcaetTransitionEnum];

export const demarchePcaetTransitionValues = Object.values(
  DemarchePcaetTransitionEnum
) as [DemarchePcaetTransition, ...DemarchePcaetTransition[]];
