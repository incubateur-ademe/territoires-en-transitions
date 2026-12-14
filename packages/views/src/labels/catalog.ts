import type {
  DemarcheDocumentEtape,
  DemarcheType,
  PCAET_DIAGNOSTIC_INDICATEURS,
} from '@tet/domain/demarches';
import { plural } from '@tet/ui/labels/plural';

type PcaetDiagnosticIndicateurCode =
  (typeof PCAET_DIAGNOSTIC_INDICATEURS)[number]['code'];

export type DemarcheTypeLabels = {
  nom: string;
  complement: string;
  possessif: string;
};

const demarcheVulnerabiliteSousThematiqueMot = plural({
  one: 'sous-thématique',
  other: 'sous-thématiques',
});

export const viewsLabels = {
  mutationError: "Erreur lors de l'enregistrement",
  indicateurValeursGrille: 'Valeurs des indicateurs',
  indicateurAnneeReferenceAbbreviation: 'réf.',
  indicateurAnneeReferenceChamp: 'Année de référence',
  indicateurAnneeReferencePlaceholder: 'année de référence',
  indicateurValeurRequise: 'Requis',
  pcaetDiagnosticIndicateurValeurRequiseAide:
    "Les champs marqués d'une étoile sont requis.",
  indicateurAnneeDejaPresente: 'Cette année est déjà affichée.',
  indicateurAnneeReferenceInvalide: (min: number, max: number): string =>
    `Saisissez une année entre ${min} et ${max}.`,
  /**
   * Libellés propres à chaque type de démarche. Les vues partagées (stepper,
   * documents…) les interpolent au lieu d'écrire « PCAET » en dur : ajouter un
   * type de démarche suffit à les faire fonctionner.
   */
  demarcheTypeLabels: {
    pcaet: {
      /** Nom court, employé seul : « PCAET ». */
      nom: 'PCAET',
      /** Complément de nom : « du PCAET », « de la labellisation »… */
      complement: 'du PCAET',
      /** Nature du dossier : « votre PCAET », « votre labellisation ». */
      possessif: 'votre PCAET',
    },
  } satisfies Record<DemarcheType, DemarcheTypeLabels>,
  demarcheVulnerabiliteThematiques: 'Thématiques',
  demarcheVulnerabiliteDiagMaintenant: 'Vulnérabilité actuelle',
  demarcheVulnerabiliteDiag2050: 'Vulnérabilité 2050',
  demarcheVulnerabiliteDiag2100: 'Vulnérabilité 2100',
  demarcheVulnerabiliteObjectifs2050: 'Objectifs 2050',
  demarcheVulnerabiliteObjectifs2100: 'Objectifs 2100',
  /** Aide affichée en infobulle sur les deux colonnes d'objectifs. */
  demarcheVulnerabiliteObjectifsAide:
    'Ex. : « Réduire de 25 % la consommation d’eau potable en période de tension ». Une phrase concrète, si possible mesurable.',
  demarcheVulnerabiliteObjectifs: 'Saisir vos objectifs',
  /** Affordance des cellules de niveau vides, atténuée au repos. */
  demarcheVulnerabiliteAjouterNiveau: '+ niveau',
  demarcheVulnerabiliteNiveauNonRenseigne: 'non renseigné',
  demarcheVulnerabiliteTableauAriaLabel:
    'Niveaux de vulnérabilité du territoire par thématique',
  /** Nom accessible d'une cellule de niveau : sans lui, 48 cellules homonymes. */
  demarcheVulnerabiliteCelluleNiveau: ({
    thematique,
    horizon,
    niveau,
    isRequis,
  }: {
    thematique: string;
    horizon: string;
    niveau: string;
    isRequis: boolean;
  }) => `${thematique}, ${horizon} : ${niveau}${isRequis ? ', requis' : ''}`,
  demarcheVulnerabiliteCelluleObjectifs: ({
    thematique,
    horizon,
    renseigne,
    isRequis,
  }: {
    thematique: string;
    horizon: string;
    renseigne: boolean;
    isRequis: boolean;
  }) =>
    `${thematique}, objectifs ${horizon} : ${
      renseigne ? 'renseignés' : 'non renseignés'
    }${isRequis ? ', requis' : ''}`,
  demarcheVulnerabiliteRequisLegende:
    'Les cellules marquées d’une étoile sont requises : les trois niveaux de chaque thématique du socle, et un objectif sur chaque horizon où le territoire est concerné.',
  demarcheVulnerabiliteCelluleThematique: ({ label }: { label: string }) =>
    `Renommer la thématique ${label}`,
  demarcheVulnerabiliteAjouterThematique: 'Ajouter une thématique',
  demarcheVulnerabiliteNomThematique: 'Nom de la thématique',
  demarcheVulnerabiliteAjouterSousThematique: 'Ajouter une sous-thématique',
  demarcheVulnerabiliteAjouterSousThematiqueNomme: ({
    parent,
  }: {
    parent: string;
  }) => `Ajouter une sous-thématique à ${parent}`,
  demarcheVulnerabiliteNomSousThematique: 'Nom de la sous-thématique',
  /**
   * Situe une sous-thématique pour le lecteur d'écran : les traits
   * d'arborescence sont décoratifs, il ne les voit pas.
   */
  demarcheVulnerabiliteSousThematiqueDe: ({ parent }: { parent: string }) =>
    `sous-thématique de ${parent}`,
  demarcheVulnerabiliteReplierThematique: ({ label }: { label: string }) =>
    `Replier les sous-thématiques de ${label}`,
  demarcheVulnerabiliteDeplierThematique: ({
    label,
    enfants,
  }: {
    label: string;
    enfants: number;
  }) =>
    `Déplier les ${enfants} ${demarcheVulnerabiliteSousThematiqueMot({
      count: enfants,
      withoutCount: true,
    })} de ${label}`,
  demarcheVulnerabiliteSupprimerThematique: 'Supprimer cette thématique',
  demarcheVulnerabiliteSupprimerThematiqueNomme: ({
    label,
  }: {
    label: string;
  }) => `Supprimer la thématique ${label}`,
  demarcheVulnerabiliteSupprimerThematiqueTitre: 'Retirer cette thématique ?',
  demarcheVulnerabiliteSupprimerThematiqueDescription: ({
    label,
    enfants,
  }: {
    label: string;
    /** Sous-thématiques emportées avec elle, à annoncer avant le retrait. */
    enfants: number;
  }) =>
    `« ${label} » sera retirée de cette démarche${
      enfants > 0
        ? ` avec ses ${enfants} ${demarcheVulnerabiliteSousThematiqueMot({
            count: enfants,
            withoutCount: true,
          })}`
        : ''
    }, avec les niveaux et objectifs qui y ont été saisis.`,
  demarcheVulnerabiliteSupprimerThematiqueConfirmer: 'Retirer',
  demarcheVulnerabiliteThematiqueDejaExistant:
    'Une thématique porte déjà ce nom dans cette démarche',
  demarcheVulnerabiliteDescription:
    'Évaluez le niveau de vulnérabilité du territoire pour chaque thématique, aux horizons actuel, 2050 et 2100, puis décrivez les objectifs associés.',
  demarcheDiagnosticIndicateurDescriptions: {
    emissions_ges:
      'Renseigner les émissions de gaz à effet de serre de votre territoire, issues de votre diagnostic, et vos objectifs de réduction des émissions de gaz à effet de serre aux différents horizons, issus de votre stratégie.',
    polluants_atmospheriques:
      'Renseigner les émissions de polluants atmosphériques de votre territoire, issues de votre diagnostic, et vos objectifs de réduction des émissions de polluants atmosphériques aux différents horizons, issus de votre stratégie.',
    sequestration:
      'Renseigner la séquestration nette de dioxyde de carbone de votre territoire, issue de votre diagnostic, et vos objectifs de stockage carbone, issus de votre stratégie.',
    consommation_energetique:
      'Renseigner la consommation énergétique finale de votre territoire et vos objectifs de réduction de consommation d’énergie finale aux différents horizons.',
    enr: 'Renseigner l’état de la production d’énergies renouvelables de votre territoire et vos objectifs de production et de consommation des énergies renouvelables.',
  } satisfies Record<PcaetDiagnosticIndicateurCode, string>,
  /** Complétude d'une étape du dépôt, rendue par `DemarcheCompletionBadge`. */
  demarcheCompletionComplete: 'Complété',
  demarcheCompletionAComplete: 'À compléter',
  demarcheCompletionOptionnel: 'Optionnel',
  demarcheDiagnosticErreurChargement: 'Impossible de charger le diagnostic',
  demarcheDocumentsBadgeObligatoire: 'Obligatoire',
  demarcheDocumentsBadgeOptionnel: 'Optionnel',
  demarcheDocumentsRemplacerDocument: 'Remplacer le document',
  /** Reprise d'une pièce transmise : on met à jour, on ne remplace pas. */
  demarcheDocumentsMettreAJourDocument: 'Mettre à jour',
  demarcheDocumentsTelechargerVersionOriginale:
    'Télécharger la version originale',
  demarcheDocumentsTeleverser: 'Déposer un document',
  demarcheDocumentsDeposerFichierDedie: 'Déposer un fichier dédié',
  demarcheDocumentsCouvertPar: ({ nom }: { nom: string }) =>
    `Couvert par « ${nom} »`,
  demarcheDocumentsInclusDans: ({ nom }: { nom: string }) =>
    `Inclus dans « ${nom} »`,
  /** « Inclus dans « A », « B » et/ou « C » » : la pièce peut être répartie entre plusieurs documents. */
  demarcheDocumentsInclusDansListe: ({ noms }: { noms: string[] }) => {
    const cites = noms.map((nom) => `« ${nom} »`);
    return cites.length > 1
      ? `Inclus dans ${cites.slice(0, -1).join(', ')} et/ou ${cites.at(-1)}`
      : `Inclus dans ${cites.join('')}`;
  },
  demarcheDocumentsCaption: ({
    type,
    etape,
    section,
  }: {
    type: DemarcheTypeLabels;
    etape: DemarcheDocumentEtape;
    section?: 'adoption' | 'dossier-transmis';
  }) =>
    section === 'adoption'
      ? `Pièces de l’adoption du ${type.nom}`
      : section === 'dossier-transmis'
      ? `Pièces du dossier ${type.nom} soumis aux avis`
      : etape === 'amont'
      ? `Dépôt des pièces du dossier ${type.nom}`
      : `Dépôt des pièces du dossier ${type.nom} attendues après les avis`,
  demarcheDocumentsAucunDepot: 'Aucun document déposé.',
  demarcheDocumentsColonneNom: 'Nom du document',
  demarcheDocumentsColonneType: 'Type',
  demarcheDocumentsColonneDocuments: 'Documents liés',
  demarcheDocumentsSupprimerDocument: 'Supprimer le document',
  demarcheDocumentsAdditionalAjouter: 'Ajouter un document',
  demarcheDocumentsAdditionalTitreLabel: 'Titre du document',
  demarcheDocumentsAdditionalTitrePlaceholder:
    'Ex : étude acoustique du territoire',
  demarcheDocumentsAdditionalSaisirNom: 'Saisissez un nom pour ce document',
  demarcheDocumentsAdditionalSansNom: 'Document sans nom',
  demarcheDocumentsAdditionalRenommer: 'Renommer le document',
  demarcheDocumentsAdditionalSupprimer: 'Supprimer le document',
  demarcheProgrammeNombreActions: plural({
    zero: 'Aucune action',
    one: 'action',
    other: 'actions',
  }),
  /**
   * Le plan s'ouvre dans un nouvel onglet : il appartient à la collectivité
   * déposante, y naviguer ferait sortir l'instructeur de son dossier.
   */
  demarchePlanContenuPlanLien: 'Consulter le plan',
  demarchePlanContenuPlanSansNom: 'Plan sans nom',
  /**
   * Nom du plan et son décompte sur une seule ligne : le `subtitle` de
   * l'accordéon passerait à la ligne (son `line-clamp-1` en fait un bloc), ce
   * qui désalignerait la flèche du titre.
   */
  demarchePlanContenuPlanTitre: ({
    nom,
    actions,
  }: {
    nom: string;
    actions: string;
  }) => `${nom} · ${actions}`,
  demarchePlanContenuAxeSansNom: 'Axe sans nom',
  demarchePlanContenuFicheSansTitre: 'Action sans titre',
  demarchePlanContenuPlanVide:
    'Ce plan ne contient encore aucun axe ni aucune action.',
  demarchePlanContenuAxeVide: 'Aucune action dans cet axe.',
  /**
   * Nom accessible de la bascule : le titre distingue les lignes entre elles, et
   * l’état n’y figure pas — la coche le dit déjà, et un nom qui changerait à
   * l’activation renommerait le contrôle sous l’utilisateur.
   */
  pcaetDiagnosticIndicateurApplicabiliteBascule: ({
    titre,
  }: {
    titre: string;
  }) => `Applicabilité : ${titre}`,
  pcaetDiagnosticIndicateurMarquerApplicable: 'Marquer comme applicable',
  pcaetDiagnosticIndicateurMarquerNonApplicable: 'Marquer comme non applicable',
  pcaetDiagnosticValeurNonApplicable: 'N/A',
  indicateurAjouterObjectif: 'Ajouter un objectif',
  indicateurAjouterDonnee: 'Ajouter une donnée',
  indicateurChampValeur: (type: string, periode: string) =>
    `${type} — ${periode}`,
  indicateurValeurAbsente: 'Non renseigné',
  indicateurTableDefilement: 'Défilement horizontal du tableau',
  indicateurResultat: plural({ one: 'résultat', other: 'résultats' }),
  indicateurObjectif: plural({ one: 'objectif', other: 'objectifs' }),
  indicateurAjouterResultat: 'Ajouter un résultat',
  fichierIndisponible: 'Fichier indisponible',
  fichierIndisponibleInfo:
    "Ce document est référencé mais son contenu est introuvable dans l'espace de stockage. Il ne peut pas être téléchargé.",
  champValeurInvalideErreur: 'Valeur invalide',
  ficheJauge: 'Progression',
  ficheJaugeNonRenseignee: '–\u00a0%',
  ficheCarteDates: ({
    debut,
    fin,
  }: {
    debut: string | null;
    fin: string | null;
  }): string | null => {
    if (debut && fin) return `${debut} → ${fin}`;
    if (fin) return `Jusqu’à ${fin}`;
    if (debut) return `Depuis ${debut}`;
    return null;
  },
  ficheCarteDatesTitre: 'Dates',
  ficheCartePilotes: 'Pilotes',
  ficheCarteModifieeLe: (date: string) => `Modifié le ${date}`,
} as const;
