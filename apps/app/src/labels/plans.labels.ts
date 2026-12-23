import {
  ACTIONS_LIEES_LABEL,
  AI_PLAN_IMPORT_PROFILE_LABELS,
  AiPlanImportProfile,
  AiPlanImportProfileEnum,
  aiPlanImportProfileValues,
  ElectrificationImportFormatRules,
  OrigineSecteurs,
  SECTEUR_REGLEMENTAIRE_LABELS,
  StatutFigeantJauge,
} from '@tet/domain/plans';
import { plural } from '@tet/ui/labels/plural';

const nbIndicateurs = plural({ one: 'indicateur', other: 'indicateurs' });

const formatImportProfiles = (profiles: readonly AiPlanImportProfile[]) =>
  new Intl.ListFormat('fr').format(
    profiles.map((profile) => AI_PLAN_IMPORT_PROFILE_LABELS[profile])
  );

type PositionSousAction = { position: number; total: number };

type ImportPlanContent = {
  axes: number;
  sousAxes: number;
  actions: number;
  sousActions: number;
};

/** « p. 48-49 », « p. 12, 15 et 20-21 » : les pages qui se suivent sont réunies. */
const formatPages = (pages: number[]): string => {
  const ranges: string[] = [];
  const sorted = [...new Set(pages)].sort((a, b) => a - b);
  for (let i = 0; i < sorted.length; i++) {
    const start = sorted[i];
    while (sorted[i + 1] === sorted[i] + 1) i++;
    ranges.push(start === sorted[i] ? `${start}` : `${start}-${sorted[i]}`);
  }
  return `p. ${new Intl.ListFormat('fr').format(ranges)}`;
};

const importPlanNiveau = {
  axe: plural({ one: 'axe', other: 'axes' }),
  sousAxe: plural({ one: 'sous-axe', other: 'sous-axes' }),
  action: plural({ one: 'action', other: 'actions' }),
  sousAction: plural({ one: 'sous-action', other: 'sous-actions' }),
};

/** « 5 axes, 16 actions et 54 sous-actions » : les niveaux vides sont tus. */
const formatImportPlanContent = ({
  axes,
  sousAxes,
  actions,
  sousActions,
}: ImportPlanContent): string =>
  new Intl.ListFormat('fr', { type: 'conjunction' }).format([
    importPlanNiveau.axe({ count: axes }),
    ...(sousAxes > 0 ? [importPlanNiveau.sousAxe({ count: sousAxes })] : []),
    importPlanNiveau.action({ count: actions }),
    ...(sousActions > 0
      ? [importPlanNiveau.sousAction({ count: sousActions })]
      : []),
  ]);

const titreDeNiveau = plural({ one: 'titre', other: 'titres' });

type PlanBudgetCalculArgs = {
  nbFiches: number;
  totalFiches: number | undefined;
};

const sousActionsCorrespondent = plural({
  one: 'sous-action correspond',
  other: 'sous-actions correspondent',
});
const actionsCountLabel = plural({ one: 'action', other: 'actions' });

const planBudgetCalculInfo = ({
  nbFiches,
  totalFiches,
}: PlanBudgetCalculArgs): string =>
  `Le budget total tient compte de ${nbFiches}/${totalFiches} des fiches du plan.\nUne sous-action ne compte que si elle est directement rattachée au plan ou à l'un de ses axes.\nLes fiches sans budget dépensé HT renseigné sont exclues du calcul.`;

