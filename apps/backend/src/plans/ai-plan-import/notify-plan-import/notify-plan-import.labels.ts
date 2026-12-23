export const notifyPlanImportLabels = {
  objetSucces: (planName: string) =>
    `Votre plan « ${planName} » est prêt : vérifiez-le`,
  objetEchec: (planName: string) =>
    `L'import de votre plan "${planName}" n'a pas abouti`,
};
