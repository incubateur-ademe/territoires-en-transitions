const action = {
  objet: 'Vous avez été assigné(e) à une action sur Territoires en Transitions',
  affectation: (assignedBy: string | null) =>
    assignedBy
      ? `${assignedBy} vous a assigné(e) une nouvelle action à réaliser.`
      : 'Vous avez été assigné(e) à une nouvelle action à réaliser.',
  details: "Détails de l'action",
  titre: 'Action',
  voir: "Voir l'action →",
};

const sousAction = {
  objet:
    'Vous avez été assigné(e) à une sous-action sur Territoires en Transitions',
  affectation: (assignedBy: string | null) =>
    assignedBy
      ? `${assignedBy} vous a assigné(e) une nouvelle sous-action à réaliser.`
      : 'Vous avez été assigné(e) à une nouvelle sous-action à réaliser.',
  details: 'Détails de la sous-action',
  titre: 'Sous-action',
  voir: 'Voir la sous-action →',
};

const objetMultiFiches =
  'Vous avez été assigné(e) à plusieurs actions sur Territoires en Transitions';

export const notifyPiloteLabels = {
  bonjour: (assignedTo: string) => `Bonjour ${assignedTo},`,
  fiche: (isSousAction: boolean) => (isSousAction ? sousAction : action),
  actionParente: 'Action parente',
  plan: 'Plan',
  dateFin: 'Date de fin',
  sansTitre: 'Sans titre',
  objetMultiFiches,
  affectationMultiFiches: `${objetMultiFiches}.`,
  detailsMultiFiches: 'Détails des actions',
};