export const plansLabels = {
  /** Plan */
  plan: plural({ one: 'plan', other: 'plans' }),
  nomPlan: 'Nom du plan',
  nomPlanRequis: 'Le nom du plan est requis',
  nomPlanTropLong: 'Le nom du plan ne doit pas dépasser 300 caractères',
  typePlan: 'Type de plan',
  planCreationTypeIndisponible:
    'La création de plans de ce type est temporairement désactivée.',
  planCreationVerificationIndisponible:
    'Impossible de vérifier les types de plans disponibles. Réessayez plus tard.',
  type: 'Type',
  axe: plural({ one: 'axe', other: 'axes' }),
  sousAxe: plural({ one: 'sous-axe', other: 'sous-axes' }),
  planBudgetCalculInfo,
  planBudgetCalculSansFichesRestreintesInfo: (
    args: PlanBudgetCalculArgs
  ): string =>
    `${planBudgetCalculInfo(
      args
    )}\nLes fiches en accès restreint sont également exclues.`,
  planBudgetACompleterInfo:
    'Complétez les budgets dépensés HT dans les actions pour voir le total ici.',
  planBudgetAucunVisibleInfo:
    "Aucun budget dépensé HT n'est visible pour le moment.\nLes actions en accès restreint ne sont pas incluses.",

  sansPlanCardTitle: 'Aucun plan renseigné !',
  sansPlanCardDescription:
    'Ajouter un plan sur la plateforme vous permet de piloter vos actions.',
  sansPlanCardDescriptionSecondLine:
    "Vous pouvez intégrer n'importe quel plan thématique, déjà approuvé ou en cours d'élaboration.",

  /** Tableau de bord */
  tdbCreationModulePersonnalise1: 'Étape 1/2 : Paramétrer un module',
  tdbCreationModulePersonnalise2:
    'Étape 2/2 : Choisir les conditions applicables aux actions',

  /** Action */
  action: plural({ one: 'action', other: 'actions' }),
  actionsLiees: ACTIONS_LIEES_LABEL,
  ficheNavigation: 'Navigation entre les actions du plan',
  ficheNavigationPrecedente: 'Action précédente',
  ficheNavigationSuivante: 'Action suivante',

  sousAction: plural({ one: 'sous-action', other: 'sous-actions' }),
  sousActionSupprimer: 'Supprimer la sous-action',
  sousActionAjouter: 'Ajouter une sous-action',
  sousActionDeplacer: 'Déplacer la sous-action',
  sousActionOrdreErreur: "Impossible d'enregistrer l'ordre des sous-actions",
  sousActionDeplacementConsigne:
    'Appuyez sur Espace pour saisir la sous-action, puis sur les flèches haut et bas pour la déplacer. Appuyez de nouveau sur Espace pour la déposer, ou sur Échap pour annuler.',
  sousActionDeplacementDebut: ({ position, total }: PositionSousAction) =>
    `Sous-action saisie, position ${position} sur ${total}.`,
  sousActionDeplacementEnCours: ({ position, total }: PositionSousAction) =>
    `Position ${position} sur ${total}.`,
  sousActionDeplacementFin: ({ position, total }: PositionSousAction) =>
    `Sous-action déposée, position ${position} sur ${total}.`,
  sousActionDeplacementAnnule: 'Déplacement annulé.',

  /** Filtres : périmètre « Actions et sous-actions » */
  filtresPerimetreInfo:
    "S'applique au titre, à la description, au statut, aux pilotes et à la date de fin",
  filtresPerimetreInfoPlan: "S'applique au statut et aux pilotes",
  filtresSousActionsIncluses: 'Sous-actions incluses',
  filtresSousActionsCorrespondantes: plural({
    one: 'sous-action correspondante',
    other: 'sous-actions correspondantes',
  }),
  filtresSousActionsCorrespondent: ({
    actionsCount,
    sousActionsCount,
  }: {
    actionsCount: number;
    sousActionsCount: number;
  }): string =>
    `${sousActionsCorrespondent({
      count: sousActionsCount,
    })} à ces filtres, dans ${actionsCount} ${actionsCountLabel({
      count: actionsCount,
      withoutCount: true,
    })}.`,
  filtresInclureSousActions: 'Inclure les sous-actions',

  ficheStatut: 'Statut',
  ficheJauge: 'Progression',
  ficheJaugeNonRenseignee: '–\u00a0%',
  ficheJaugeInfo: "À 100 %, l'action passe automatiquement au statut",
  ficheJaugeFigeeTitre: 'Progression figée',
  ficheJaugeFigee: {
    Abandonné:
      "L'action est abandonnée. Pour modifier sa progression, changez d'abord son statut.",
    'En pause':
      "L'action est en pause. Pour modifier sa progression, changez d'abord son statut.",
    Bloqué:
      "L'action est bloquée. Pour modifier sa progression, changez d'abord son statut.",
  } satisfies Record<StatutFigeantJauge, string>,
  ficheJaugeSousActionsRealisees: ({
    realisees,
    total,
  }: {
    realisees: number;
    total: number;
  }): string =>
    `${realisees}/${total} sous-actions réalisées, à titre indicatif`,
  ficheJaugeMiseAJour: (date: string): string => `Mis à jour le ${date}`,
  statutAVenir: 'À venir',
  statutADiscuter: 'À discuter',
  statutEnCours: 'En cours',
  statutRealise: 'Réalisé',
  statutEnRetard: 'En retard',
  statutEnPause: 'En pause',
  statutAbandonne: 'Abandonné',
  statutBloque: 'Bloqué',

  niveauPriorite: 'Niveau de priorité',
  prioriteEleve: 'Élevé',
  prioriteMoyen: 'Moyen',
  prioriteBas: 'Bas',

  ficheObjectif: plural({ one: 'objectif', other: 'objectifs' }),
  ficheObjectifWritePlaceholder: 'Saisir un objectif',
  actionSansPlan: 'Action sans emplacement',
  ficheEffetsAttendus: plural({
    one: 'Effet attendu',
    other: 'Effets attendus',
  }),
  ficheLibreTag: plural({
    one: 'Tag personnalisé',
    other: 'Tags personnalisés',
  }),
  ficheStructurePilote: plural({
    one: 'Structure pilote',
    other: 'Structures pilotes',
  }),
  fichePartenaire: plural({
    one: 'Partenaire',
    other: 'Partenaires',
  }),
  ficheCible: plural({
    one: 'Cible',
    other: 'Cibles',
  }),
  ficheSecteursReglementaires: 'Secteurs réglementaires',
  ficheSecteursNonAttribuable: 'Non attribuable',
  ficheSecteursEnCoursDeCalcul: 'En cours de calcul',
  ficheSecteursARenseigner: 'À renseigner',
  ficheSecteursNonRenseigne: 'Non renseigné',
  ficheSecteursChargement: 'Chargement des secteurs',
  planSecteursVerifierTitre: 'Vérifier les secteurs',
  planSecteursGroupeARenseigner: 'À renseigner',
  planSecteursPosition: ({ index, total }: { index: number; total: number }) =>
    `${index} sur ${total}`,
  planSecteursRetourListe: 'Retour à la liste',
  planSecteursNonAttribuable: 'Non attribuable',
  planSecteursEnregistrerEtSuivante: 'Enregistrer et passer à la suivante',
  planSecteursEnregistrer: 'Enregistrer',
  planSecteursToutRenseigneTitre: 'Tout est traité',
  planSecteursToutRenseigne:
    'Toutes les actions ont maintenant un secteur réglementaire associé.',
  planSecteursTousRenseignesToast:
    'Tous les secteurs réglementaires du plan sont renseignés.',
  planSecteurARenseignerPastille: 'Secteur à renseigner',
  planSecteursManquantsTitre:
    'Renseigner les secteurs réglementaires manquants',
  planSecteursManquantsIa: ({ count }: { count: number }) =>
    `L’IA n’a pas pu classer ${plural({ one: 'action', other: 'actions' })({
      count,
    })}. Choisissez leur secteur dans le panneau de droite.`,
  planSecteursManquantsAutres: ({ count }: { count: number }) =>
    `Notre IA n’a pas pu classer ${plural({ one: 'action', other: 'actions' })({
      count,
    })}. Choisissez leur secteur dans le panneau de droite.`,
  planSecteursTousRenseignes:
    'Toutes les actions ont un secteur réglementaire.',
  planSecteursRenseignerManquants: ({ count }: { count: number }) =>
    count > 1
      ? `Renseigner les ${count} secteurs manquants`
      : 'Renseigner le secteur manquant',
  planSecteursErreurChargement:
    'Impossible de charger les actions à renseigner',
  planSecteursLectureSeule: 'Vous ne pouvez pas modifier cette action',
  planSecteursOuvrirFiche: "Ouvrir l'action",
  ficheSecteursOrigineLabels: {
    automatique: 'Secteurs proposés automatiquement',
    manuelle: 'Secteurs choisis par la collectivité',
    import_ia: "Secteurs proposés par l'import du plan, d'après le document",
  } satisfies Record<Exclude<OrigineSecteurs, 'indisponible'>, string>,
  ficheSecteurReglementaireLabels: SECTEUR_REGLEMENTAIRE_LABELS,
  ficheInstanceGouvernance: plural({
    one: 'Instance de gouvernance',
    other: 'Instances de gouvernance',
  }),
  ficheInstanceGouvernancePlaceholderSelectionner: (
    isEditionAllowed: boolean
  ) =>
    `Sélectionner ${
      isEditionAllowed ? 'ou créer ' : ''
    }une instance de gouvernance`,
  ficheParticipationCitoyenne: plural({
    one: 'Participation citoyenne',
    other: 'Participation citoyenne',
  }),
  ficheParticipationSans: 'Sans participation citoyenne',
  participationConsultation: 'Consultation',
  participationConcertation: 'Concertation',
  participationCoConstruction: 'Co-construction',
  information: 'Information',
  ficheIndicateursAssociesEmptyDescription:
    "Mesurer les résultats et l'impact de l'action grâce à des indicateurs",
  ficheOptions: "Plus d'options",
  ficheEmplacements: 'Emplacements',
  ficheDerniereModification: 'Dernière modification',
  actionNonClassee: 'Action non classée',
  actionIssueActionsAImpact: 'Action issue du service Actions à Impact',
  ficheEmplacementModalTitle: "Mutualiser l'action dans un autre plan",
  ficheEmplacementModalAlert:
    "Le contenu de l'action sera mis à jour de manière synchronisée quel que soit l'emplacement",
  ficheEmplacementActuel: 'Emplacement actuel',
  ficheEmplacementAdditionel: 'Emplacement additionnel',
  ficheEmplacementAucunPlanRattacher:
    "Il n'existe aucun plan auquel rattacher cette action",
  ficheEmplacementValiderCetEmplacement: 'Valider cet emplacement',
  ficheBudget: 'Budget',
  ficheDetaillerBudgetParAnnee: 'Détailler le budget par année',
  ficheDetaillerBudgetParAnneeAlert: ({
    nextMode,
  }: {
    nextMode: string;
  }): string =>
    `Attention : en passant au mode ${nextMode}, les données budgétaires actuelles seront supprimées.`,
  ficheSupprimerBudgetDescription:
    "Ce budget sera supprimé définitivement de l'action. Souhaitez-vous vraiment supprimer ce budget ?",

  /** Filtres : groupes du panneau « Toutes les actions » */
  filtresGroupePerimetre: 'Périmètre',
  filtresGroupeStatutEtCalendrier: 'Statut et calendrier',
  filtresGroupeActeurs: 'Acteurs',
  filtresGroupeCategorisation: 'Catégorisation',
  filtresGroupeElementsLies: 'Éléments liés',
  filtresGroupeBudget: 'Budget',
  filtresGroupeNotes: 'Notes',
  filtresActifs: plural({ one: 'filtre actif', other: 'filtres actifs' }),

  /** Filtres */
  filtreNoObjectif: 'Sans objectif',
  filtreNoReferent: 'Sans personne élue référente',
  filtreNoStatut: 'Sans statut',
  filtreNoPriorite: 'Sans niveau de priorité',
  filtreTypePeriode: 'Période appliquée à la date',
  filtreDebutPeriode: 'Du',
  filtreFinPeriode: 'Au',
  filtreRestreint: 'Action en mode privé',
  filtreHasIndicateurLies: 'Indicateurs liés',
  filtreHasMesuresLiees: 'Mesures des référentiels liées',
  filtreHasDocumentsLies: 'Documents liés',
  filtreHasBudget: 'Budgets renseignés',
  actionRepeteTousLesAns: 'Action se répète tous les ans',
  filtreFinanceurIds: 'Financeur',
  filtrePartenaireIds: 'Partenaire',
  filtreCibles: 'Cible',
  filtreSecteursReglementaires: 'Secteur réglementaire',
  filtreLibreTagsIds: 'Tags personnalisés',
  filtreInstanceGouvernanceIds: 'Instance de gouvernance',
  filtreStructurePiloteIds: 'Structure pilote',
  filtreFicheIds: 'Action',
  filtreLinkedFicheIds: 'Action liée',
  filtreSharedWithCollectivites:
    "Action mutualisée avec d'autres collectivités",
  filtreActionsMutualiseesPlusieursPlans:
    'Action mutualisée dans plusieurs plans',
  filtreHasAtLeastBeginningOrEndDate: 'Date de début ou de fin',
  filtreHasDateDeFinPrevisionnelle: 'Date de fin prévisionnelle',
  filtreNoTag: 'Sans tags personnalisés',
  filtreNoThematique: 'Sans thématique',
  filtreNotes: 'Notes',
  filtreAnneesNotes: 'Années de notes',
  filtreIndicateurIds: 'Indicateurs',
  filtreNoDescription: 'Sans description',

  typePeriodeCreation: 'de création',
  typePeriodeModification: 'de modification',
  typePeriodeDebut: 'de début',
  typePeriodeFin: 'de fin prévisionnelle',

  optionDateRenseignee: 'Date renseignée',
  optionDateNonRenseignee: 'Date non renseignée',
  optionActionsAvecIndicateurs: 'Actions avec indicateurs liés',
  optionActionsSansIndicateurs: 'Actions sans indicateurs liés',
  optionActionsAvecNotes: 'Actions avec notes',
  optionActionsSansNotes: 'Actions sans notes',
  optionActionsAvecNotesRecentes: 'Actions avec notes récentes (< 1 an)',
  optionActionsSansNotesRecentes: 'Actions sans notes récentes (> 1 an)',
  optionAvecMesuresLiees: 'Avec mesures liées',
  optionSansMesuresLiees: 'Sans mesures liées',
  optionAvecDocumentsLies: 'Avec documents liés',
  optionSansDocumentsLies: 'Sans documents liés',
  optionActionsAvecBudget: 'Actions avec budget',
  optionActionsSansBudget: 'Actions sans budget',

  /** Actions utilisateur */
  editerPlan: 'Éditer ce plan',
  supprimerPlan: 'Supprimer le plan',
  supprimerPlanRattacheAPcaet:
    'Ce plan est rattaché à un PCAET : il ne peut pas être supprimé.',
  dupliquerPlan: 'Dupliquer le plan',

  creerAxe: 'Créer un axe',
  editerAxe: 'Éditer cet axe',
  deplacerAxe: 'Déplacer cet axe',
  supprimerAxe: 'Supprimer cet axe',
  deplierTousLesAxes: 'Déplier tous les axes',
  replierTousLesAxes: 'Replier tous les axes',
  lierIndicateurs: 'Lier des indicateurs',
  ajouterNouveauTitreAxe: 'Ajouter un nouveau titre/axe',

  creerAction: 'Créer une action',
  dissocierAction: "Dissocier l'action",
  lierLAction: "Lier l'action",
  lierIndicateurExistant: 'Lier un indicateur existant',
  lierMesureReferentiels: 'Lier une mesure des référentiels',
  rechercherIndicateurPlaceholder: 'Rechercher par mots clés',
  rechercherParNomOuDescription: 'Rechercher par nom ou description',
  ajouterFinanceur: 'Ajouter un financeur',
  supprimerFinanceur: 'Supprimer le financeur',
  ajouterBudget: 'Ajouter un budget',
  supprimerBudget: 'Supprimer le budget',
  gererDroitsAcces: "Gérer les droits d'accès",

  ajouterModulePersonnalise: 'Ajouter un module personnalisé',
  modifierModulePersonnalise: 'Modifier un module personnalisé',

  /** Création et import de plan */
  ajouterPlan: 'Ajouter un plan',
  creerPlan: 'Créer un plan',
  creerPlanSousTitre: 'directement sur la plateforme',
  importPlanSupportTitre: 'Demander un import au support',
  importPlanSupportSousTitre:
    "Envoyez-nous votre plan d'actions (PDF, Excel) via le support en ligne ou à l'adresse contact@territoiresentransitions.fr",
  importPlanSupportEnvoyez: 'Envoyez-nous votre document (PDF ou Excel) via le',
  importPlanIaContacterEquipe:
    'Pour demander un import à notre équipe, contactez-nous via le',
  importPlanSupportChat: 'chat en ligne',
  importPlanSupportOuAdresse: 'ou à l’adresse',
  importPlanSupportEmail: 'contact@territoiresentransitions.fr',
  importPlanSupportPriseEnCharge:
    'Notre équipe se chargera de l’importer pour vous sur la plateforme.',
  importPlanIaDescription:
    'Nous reprenons de votre fichier la structure de votre plan et ses actions : axes, sous-axes, titres, descriptions, statuts, pilotes, dates, objectifs…',
  importPlanIaChoixTitre: "Importer un plan avec l'IA",
  importPlanIaTypesCompatiblesSousTitre: (
    profiles: readonly AiPlanImportProfile[]
  ) => {
    if (!profiles.includes(AiPlanImportProfileEnum.GENERIC)) {
      return `depuis un fichier, pour ${formatImportProfiles(profiles)}`;
    }
    const unavailable = aiPlanImportProfileValues.filter(
      (profile) => !profiles.includes(profile)
    );
    return unavailable.length
      ? `depuis un fichier, sauf pour les plans ${formatImportProfiles(
          unavailable
        )}`
      : 'depuis un fichier, pour tous les types de plan';
  },
  importPlanIaEtapeReperage: 'Repérage des actions',
  importPlanIaContact:
    'Un résultat qui ne correspond pas à votre fichier ? Écrivez-nous via le live chat avec votre fichier et quelques mots de contexte.',
  importPlanIaFormatsAcceptes:
    'PDF, Word (.docx), Excel (.xlsx) ou CSV, 25 Mo maximum',
  importElectrificationFormat: `Annexe 3 de la convention signée, ${ElectrificationImportFormatRules.label}`,
  importElectrificationFormatErreur: `Utilisez le document de votre convention au format ${ElectrificationImportFormatRules.label}.`,
  importElectrificationDescription:
    'Importez l’annexe 3 remplie de votre convention Électrification. Le plan sera créé après validation du document. Les sous-actions sont conservées et les actions référencées par un lien TeT sont rattachées sans modifier leurs données. Les budgets et financements ne sont pas importés.',
  importPlanIaProfilIndisponible:
    "L'import de ce type de plan n'est pas disponible pour votre collectivité ou avec vos droits actuels.",
  importPlanIaIndisponible:
    "L'import IA n'est pas disponible pour votre collectivité avec vos droits actuels.",
  importPlanIaTypesAutorises: (profiles: readonly AiPlanImportProfile[]) =>
    `L'import IA est disponible pour les plans ${formatImportProfiles(
      profiles
    )}. Sélectionnez un type disponible pour continuer.`,
  importPlanIaFichierSuggere:
    "Programme d'actions déposé à l'étape Documents, pré-sélectionné pour vous.",
  importPlanIaFichierSuggereChargement:
    "Récupération du programme d'actions déposé…",
  importPlanIaRetirerFichier: 'Retirer',
  importPlanIaTypeVerrouille:
    "Un plan lié au programme d'actions du PCAET est nécessairement de ce type.",
  importPlanIaPlanImporte: 'Plan importé',
  importPlanIaEnCoursCourt: 'Import en cours',
  importPlanIaEnCours:
    "La création se fait en arrière-plan : vous pouvez fermer cette fenêtre et continuer à naviguer. Vous recevrez un email à la fin de l'import, qu'il ait réussi ou échoué.",

  importPlanIaEtapeSecteurs:
    'Identification des secteurs et des effets attendus',
  importPlanIaEtapeEffetsAttendus: 'Identification des effets attendus',
  importPlanIaEtapesTitre: "Étapes de l'import",
  importPlanIaEtapesSimplifiees: {
    lecture: 'Lecture du document',
    structure: 'Détection des axes et sous-axes',
    actions: 'Création des actions',
    secteurs: 'Attribution des secteurs réglementaires',
  },
  importPlanIaEtapeSimplifieeEffetsAttendus:
    'Identification des effets attendus',
  importPlanIaEtapeTerminee: 'terminée',
  importPlanIaEtapeEnCours: 'en cours',
  importPlanIaEtapeEnAttente: 'en attente',
  importPlanIaEtapeEnEchec: 'en échec',
  importPlanIaEtapeIgnoree: 'non nécessaire',
  importPlanIaEchecCourt: "Échec de l'import",
  importPlanIaHistorique: 'Historique des imports',
  importPlanIaNavigation: 'Navigation des imports de plans',
  importPlanIaDetails: 'Détails de l’import',
  importPlanIaHistoriqueVide: 'Aucun import pour cette collectivité.',
  importPlanIaHistoriqueErreur: 'Impossible de charger les imports.',
  importPlanIaVoirPlus: 'Voir les imports précédents',
  importPlanIaSansNom: 'Import sans nom',
  importPlanIaEnAttente: 'Import en attente',
  importPlanIaTermine: 'Import terminé',
  importPlanIaNouveau: 'Nouvel import',
  importPlanIaOuvrirPlan: 'Ouvrir le plan',
  importPlanIaRapport: 'Compte rendu de l’import',
  importPlanIaVoirRapport: 'Voir le compte rendu',
  importPlanIaConsulterRapport:
    "Consultez le compte rendu pour retrouver le détail de l'import.",
  importPlanIaRapportSansRemarque: 'Aucune remarque signalée.',
  importPlanIaDocumentErreur: 'Erreur',
  importPlanIaConfigurationErreur: 'Erreur',
  importPlanIaAvertissementRapport: 'Avertissement',
  importPlanIaAvertissementsAConsulter: plural({
    one: 'avertissement à vérifier',
    other: 'avertissements à vérifier',
  }),
  importPlanIaRemarquePosition: ({
    position,
    total,
  }: {
    position: number;
    total: number;
  }) => `Point ${position} sur ${total}`,
  importPlanIaErreursDetectees: plural({
    one: 'erreur détectée pendant cet import.',
    other: 'erreurs détectées pendant cet import.',
  }),
  importPlanIaContacterSupport: 'Contacter le support',
  importPlanIaDocumentErreurHint:
    'Corrigez votre document puis relancez l’import.',
  importPlanIaConfigurationErreurHint:
    "Contactez le support avec votre document et ce compte rendu. Notre équipe vérifiera le catalogue ; vous pourrez ensuite relancer l'import avec le même document.",
  importPlanIaErreurTechniqueHint:
    'Réessayez avec le même document. Si le problème persiste, contactez le support avec votre document et ce compte rendu.',
  importPlanIaEtapeCreation: 'Création du plan',
  importPlanIaDonneesConservees: 'Données existantes conservées',
  importPlanIaSuiviIndisponible:
    'Cet import est introuvable ou vous n’y avez pas accès.',
  importPlanIaSuiviErreur: 'Impossible de charger le suivi de cet import.',
  importPlanIaPlanIndisponible: 'Aucun plan n’est associé à cet import.',
  importPlanIaReprendre: "Reprendre l'import",
  importPlanIaRepriseLancee: 'Import repris depuis sa dernière étape terminée',
  importPlanIaEchecDescription:
    "L'import de ce plan a échoué : supprimez-le, puis relancez l'import.",
  importPlanIaEnCoursDescription:
    "Ce plan est en cours d'import : il sera accessible une fois l'import terminé.",
  importPlanIaSupprimerPlanEchoue: 'Supprimer',
  importPlanIaDejaImporteTitre: 'Ce fichier a déjà été importé',
  importPlanIaDejaImporteDescription: ({
    date,
    planNom,
  }: {
    date: string;
    planNom: string;
  }) =>
    `Il a été importé le ${date} dans le plan « ${planNom} », toujours présent. Relancer l'import créera un second plan.`,
  importPlanIaRelancerQuandMeme: "Relancer l'import quand même",
  importPlanIaTermineContenu: (content: ImportPlanContent): string =>
    `Votre plan compte ${formatImportPlanContent(content)}.`,
  importPlanIaEnAttenteReponse: 'Réponse attendue',
  importPlanIaDatesInversees:
    'Dans le document, la fin précède le début. Corrigez les dates ici ou complétez le calendrier plus tard.',
  importPlanIaReporterDates:
    'Importer cette action sans dates et compléter le calendrier plus tard',
  importPlanIaDateDebut: 'Date de début',
  importPlanIaDateFin: 'Date de fin',
  importPlanIaUnite: 'Quelle unité utilisez-vous pour cet indicateur ?',
  importPlanIaConfirmerCorrespondance:
    'Quel engagement du catalogue correspond à cette phrase ? Les objectifs seront repris sans conversion.',
  importPlanIaQuestionDocumentLu: ({ count }: { count: number }): string =>
    count > 1
      ? `Votre document est lu. ${count} précisions avant de créer le plan.`
      : 'Votre document est lu. Une précision avant de créer le plan.',
  importPlanIaQuestionPosition: ({
    position,
    total,
  }: {
    position: number;
    total: number;
  }): string => `Question ${position} sur ${total}`,
  importPlanIaQuestionTitre:
    "Dans votre document, qu'est-ce qui est une action ?",
  importPlanIaQuestionIntro:
    "Une action est ce que vous pilotez : elle a un pilote, un calendrier, un statut. Une sous-action en est une étape. Deux niveaux de votre document peuvent être l'action : choisissez celui que vous voulez suivre.",
  importPlanIaQuestionLegende:
    "Le niveau de votre document qui devient l'action",
  importPlanIaQuestionNiveauDocument: ({
    page,
    count,
  }: {
    page: number;
    count: number;
  }): string =>
    `Dans votre document, page ${page} · ${titreDeNiveau({
      count,
    })} de ce niveau`,
  importPlanIaQuestionDevient: 'devient',
  importPlanIaQuestionChoixPropose: 'Choix proposé',
  importPlanIaQuestionRaisonFiche:
    'votre document présente ses actions en fiches.',
  importPlanIaQuestionRaisonEtape:
    'votre document donne un pilote à chaque étape.',
  importPlanIaQuestionRaisonElement:
    'votre document énumère ses actions sous le titre qui les regroupe.',
  importPlanIaQuestionConsequenceFiche: (content: ImportPlanContent): string =>
    `Votre plan aura environ ${formatImportPlanContent(
      content
    )}. Chaque action garde le pilote et le calendrier de sa fiche.`,
  importPlanIaQuestionConsequenceEtape: (content: ImportPlanContent): string =>
    `Votre plan aura environ ${formatImportPlanContent(
      content
    )}. Le pilote et le calendrier que votre document donne une seule fois par fiche ne seront pas repris dans chaque action.`,
  importPlanIaQuestionConsequenceMesure: (content: ImportPlanContent): string =>
    `Votre plan aura environ ${formatImportPlanContent(
      content
    )}. Les éléments énumérés sous chaque titre en deviennent les sous-actions.`,
  importPlanIaQuestionConsequenceElement: (
    content: ImportPlanContent
  ): string =>
    `Votre plan aura environ ${formatImportPlanContent(
      content
    )}. Chaque élément énuméré devient une action, rangée sous le titre qui le regroupe.`,
  importPlanIaQuestionContinuer: "Continuer l'import",
  importPlanIaQuestionDelai:
    "Sans réponse sous 7 jours, l'import s'arrête et vous pourrez le relancer.",
  importPlanIaQuestionReponseEnregistree:
    "Réponse enregistrée, l'import reprend",
  importPlanIaQuestionAttenteDescription:
    "L'import de ce plan attend votre réponse avant de créer les actions.",
  importPlanIaQuestionRepondre: 'Répondre',
  importPlanIaQuestionThemesTitre:
    'Vos fiches sont rangées sous des thèmes proches : faut-il les réunir ?',
  importPlanIaQuestionThemesIntro:
    'Une page de synthèse de votre document réunit plusieurs des thèmes écrits au-dessus des fiches. Les axes de votre plan peuvent suivre la synthèse ou les fiches.',
  importPlanIaQuestionThemesSynthese: ({
    page,
    count,
  }: {
    page: number;
    count: number;
  }): string => `Page ${page} · la synthèse réunit ${count} thèmes sous`,
  importPlanIaQuestionThemesVariante: ({
    fiches,
    page,
  }: {
    fiches: number;
    page: number;
  }): string =>
    `${fiches} ${fiches > 1 ? 'fiches' : 'fiche'}, par exemple page ${page} :`,
  importPlanIaQuestionThemesRegrouper: 'Un axe par thème de la synthèse',
  importPlanIaQuestionThemesSeparer:
    'Un axe pour chaque thème écrit sur les fiches',
  importPlanIaQuestionThemesRaisonRegrouper:
    'la synthèse de votre document présente ainsi votre plan.',
  importPlanIaQuestionThemesConsequenceRegrouper: ({
    themes,
    axes,
  }: {
    themes: number;
    axes: number;
  }): string =>
    `Les ${themes} thèmes concernés deviennent ${axes} ${
      axes > 1 ? 'axes' : 'axe'
    }, sous les libellés de la synthèse.`,
  importPlanIaQuestionThemesConsequenceSeparer: ({
    themes,
  }: {
    themes: number;
  }): string =>
    `Les ${themes} thèmes concernés restent ${themes} axes distincts, sous les libellés des fiches.`,
  importPlanIaQuestionStructureTitre:
    'Dans votre document, quels sont les axes ?',
  importPlanIaQuestionStructureIntro:
    'Un axe réunit plusieurs actions, parfois rangées en sous-axes. Dans votre document, les numéros des actions ne correspondent pas aux titres placés au-dessus d’elles : dites-nous lesquels suivre.',
  importPlanIaQuestionStructureNumeros: 'Suivre les numéros des actions',
  importPlanIaQuestionStructureTitres: 'Suivre les titres du document',
  importPlanIaQuestionStructureRaisonNumeros:
    'les numéros rangent les actions de façon plus cohérente que les titres.',
  importPlanIaQuestionStructureConsequence: ({
    axes,
    sousAxes,
    actions,
  }: {
    axes: number;
    sousAxes: number;
    actions: number;
  }): string =>
    `Votre plan aura environ ${formatImportPlanContent({
      axes,
      sousAxes,
      actions,
      sousActions: 0,
    })}.`,
  importPlanIaQuestionActionsSansFicheTitre:
    'Faut-il créer les actions listées sans fiche ?',
  importPlanIaQuestionActionsSansFicheIntro: ({
    pages,
    listed,
    withFiche,
  }: {
    pages: number[];
    listed: number;
    withFiche: number;
  }): string =>
    `Le tableau récapitulatif (${formatPages(
      pages
    )}) liste ${listed} actions, mais ${
      withFiche > 1
        ? `seules ${withFiche} ont une fiche détaillée`
        : `${withFiche} seule a une fiche détaillée`
    }.`,
  importPlanIaQuestionActionsSansFicheExemple: ({
    page,
  }: {
    page: number;
  }): string => `Une action sans fiche, page ${page}`,
  importPlanIaQuestionActionsSansFicheToutes: ({
    listed,
  }: {
    listed: number;
  }): string => `Oui, les ${listed} actions`,
  importPlanIaQuestionActionsSansFicheAvecFiche: ({
    withFiche,
  }: {
    withFiche: number;
  }): string =>
    withFiche > 1
      ? `Non, seulement les ${withFiche} qui ont une fiche`
      : 'Non, seulement celle qui a une fiche',
  importPlanIaQuestionActionsSansFicheRaisonToutes:
    'votre tableau les présente comme des actions du plan.',
  importPlanIaQuestionActionsSansFicheConsequenceToutes: ({
    listed,
    withoutFiche,
  }: {
    listed: number;
    withoutFiche: number;
  }): string =>
    `${listed} actions seront créées, dont ${withoutFiche} avec leur seul titre, à compléter.`,
  importPlanIaQuestionActionsSansFicheConsequenceAvecFiche: ({
    withFiche,
    withoutFiche,
  }: {
    withFiche: number;
    withoutFiche: number;
  }): string =>
    `${withFiche} ${
      withFiche > 1 ? 'actions seront créées' : 'action sera créée'
    } ; les ${withoutFiche} autres ne seront pas reprises.`,
  importPlanIaAbandonTitre: "L'IA a préféré ne pas créer ce plan",
  importPlanIaAbandonProbleme: {
    'aucune-action':
      "Elle n'a trouvé aucune action dans ce document et préfère s'arrêter plutôt que d'en inventer.",
    'texte-illisible':
      "Elle ne parvient pas à lire assez de texte dans ce document et préfère s'arrêter plutôt que de deviner.",
    'plusieurs-plans':
      "Ce document semble réunir plusieurs plans d'actions distincts : elle préfère s'arrêter plutôt que de les mélanger en un seul plan.",
    'grilles-concurrentes':
      "Ce document range ses actions selon plusieurs découpages en axes, sans dire lequel est celui du plan : elle préfère s'arrêter plutôt que d'en choisir un au hasard.",
  },
  importPlanIaAbandonPagesIllisibles: ({
    unreadablePages,
    pageCount,
  }: {
    unreadablePages: number;
    pageCount: number;
  }): string =>
    `${unreadablePages} pages sur ${pageCount} n'ont pas de texte exploitable.`,
  importPlanIaAbandonAucunPlan:
    "Aucun plan n'a été créé : vous pouvez relancer l'import.",
  importPlanIaAbandonExplication: "Ce que précise l'IA",
  importPlanIaAbandonPreuves: "Ce que l'IA a relevé dans votre document",
  importPlanIaAbandonPreuvePage: ({ page }: { page: number }): string =>
    `Page ${page}`,
  importPlanIaAbandonQuoiFaire: 'Que faire ?',
  importPlanIaAbandonConseils: {
    'aucune-action': [
      "Vérifiez que le document contient bien le plan d'actions : des fiches actions ou un tableau qui liste les actions.",
      'Un diagnostic, une stratégie ou une évaluation environnementale ne suffisent pas : déposez le document qui détaille les actions.',
      "Si c'est bien ce document, contactez-nous : nous regarderons pourquoi ses actions n'ont pas été reconnues.",
    ],
    'texte-illisible': [
      'Exportez le document en PDF depuis votre traitement de texte plutôt que de le scanner.',
      'Vérifiez que le texte du PDF se sélectionne : sinon, ses pages sont des images.',
      'À défaut, contactez-nous avec le document.',
    ],
    'plusieurs-plans': [
      'Importez chaque plan séparément, dans un fichier qui ne contient que ses pages.',
      "Si votre document ne contient en réalité qu'un seul plan, contactez-nous.",
    ],
    'grilles-concurrentes': [
      'Déposez une version qui ne garde que le découpage du plan, par exemple sans le tableau de correspondance.',
      'Si vous hésitez, contactez-nous avec le document.',
    ],
  },
  importPlanIaAbandonRelancer: 'Relancer avec un autre document',
  importPlanIaAbandonCourt: "Arrêté par l'IA",
  importPlanIaAbandonVoirPourquoi: 'Voir pourquoi',
  planImporteSupportQuestion:
    'Le plan proposé ne vous convient pas ? Vous avez besoin d’aide ? Contactez-nous via le',
  planImporteSupportLien: 'support en ligne',
  planImporteSupportOuAdresse: '(ou à l’adresse',
  planImporteSupportFin: ').',
  planImporteBandeauTitre: ({ etapes }: { etapes: number }) =>
    etapes > 1
      ? `Plan généré par l’IA : ${etapes} points à vérifier`
      : "Plan généré par l'IA : relisez votre plan",
  planImporteEtapeStructureTitre: 'Vérifier la structure globale du plan',
  planImporteEtapeStructureDescription:
    'Vérifiez la structure globale de votre plan (axes et sous-axes), puis corrigez-la si besoin.',
  planImporteValider: 'Valider le plan',
  planImporteValide: 'Plan validé.',
  planRevenirALaDemarche: 'Revenir à la démarche',
  planImporteValidationErreur: 'La validation du plan a échoué',

  planOngletPilotage: 'Plan',
  planOngletSuivi: 'Progression',
  suiviPlanACeJour: 'à ce jour',
  planFiltreSuivi: 'Suivi',
  suiviPlanFiltresBloc: "Les filtres s'appliquent uniquement à cette section",
  suiviPlanThematiques: 'Thématiques',
  suiviPlanAxe: 'Axe',
  suiviPlanReinitialiserFiltres: 'Réinitialiser les filtres',
  suiviPlanExporterBloc: 'Exporter ce bloc (PNG ou Excel)',
  suiviPlanExporterExcel: 'Télécharger les données (Excel)',
  suiviPlanNbActions: plural({ one: 'action', other: 'actions' }),
  suiviPlanAvancementInfoPlan:
    'Moyenne de la progression de toutes les actions qui composent le plan, calculée à partir de leur statut et de leur jauge :',
  suiviPlanAvancementInfoAxe:
    "Moyenne de la progression de toutes les actions qui composent l'axe ou le sous-axe, calculée à partir de leur statut et de leur jauge :",
  suiviPlanAvancementInfoRegles: [
    { statut: 'Réalisé', valeur: ' = 100\u00a0%' },
    { statut: 'À venir', valeur: ' = 0\u00a0%' },
    {
      statut: 'Autres statuts',
      valeur: ' = valeur de la jauge (0\u00a0% si non renseignée).',
    },
  ],
  suiviPlanAvancementInfoExclusions:
    'Les actions abandonnées sont exclues. Les jauges peuvent être impactées par le fait que des actions soient récurrentes.',
  vueEnsembleTitre: "Vue d'ensemble",
  vueEnsembleAvancement: 'Progression du plan',
  vueEnsembleBaseCalcul: ({
    total,
    abandonnees,
  }: {
    total: number;
    abandonnees: number;
  }): string =>
    `Sur ${total - abandonnees} ${
      total - abandonnees > 1 ? 'actions' : 'action'
    }, hors ${abandonnees} ${abandonnees > 1 ? 'abandonnées' : 'abandonnée'}.`,
  vueEnsembleEnCoursSansAvancement: (count: number): string =>
    `${count} ${
      count > 1
        ? 'actions en cours sans progression renseignée, comptées'
        : 'action en cours sans progression renseignée, comptée'
    } à 0 %.`,
  vueEnsembleRepartitionParStatut: 'Répartition par statut',
  vueEnsembleTrancher: 'Trancher',
  vueEnsembleArbitrer: 'Arbitrer',
  vueEnsembleDebloquer: 'Débloquer',
  avancementParAxeTitre: 'Progression par axe',
  avancementParAxeRealisees: plural({ one: 'réalisée', other: 'réalisées' }),
  avancementParAxeAfficherSousAxes: 'Afficher les sous-axes',
  avancementParAxeMasquerSousAxes: 'Masquer les sous-axes',
  avancementParAxeVoirPlus: (count: number): string =>
    `Voir plus (${count} ${count > 1 ? 'axes' : 'axe'})`,
  avancementParAxeVoirMoins: 'Voir moins',
  avancementParAxeVideTitre: "Ce plan n'a pas encore d'axe",
  avancementParAxeVideDescription:
    'Organisez les actions du plan en axes pour suivre ici la progression de chacun.',
  avancementParAxeAucunAxeCorrespondant:
    'Aucun axe ne correspond à votre recherche.',
  evolutionStatutsTitre: 'Évolution des statuts sur la période',
  evolutionStatutsPeriodeTitre: ({
    debut,
    fin,
  }: {
    debut: string;
    fin: string | null;
  }): string => `${debut} → ${fin ?? "aujourd'hui"}`,
  evolutionStatutsPeriode: 'Période',
  evolutionStatutsDebutAnnee: "Depuis le début de l'année",
  evolutionStatutsDernierMois: 'Dernier mois',
  evolutionStatutsDerniersMois: (count: number): string =>
    `${count} derniers mois`,
  evolutionStatutsDernieresAnnees: (count: number): string =>
    `${count} dernières années`,
  evolutionStatutsDebutPlan: 'Depuis le début du plan',
  evolutionStatutsPersonnalisee: 'Période personnalisée',
  evolutionStatutsDu: 'Du',
  evolutionStatutsAu: 'Au',
  evolutionStatutsAujourdhui: "Aujourd'hui",
  evolutionStatutsStatutsAu: (date: string | null): string =>
    date ? `Statuts au ${date}` : "Statuts aujourd'hui",
  evolutionStatutsExistaient: (total: number): string =>
    `${total} ${
      total > 1 ? 'actions existaient' : 'action existait'
    } à cette date`,
  evolutionStatutsCreees: ({
    total,
    creees,
    date,
  }: {
    total: number;
    creees: number;
    date: string;
  }): string =>
    `${total} ${total > 1 ? 'actions' : 'action'} (+${creees} ${
      creees > 1 ? 'créées' : 'créée'
    } depuis le ${date})`,
  evolutionStatutsHistoriqueRamene:
    'Historique disponible depuis décembre 2023 : la comparaison part du 11/12/2023.',
  evolutionStatutsInclureActionsContinues:
    'Inclure les actions continues (qui se répètent tous les ans)',
  evolutionStatutsActionsContinuesInfo: (count: number): string =>
    `${count} ${
      count > 1 ? 'actions continues' : 'action continue'
    } dans le plan. Leur statut reste souvent « En cours » par nature : les exclure évite de fausser l'évolution.`,
  evolutionStatutsStatut: 'Statut',
  evolutionStatutsEvolution: 'Évolution',
  evolutionStatutsTotal: 'Total',
  evolutionStatutsPeriodeInvalide:
    'La date de début doit précéder la date de fin.',
  evolutionStatutsErreurChargement:
    "Impossible de charger l'évolution des statuts",
  indicateursObjectifsTitre: 'Indicateurs et objectifs',
  indicateursObjectifsHorizon: 'Horizon',
  indicateursObjectifsRecherche: 'Rechercher',
  indicateursObjectifsRechercheLabel: 'Rechercher un indicateur',
  indicateursObjectifsRechercheGroupe: 'Indicateurs',
  indicateursObjectifsFavori: 'Favori',
  indicateursObjectifsSourceReglementaire: 'Réglementaire',
  indicateursObjectifsSourcePlan: "Lié au plan d'action",
  indicateursObjectifsAfficher: 'Afficher',
  indicateursObjectifsAfficherTous: 'Tous',
  indicateursObjectifsAfficherReglementaires: 'Réglementaires',
  indicateursObjectifsAfficherPlan: "Liés au plan d'action",
  indicateursObjectifsDeplacer: "Déplacer l'indicateur",
  indicateursObjectifsResultatsCollectivite: 'Résultats de la collectivité',
  indicateursObjectifsRaccourcis: 'Raccourcis',
  indicateursObjectifsRaccourciEnRetard: 'En retard ou en recul',
  indicateursObjectifsRaccourciEnRetardDescription:
    'Ne tiennent pas le rythme vers l’objectif de l’horizon choisi',
  indicateursObjectifsRaccourciMesIndicateurs: 'Mes indicateurs',
  indicateursObjectifsRaccourciMesIndicateursDescription:
    'Indicateurs dont je suis pilote',
  indicateursObjectifsRaccourciMesActions: 'Liés à mes actions',
  indicateursObjectifsRaccourciMesActionsDescription:
    'Indicateurs des actions dont je suis pilote',
  indicateursObjectifsRaccourciObjectifAtteint: 'Objectif atteint',
  indicateursObjectifsRaccourciObjectifAtteintDescription:
    'Objectif atteint ou dépassé à l’horizon choisi',
  indicateursObjectifsRaccourciAMettreAJour: 'À mettre à jour',
  indicateursObjectifsRaccourciAMettreAJourDescription: (annee: number) =>
    `Aucun résultat depuis ${annee}`,
  indicateursObjectifsRaccourciSansObjectif: 'Sans objectif',
  indicateursObjectifsRaccourciSansObjectifDescription:
    'Aucun objectif chiffré saisi',
  indicateursObjectifsRaccourciFavoris: 'Favoris',
  indicateursObjectifsRaccourciFavorisDescription:
    'Indicateurs favoris de la collectivité',
  indicateursObjectifsResultatsDepot: 'Dépôt PCAET',
  indicateursObjectifsSurvolReference: 'Année de référence',
  indicateursObjectifsSurvolReferenceSource: (source: string): string =>
    `Année de référence (${source})`,
  indicateursObjectifsSurvolObjectif: 'Objectif',
  indicateursObjectifsDepotPcaet:
    'Résultat saisi dans le dépôt PCAET, prioritaire sur les autres sources pour cette année.',
  indicateursObjectifsOrdreErreur:
    "Impossible d'enregistrer l'ordre des indicateurs",
  indicateursObjectifsEnPeriode: (periode: string): string => `en ${periode}`,
  indicateursObjectifsOpenData: (source: string): string =>
    `Donnée open data issue de ${source}. Aucun résultat saisi par la collectivité pour cette année.`,
  indicateursObjectifsAucunResultat: 'Aucun résultat saisi',
  indicateursObjectifsSaisirResultat: 'Saisir un résultat',
  indicateursObjectifsSaisirObjectif: 'Saisir un objectif',
  indicateursObjectifsComparerSnbc: 'Comparer à la trajectoire SNBC',
  indicateursObjectifsSansObjectif: (horizon: number): string =>
    `Aucun objectif d'ici ${horizon}`,
  indicateursObjectifsObjectifAnnee: (annee: number): string =>
    `Objectif ${annee} :`,
  indicateursObjectifsEvolutionObjectif: (
    evolution: string,
    anneeDepart: number
  ): string => `soit ${evolution} par rapport à ${anneeDepart}`,
  indicateursObjectifsAvancement: "Chemin parcouru vers l'objectif",
  indicateursObjectifsObjectifCourt: (annee: number): string => `obj. ${annee}`,
  indicateursObjectifsAtteint: 'Objectif atteint',
  indicateursObjectifsEcheanceAtteinte: (annee: number): string =>
    `Objectif ${annee} atteint`,
  indicateursObjectifsEcheanceManquee: (
    annee: number,
    dernier: string,
    cible: string
  ): string => `Objectif ${annee} non atteint (${dernier} au lieu de ${cible})`,
  indicateursObjectifsAujourdhuiPart: (part: string): string =>
    `aujourd'hui · ${part}`,
  indicateursObjectifsTendanceBonneVoie: (annee: number): string =>
    `Au rythme actuel : objectif atteint en ${annee}`,
  indicateursObjectifsTendanceInsuffisante: (
    part: string,
    annee: number
  ): string => `Au rythme actuel : ${part} de l'objectif en ${annee}`,
  indicateursObjectifsTendanceEloigne: "La tendance s'éloigne de l'objectif",
  indicateursObjectifsTendanceIndisponible:
    'Pas assez de résultats pour estimer une tendance',
  indicateursObjectifsTendanceDetail: (
    debut: number,
    fin: number,
    rythme: string
  ): string => `Tendance ${debut}-${fin} : ${rythme}/an`,
  indicateursObjectifsTendancePoint: 'pt',
  indicateursObjectifsInfobulleFait: (part: string): string =>
    `Fait aujourd'hui : ${part}`,
  indicateursObjectifsInfobulleProjete: (annee: number, part: string): string =>
    `Ajouté au rythme actuel d'ici ${annee} : ${part}`,
  indicateursObjectifsInfobulleRestant: (annee: number, part: string): string =>
    `Restant pour l'objectif ${annee} : ${part}`,
  indicateursObjectifsTendanceFormule: (annees: number): string =>
    `La tendance prolonge jusqu'à l'année d'objectif la variation moyenne annuelle des ${annees} dernières années. Le pourcentage indique la part du chemin vers l'objectif parcourue à ce rythme.`,
  indicateursObjectifsSurvolTendance: 'Au rythme actuel',
  indicateursObjectifsAvisTitre: 'Votre avis sur cette présentation',
  indicateursObjectifsAvisUtile:
    'Cette présentation vous aide-t-elle à savoir si vos objectifs seront atteints ?',
  indicateursObjectifsAvisOui: 'Oui',
  indicateursObjectifsAvisNon: 'Non',
  indicateursObjectifsAvisNote: 'Est-elle facile à comprendre ?',
  indicateursObjectifsAvisNoteMin: 'Pas du tout',
  indicateursObjectifsAvisNoteMax: 'Très facile',
  indicateursObjectifsAvisCommentaire:
    "Qu'est-ce qui vous manque ou vous gêne ?",
  indicateursObjectifsAvisFacultatif: 'Facultatif',
  indicateursObjectifsAvisObligatoire: '(obligatoire)',
  indicateursObjectifsAvisEnvoyer: 'Envoyer',
  indicateursObjectifsAvisFermer: 'Fermer',
  indicateursObjectifsAvisMerci: 'Merci pour votre avis !',
  indicateursObjectifsVideTitre: 'Aucun indicateur lié à ce plan',
  indicateursObjectifsVideDescription:
    'Liez des indicateurs aux actions ou aux axes du plan pour suivre ici leurs résultats et leurs objectifs.',
  indicateursObjectifsAucunRecherche:
    'Aucun indicateur ne correspond à la recherche.',
  indicateursObjectifsVoirPlus: (count: number): string =>
    `Voir plus (${nbIndicateurs({ count })})`,
  indicateursObjectifsVoirMoins: 'Voir moins',
  indicateursObjectifsErreurChargement:
    'Impossible de charger les indicateurs du plan',
  faireAvancerLePlanTitre: 'Fiabiliser le suivi',
  faireAvancerLePlanDescription:
    'Certaines actions pourraient impacter négativement le suivi. Les traiter rend les chiffres ci-dessus fiables',
  faireAvancerLePlanNonExporte: "Non inclus dans l'export",
  faireAvancerLePlanVoirLesActions: 'Voir les actions',
  faireAvancerLePlanRenseignerAvancement: 'Renseigner la progression',
  renseignerAvancementSousTitre:
    "Actions « En cours » dont la jauge n'a jamais été renseignée",
  renseignerAvancementMiseAJour: (date: string): string =>
    `dernière mise à jour le ${date}`,
  renseignerAvancementAucuneAction: 'Aucune action à renseigner.',
  renseignerAvancementJauge: (titre: string): string =>
    `Progression de ${titre}`,
  faireAvancerLePlanEnCoursSansAvancement: (count: number): string =>
    `${
      count > 1 ? 'actions' : 'action'
    } « En cours » sans progression renseignée`,
  faireAvancerLePlanEnCoursSansAvancementInfo:
    'Une action « En cours » sans progression compte pour 0 % dans la progression du plan.',
  faireAvancerLePlanNonModifiees: (count: number): string =>
    `${count > 1 ? 'actions' : 'action'} sans mise à jour depuis plus d'un an`,
  faireAvancerLePlanNonModifieesInfo:
    "Elles n'ont peut-être plus un statut ou une progression à jour. Hors actions réalisées, abandonnées, en pause ou bloquées.",
  faireAvancerLePlanADecider: (count: number): string =>
    `${count > 1 ? 'actions' : 'action'} en retard, ${
      count > 1 ? 'bloquées' : 'bloquée'
    }, à discuter ou sans statut`,
  faireAvancerLePlanADeciderInfo:
    'Elles attendent une décision : trancher, replanifier ou débloquer.',
  faireAvancerLePlanSansPilote: (count: number): string =>
    `${count > 1 ? 'actions' : 'action'} sans personne pilote`,
  faireAvancerLePlanSansPiloteInfo:
    "Elles n'ont pas de responsable désigné pour les faire avancer.",
  suiviPlanModulesPersonnalises: 'Modules personnalisés',
  suiviPlanModulesPersonnalisesVide: 'Aucun module personnalisé',
  suiviPlanModulesPersonnalisesVideDescription:
    'Ajoutez un module pour suivre la répartition de vos actions selon le critère de votre choix.',
  moduleCountByNom: 'Nom du module :',
  moduleCountByNomPlaceholder: 'Ajouter un titre',
  moduleCountByCritere: 'Répartition des actions par :',
  moduleCountByCriterePlaceholder: 'Sélectionner une valeur',
  moduleCountByCritereInfo:
    'Ce paramètre vous permet de choisir l’affichage selon lequel votre graphique sera trié.',
  moduleCountByAjouter: 'Ajouter le module',
  moduleCountByModifier: 'Modifier le module',
  moduleCountByModifierLeFiltre: 'Modifier le filtre',
  moduleCountBySupprimer: 'Supprimer le module',
  moduleCountByConfirmerSuppression: (titre: string): string =>
    `Confirmer la suppression du module : ${titre}`,
  telechargerPlanPdf: 'Télécharger le plan (PDF)',
  exportPdfLimiteFiches: ({
    max,
    count,
  }: {
    max: number;
    count: number;
  }): string =>
    `L'export est limité à ${max} fiches. Vous en avez sélectionné ${count}.`,
  exportPdfPlanLimiteFiches: ({
    max,
    count,
  }: {
    max: number;
    count: number;
  }): string =>
    `L'export est limité à ${max} fiches. Ce plan en contient ${count}.`,
} as const;
