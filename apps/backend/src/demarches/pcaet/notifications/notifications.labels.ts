export const pcaetNotificationLabels = {
  dossierPourAvis: (collectiviteNom: string) =>
    `Déposez votre avis pour le projet de PCAET de ${collectiviteNom}`,
  dossierPourInformation: (collectiviteNom: string) =>
    `Projet de PCAET de ${collectiviteNom} : transmis pour information`,
  servicesSansCompte: (collectivite: string | number) =>
    `[PCAET] Services consultés sans compte sur la plateforme — ${collectivite}`,
  collectiviteSansNom: (collectiviteId: number) =>
    `collectivité ${collectiviteId}`,

  avisRecu: "Consultez l'avis rendu sur votre projet de PCAET",
  avisRecuCopie: (serviceNom: string, collectiviteNom: string) =>
    `Avis rendu par ${serviceNom} sur le projet de PCAET de ${collectiviteNom}`,
  avisRecuCollectiviteCouverte: (porteurNom: string) =>
    `Avis rendu sur le projet de PCAET porté par ${porteurNom}`,

  instructionClose: 'Finalisez votre dépôt de PCAET',
  instructionCloseCopie: (collectiviteNom: string) =>
    `Le projet de PCAET de ${collectiviteNom} est instruit`,
  instructionCloseCollectiviteCouverte: (porteurNom: string) =>
    `Le projet de PCAET porté par ${porteurNom} est instruit`,
  demarchePubliee: (collectiviteNom: string) =>
    `${collectiviteNom} a un PCAET adopté !`,
};
