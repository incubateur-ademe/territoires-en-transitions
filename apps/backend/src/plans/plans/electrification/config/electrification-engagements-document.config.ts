/** Politique commune aux engagements, appliquée aussi à la reprise d'un import. */
export const electrificationEngagementMatching = {
  // Tout rapprochement IA est à vérifier, sans garantie d'équivalence de périmètre.
  allowInterpretedEngagements: true,
};

/** Repères du tableau des engagements des canevas officiels. */
export const electrificationEngagementsDocument = {
  note: 'Important',
  socleCommun: {
    axe: 'Aucun axe dédié',
    selection: 'Oui (socle commun)',
  },
  // Les trois préfixes tolèrent les précisions entre parenthèses du canevas.
  columns: {
    axe: "Axe du plan d'action",
    engagement: 'Engagement du programme',
    selection: 'Engagement retenu',
    cible: "Valeur chiffrée de l'engagement",
  },
} as const;
