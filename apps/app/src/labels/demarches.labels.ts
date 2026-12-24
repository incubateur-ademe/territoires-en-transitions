/**
 * Libellés du domaine démarches — dépôt et instruction PCAET compris.
 *
 * `catalog.ts` reste le seul point d'entrée public (`appLabels`) : il agrège ce
 * fichier, et les composants n'importent jamais d'ici directement.
 */
import {
  COLLECTIVITE_PCAET_OBLIGATION_LABELS,
  PCAET_AVIS_AU_TITRE_DE_LABELS,
  PCAET_STATUT_INSTRUCTION_LABELS,
  type DemarcheDocumentEtape,
  type DemarchePcaetGuardId,
  type DemarcheType,
  type PCAET_DIAGNOSTIC_INDICATEURS,
  type TypePorteurSupra,
} from '@tet/domain/demarches';
import { plural } from '@tet/ui/labels/plural';

type PcaetDiagnosticIndicateurCode =
  (typeof PCAET_DIAGNOSTIC_INDICATEURS)[number]['code'];

/** Libellés d'un type de démarche, interpolés par les vues partagées. */
export type DemarcheTypeLabels = {
  nom: string;
  complement: string;
  possessif: string;
};

const echeanceAvisJour = plural({ one: 'jour', other: 'jours' });
const epciVolontaire = plural({ one: 'volontaire', other: 'volontaires' });
const collectiviteCouverteSelectionnee = plural({
  one: 'sélectionnée',
  other: 'sélectionnées',
});

const demarcheVulnerabiliteSousThematiqueMot = plural({
  one: 'sous-thématique',
  other: 'sous-thématiques',
});

export const demarchesLabels = {
  /**
   * Quand le dossier ne vient au service que par un territoire qu'il ne préside
   * pas : l'EPCI déborde chez lui, l'avis revient au service du siège. Le dire
   * évite de chercher un bouton de dépôt qui n'apparaîtra pas.
   */
  contexteInstructionLectureSeule:
    'Ce dossier vous est communiqué pour information : il relève d’un territoire limitrophe, et l’avis revient au service dont il dépend.',

  contexteInstructionRetourDossier: 'Revenir à l’instruction',

  contexteInstructionRetour: 'Revenir à mes dossiers PCAET',

  /**
   * Les libellés des statuts du suivi d'instruction vivent dans le domaine
   * (`PCAET_STATUT_INSTRUCTION_LABELS`, `statutInstructionLabel`), partagés
   * avec le classeur multi-dépôts. Seul celui-ci sert aussi hors du suivi.
   */
  instructionStatutAucunDepot: PCAET_STATUT_INSTRUCTION_LABELS.aucun_depot,
  demarcheAvanceEtapeHorsPlateforme:
    'Réalisée hors plateforme : rien à y faire ici',
  demarcheCreerHorsPlateforme: 'PCAET déjà transmis pour avis hors plateforme',
  demarcheCreerHorsPlateformeDescription:
    'En activant ceci, vous arriverez directement à l’étape de finalisation de votre dépôt PCAET adopté. Les documents, les volets du diagnostic et le plan d’actions y restent à renseigner. Ce choix est définitif.',
  /**
   * La question n'est posée qu'aux collectivités ayant la compétence SCOT, et
   * la réponse est pré-remplie sur oui. La description doit donc dire ce qui
   * est déclaré : porter un SCoT ne veut pas dire y avoir fondu son PCAET, et
   * ce marqueur est lu par les services de l'État.
   */
  demarcheCreerScotAec: 'Votre PCAET est un SCoT-AEC',
  demarcheCreerScotAecDescription:
    'Cochez si votre SCoT tient lieu de PCAET : vous déposez un document unique valant Schéma de Cohérence Territoriale et Plan Climat-Air-Énergie Territorial. Laissez décoché si votre PCAET est un document distinct. Modifiable tant que votre dépôt n’est pas transmis pour avis.',
  demarcheScotAecBadge: 'SCoT-AEC',
  demarcheScotAecBadgeAbsent: 'PCAET seul',

  /**
   * Le vide d'un filtre trop étroit, à distinguer de celui d'un territoire sans
   * dossier : le premier se corrige, le second s'explique.
   */
  instructionListeAucunResultat: 'Aucun dossier ne correspond à ces filtres',

  instructionListeColonneRegion: 'Région',
  /** Abrégé comme le numéro qu'elle affiche. */
  instructionListeColonneDepartement: 'Dépt.',

  /**
   * Un dépôt qui n'a pas été transmis n'a pas d'échéance : elle se calcule à la
   * transmission. Le dire vaut mieux qu'un tiret, qui se lirait comme une
   * donnée manquante.
   */
  instructionListeSansEcheance: 'Pas encore d’échéance',

  /**
   * Une ligne sans dossier consultable, pour deux raisons qu'il ne faut pas
   * confondre : le dépôt est encore en chantier, ou il a bien été transmis mais
   * sans saisir ce service — le cas d'un dossier parti avant que le service
   * n'existe dans la plateforme. Dire « non transmis » du second serait faux.
   */
  instructionListeNonTransmis: 'Dossier non transmis',
  instructionListeNonSaisi: 'Non transmis à votre service',
  instructionListeNonSaisiAide:
    'Ce PCAET a été transmis pour avis avant que votre service n’en soit destinataire : vous ne pouvez pas l’ouvrir. Contactez le support pour y accéder.',

  /**
   * L'accueil d'un agent que son fournisseur d'identité vient de rattacher à
   * sa collectivité ou à son service : personne ne l'a invité, il n'a rien choisi, et rien ne lui
   * dirait où il est ni ce qu'il peut faire.
   *
   * « ProConnect » et jamais « MonCompteAdeme », même quand c'est ce dernier qui
   * a émis le jeton : côté utilisateur, la marque est ProConnect (décision
   * produit du 28/07/2026).
   *
   * Sans territoire, comme le reste de l'écran d'instruction : la modale sert
   * les cinq familles, dont les périmètres diffèrent — région, département, ou
   * aucun pour un service national.
   */
  accueilRattachementTitre: 'Bienvenue sur Territoires en Transitions',

  accueilRattachementService: ({ nom }: { nom: string }) =>
    `Votre compte a été automatiquement rattaché à ${nom} via ProConnect.`,

  accueilRattachementIntro:
    'Voici la page d’accueil de votre service : les dépôts PCAET qui vous concernent y seront listés dès leur transmission.',

  accueilRattachementConsulter:
    'Consulter les PCAET déposés et leurs échéances',

  /** Suit la famille : seules la DREAL et la région instruisent. */
  accueilRattachementSuivre: ({ deposeAvis }: { deposeAvis: boolean }) =>
    deposeAvis
      ? 'Suivre l’état d’instruction de chaque dossier'
      : 'Suivre l’avancement de chaque dossier',

  accueilRattachementVueEnsemble:
    'Avoir une vue d’ensemble de tous les PCAET de vos collectivités',

  accueilRattachementAction: 'Découvrir mon espace',

  /** Une collectivité n'instruit rien : l'accueil parle de son propre espace. */
  accueilRattachementCollectiviteIntro:
    'Vous pouvez dès à présent travailler dans l’espace de votre collectivité :',

  accueilRattachementCollectivitePlans:
    'Construire et suivre vos plans d’action',

  accueilRattachementCollectiviteIndicateurs:
    'Renseigner et suivre vos indicateurs',

  accueilRattachementCollectiviteReferentiels:
    'Évaluer votre politique avec les référentiels Climat Air Énergie et Économie circulaire',

  /** Le premier arrivé devient administrateur : il doit savoir qu'il ouvre la porte aux autres. */
  accueilRattachementAdmin:
    'Premier membre de cet espace, vous en êtes administrateur : c’est à vous d’y inviter vos collègues.',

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

  demarchePilotesLabel: 'Pilotes :',
  demarcheAccesDescription: ({ type }: { type: DemarcheTypeLabels }) =>
    `Ce plan est lié à une démarche ${type.nom} réglementaire.`,
  demarcheAcceder: ({ type }: { type: DemarcheTypeLabels }) =>
    `Accéder à la démarche ${type.nom}`,
  demarcheCreerTitre: ({ type }: { type: DemarcheTypeLabels }) =>
    `Commencer le dépôt ${type.complement}`,
  demarcheCreerCadreReglementaire:
    "Les collectivités devant mettre en œuvre un PCAET au titre de l'article L229-26 du code de l'environnement ont la possibilité de déposer leur projet de PCAET, et l'obligation de déposer leur plan climat-air-énergie territoriaux adopté dans cet espace.", // Cadre légal propre au PCAET : non paramétrable.
  demarcheCreerChampsObligatoiresLegende:
    'Les champs marqués d’un astérisque (*) sont obligatoires.',
  demarcheCreerPilotes: 'Pilotes *',
  demarcheCreerRechercherPilote: 'Rechercher un pilote…',
  demarcheCreerDateLancement: 'Date de lancement (délibération) *',
  demarcheCreerDateLancementRequise: 'La date de lancement est requise',
  demarcheCreerSoumettre: 'Commencer le dépôt',
  demarcheCreerPilotesRequis: 'Au moins un pilote est requis',
  /** Posé aux seuls Supra (PETR, pôle métropolitain, syndicat mixte). */
  demarcheCreerCollectivitesCouvertes: 'Collectivités couvertes par ce PCAET *',
  demarcheCreerCollectivitesCouvertesDescription:
    'Cochez les EPCI pour le compte desquels vous déposez ce PCAET. Ce choix est définitif.',
  demarcheCreerCollectivitesCouvertesToutSelectionner: 'Tout sélectionner',
  demarcheCreerCollectivitesCouvertesCompteur: ({
    selectionnees,
    total,
  }: {
    selectionnees: number;
    total: number;
  }) =>
    `${collectiviteCouverteSelectionnee({
      count: selectionnees,
    })} sur ${total}`,
  demarcheCreerCollectivitesCouvertesRequises:
    'Cochez au moins une collectivité couverte',
  /** La liste vient des relations BANATIC : un lien manquant se corrige par le support. */
  demarcheCreerCollectivitesCouvertesAucune:
    'Aucun EPCI membre de votre structure n’est connu de la plateforme. Contactez le support pour compléter la liste.',
  demarcheEpciCandidatEnCours: 'Dépôt en cours',
  /** Badge d'un dépôt de Supra dans la liste d'un EPCI qu'il couvre. */
  demarchePorteParType: {
    petr: 'Porté par un PETR',
    pole_metropolitain: 'Porté par un pôle métropolitain',
    syndicat_mixte: 'Porté par un syndicat mixte',
    syndicat_intercommunal: 'Porté par un syndicat intercommunal',
  } satisfies Record<TypePorteurSupra, string>,
  demarchePorteParAutreStructure: 'Porté par une autre structure',
  demarcheConsulter: 'Consulter',
  demarcheListePorteeParSupra: ({ porteur }: { porteur: string }) =>
    `Votre PCAET est porté par ${porteur} : vous le consultez en lecture seule, ses pilotes le font avancer.`,
  demarcheLectureSeulePorteePar: ({ porteur }: { porteur: string }) =>
    `Ce PCAET est porté par ${porteur} pour le compte des EPCI qu’il couvre. Vous le consultez en lecture seule.`,
  /** Raison pour laquelle un EPCI membre ne peut pas être coché. */
  demarcheEpciCandidatEngage: ({
    porteur,
    parLePorteur,
    dateDebut,
  }: {
    porteur: string | null;
    parLePorteur: boolean;
    dateDebut: string;
  }) =>
    parLePorteur
      ? `Déjà couvert par un autre de vos dépôts, en cours (commencé le ${dateDebut})`
      : porteur
      ? `Une démarche PCAET portée par ${porteur} est déjà en cours (commencée le ${dateDebut})`
      : `Une démarche PCAET est déjà en cours (commencée le ${dateDebut})`,
  demarcheCreationBloqueeTousEngages:
    'Tous les EPCI membres de votre structure sont déjà engagés dans une démarche PCAET en cours : un nouveau dépôt sera possible quand l’un d’eux sera libre.',
  demarcheCreationBloqueeCouverture: ({
    porteur,
    dateDebut,
  }: {
    porteur: string;
    dateDebut: string;
  }) =>
    `Votre PCAET est porté par ${porteur}, dont le dépôt est en cours depuis le ${dateDebut} : un nouveau dépôt sera possible une fois ce PCAET adopté ou archivé`,
  demarcheHeaderCouvre: 'Couvre',
  demarcheHeaderCouvreValeur: (nombre: number) => `${nombre} EPCI`,
  demarcheDetailDocumentsTitre: 'Ajouter les documents attendus',
  /** Même écran à l'aval, mais il y montre d'abord les avis reçus. */
  demarcheDetailAvisEtDocumentsTitre: 'Avis reçus et documents attendus',
  demarcheDetailDocumentsDescription: 'Déposer les pièces usuelles attendues.',
  /** Après la clôture de l'instruction : les avis sont là, le dossier se finalise. */
  demarcheDetailDocumentsAvalDescription:
    'Consultez les avis reçus et déposez ou mettez à jour les pièces réglementaires du dossier.',
  /** Une fois publié, le dossier se consulte : plus rien ne s'y dépose. */
  demarcheDetailDocumentsAdopteDescription:
    'Consultez les avis reçus et les pièces du PCAET adopté.',
  demarcheDocumentsAucunAvisTitre: 'Aucun avis reçu',
  demarcheDocumentsAucunAvisDescription:
    'Les instances consultatives n’ont rendu aucun avis sur cette plateforme. Elles ont pu le faire par un autre canal, ou le délai a pu s’écouler sans réponse.',
  demarcheDetailAdopteeTitre: 'Démarche adoptée',
  demarcheDetailAdopteeDescription:
    'Le dossier est adopté : il passe en lecture seule. Les actions et les indicateurs du plan restent modifiables pendant sa mise en œuvre.',
  demarcheContactsTitre: 'Contacts',
  demarcheContactsDescription:
    'Interlocuteurs désignés pour le suivi de votre démarche.',
  demarcheContactsAucunReferent: 'Aucun référent renseigné pour le moment.',
  demarcheContactsErreur:
    'Les contacts n’ont pas pu être chargés. Réessayez dans quelques instants.',
  demarcheContactsAucunOrganisme:
    'Aucun service de l’État ni conseil régional ne couvre encore votre territoire.',
  demarcheContactDrealSituation:
    'Dépôt réglementaire, vérification de conformité et suivi administratif de votre PCAET.',
  demarcheContactCrSituation:
    'Avis du conseil régional et questions liées à la politique climat-air-énergie régionale.',
  demarcheContactDdtSituation:
    'Accompagnement de proximité et lien avec les services de l’État dans le département.',
  referentsPcaetTitre: 'Référents PCAET',
  referentsPcaetMenuConfiguration: 'Configuration',
  referentsPcaetDescription:
    'Désignez, pour chaque DREAL, conseil régional et DDT, les interlocuteurs que verront les collectivités qui déposent leur PCAET.',
  referentsPcaetChoisirRegion: 'Choisir une région',
  referentsPcaetChoisirRegionAide:
    'Choisissez une région pour afficher sa DREAL, son conseil régional et ses DDT.',
  referentsPcaetSectionDreal: 'DREAL',
  referentsPcaetSectionRegion: 'Conseil régional',
  referentsPcaetSectionDdt: 'DDT',
  referentsPcaetAjouterMembre: 'Ajouter un membre',
  referentsPcaetAucunMembre: 'Aucun membre à ajouter',
  referentsPcaetAjouterContact: 'Ajouter un contact hors plateforme',
  referentsPcaetContactLibelle: 'Libellé',
  referentsPcaetContactEmail: 'Adresse e-mail',
  referentsPcaetAjoutSucces: 'Référent ajouté',
  referentsPcaetRetraitSucces: 'Référent retiré',
  referentsPcaetRetirerTitre: 'Retirer le référent',
  referentsPcaetRetirerDescription: ({
    nom,
    organisme,
  }: {
    nom: string;
    organisme: string;
  }) => `Retirer ${nom} des référents PCAET de ${organisme} ?`,
  demarcheAvanceTitre: 'Les étapes de votre démarche',
  demarcheAvancePanneauBouton: 'Étapes',
  demarcheAvanceSectionDocumentsDescription: ({
    type,
  }: {
    type: DemarcheTypeLabels;
  }) => `Déposer les documents relatifs à votre projet de ${type.nom}.`,
  demarcheAvanceSectionDocumentsAvalDescription: ({
    type,
  }: {
    type: DemarcheTypeLabels;
  }) => `Déposer les documents relatifs à ${type.possessif} adopté.`,
  demarcheAvanceSectionDiagnosticDescription:
    'Renseigner les données de votre diagnostic et les objectifs de votre stratégie.',
  demarcheAvanceSectionPlanDescription:
    "Rattachez ou créez un plan d'actions dans la plateforme.",
  // Titres des écrans diagnostic et programme d'actions quand ils ne se lisent
  // plus qu'en rappel : pendant la phase d'avis, et après la publication.
  demarcheAvanceRappelDiagnosticLabel: 'Rappel du diagnostic et des objectifs',
  demarcheAvanceRappelDiagnosticDescription:
    'Relisez le diagnostic et les objectifs tels qu’ils ont été transmis.',
  demarcheAvanceRappelPlanLabel: ({ type }: { type: DemarcheTypeLabels }) =>
    `Rappel du programme d’actions ${type.nom}`,
  demarcheAvanceRappelPlanDescription:
    'Relisez le programme d’actions rattaché à la démarche.',
  /** Titres des étapes lues en lecture seule, par un EPCI couvert. */
  demarcheLectureDiagnosticLabel: 'Diagnostic et objectifs',
  demarcheLectureDiagnosticDescription:
    'Les données du diagnostic et les objectifs de la stratégie territoriale renseignés par le porteur.',
  demarcheLecturePlanLabel: ({ type }: { type: DemarcheTypeLabels }) =>
    `Programme d’actions ${type.nom}`,
  demarcheRappelPlanAucun:
    'Aucun programme d’actions n’est rattaché à cette démarche.',
  demarcheRappelPlanErreur: 'Le programme d’actions n’a pas pu être chargé.',
  demarcheAvanceEtapeElaborationLabel: 'Élaboration',
  demarcheAvanceEtapeElaborationDescription:
    "Dépôt des données du projet de PCAET (diagnostic, objectifs de la stratégie, programme d’actions) et de ses différents documents, jusqu'à la transmission pour avis.",
  demarcheAvanceEtapeTransmisLabel: 'Transmission pour avis',
  demarcheAvanceEtapeTransmisDescription:
    'Consultations auprès du préfet de région.',
  demarcheAvanceEtapeTransmisInfo:
    'Vous recevrez l’avis de ces instructeurs directement sur cette plateforme ou hors plateforme (par exemple par email).',
  demarcheAvanceEtapeFinalisationLabel:
    'Prise en compte des avis et délibération',
  demarcheAvanceEtapeFinalisationDescription:
    'Consultez les avis rendus, déposez le mémoire de réponse et la délibération d’adoption, puis publiez votre démarche',
  demarcheAvanceEtapeFinalisationHorsPlateformeDescription:
    'Renseignez les documents, les volets du diagnostic et le plan d’actions, déposez la délibération d’adoption, puis publiez votre démarche.',
  demarcheAvanceEtapePublieLabel: 'Adoption, publication et mise en œuvre',
  demarcheAvanceEtapePublieDescription: ({
    type,
  }: {
    type: DemarcheTypeLabels;
  }) =>
    `${type.nom} en vigueur jusqu’à sa révision et l’adoption du suivant. Il est accessible au public. Pilotez vos actions et renseignez vos indicateurs durant les 6 ans de mise en œuvre.`,
  demarcheAvanceEtapeArchiveLabel: 'Archivage',
  demarcheAvanceEtapeArchiveDescription: ({
    type,
  }: {
    type: DemarcheTypeLabels;
  }) => `Remplacé par le ${type.nom} suivant, adopté depuis.`,
  demarcheAvanceNouvelleDemarche: 'Nouvelle démarche',
  demarcheAvanceValiderDepot: 'Valider le dépôt et transmettre pour avis',
  demarcheTransmettreConfirmationTitre:
    'Votre dépôt va être transmis pour avis',
  demarcheTransmettreConfirmationProcessus:
    "Votre dossier sera transmis aux instances consultatives pour qu'elles rendent leurs avis. Il sera figé pendant toute la durée de l'instruction : vous ne pourrez plus modifier le diagnostic ni les pièces déposées, jusqu'à la fin de celle-ci.",
  demarcheTransmettreConfirmationSuite:
    "Vous reprendrez la main à l'étape suivante, pour modifier au besoin les données et déposer votre PCAET adopté.",
  demarchePublierConfirmationTitre: 'Valider le dépôt final',
  demarchePublierConfirmationProcessus: ({
    type,
  }: {
    type: DemarcheTypeLabels;
  }) =>
    `Une fois validé, ${type.complement.replace(
      'du ',
      'le '
    )} sera automatiquement publié et consultable par le grand public sur la plateforme. Cette action ne peut pas être annulée après coup.`,
  demarchePublierDateAdoption: 'Date d’adoption *',
  demarchePublierDateAdoptionAide: ({
    type,
    ans,
  }: {
    type: DemarcheTypeLabels;
    ans: number;
  }) =>
    `Cette date sert de référence pour le suivi de la validité de ${type.possessif}, qui doit être renouvelé tous les ${ans} ans.`,
  demarchePublierDateAdoptionRequise: 'Renseignez la date d’adoption.',
  demarchePublierDateAdoptionFuture:
    'La date d’adoption ne peut pas être dans le futur.',
  demarchePublierConfirmer: 'Valider et publier',
  /**
   * Ce qui retient une transition, un message par guard du workflow : le
   * serveur dit lequel bloque, le front le traduit.
   */
  demarcheTransitionBlocage: {
    estPilote: 'Seul un pilote de la démarche peut réaliser cette action.',
    estSuperAdmin: 'Seul un super admin peut réaliser cette action.',
    dossierComplet:
      'Complétez les documents, le diagnostic et le programme d’actions pour valider le dépôt.',
    avisTousRendus:
      'Les instances consultatives n’ont pas encore rendu tous leurs avis.',
    delaiAvisEcoule:
      'Le délai légal de remise des avis n’est pas encore écoulé.',
    pcaetSuivantAdopte:
      'La démarche sera archivée à l’adoption du PCAET suivant.',
    documentsAvalComplets:
      'Complétez les pièces attendues après les avis (délibération d’adoption…) pour publier votre démarche.',
  } satisfies Record<DemarchePcaetGuardId, string>,
  demarcheAvanceTransmisEcheance: 'Date limite de dépôt de l’avis :',
  demarcheStepsNavPrevious: 'Étape précédente',
  demarcheStepsNavNext: 'Étape suivante',
  /** Étiquette du `<nav>` de la barre d'étapes, lue par les lecteurs d'écran. */
  demarcheStepsNavAriaLabel: 'Navigation entre les étapes du dépôt',
  /**
   */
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
  demarcheDiagnosticTitre:
    'Compléter les données du diagnostic et de la stratégie',
  demarcheDiagnosticDescription:
    'Compléter et consulter les données issues de votre diagnostic et les objectifs de votre stratégie territoriale.',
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
  demarcheDiagnosticSnbc3Titre: 'Fixez vos objectifs avec la SNBC 3',
  demarcheDiagnosticSnbc3Description:
    'La trajectoire SNBC 3 territorialisée de votre collectivité donne un repère pour fixer ou challenger vos objectifs 2030.',
  demarcheDiagnosticSnbc3Lien: 'Voir ma trajectoire SNBC 3',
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
  /**
   * Les trois blocs de l'écran de finalisation, dans l'ordre où la collectivité
   * les traite : ce qu'on lui a répondu, ce qu'il lui reste à déposer, ce
   * qu'elle peut reprendre. « Amont » et « aval » ne sont pas ses mots : les
   * titres nomment ce que contient chaque bloc.
   */
  demarcheDocumentsAvisRecusTitre: 'Avis reçus',
  demarcheDocumentsAdoptionTitre: 'Pièces de l’adoption',
  demarcheDocumentsAdoptionDescription:
    'Les pièces qui complètent le dossier après les avis, jusqu’à la délibération d’adoption.',
  demarcheDocumentsDossierTransmisTitre: 'Dossier soumis aux avis',
  demarcheDocumentsDossierTransmisDescription:
    'Mettez à jour les pièces que vous avez reprises pour tenir compte des avis. Les autres restent dans leur version transmise.',
  demarcheDocumentsDossierTransmisAdopteDescription:
    'Les pièces transmises pour avis, avec les mises à jour apportées ensuite.',
  demarcheDocumentsAucunDepot: 'Aucun document déposé.',
  demarcheDocumentsColonneNom: 'Nom du document',
  demarcheDocumentsColonneType: 'Type',
  demarcheDocumentsColonneDocuments: 'Documents liés',
  demarcheDocumentsSupprimerDocument: 'Supprimer le document',
  demarcheDocumentsModaleTitre: ({ type }: { type: DemarcheTypeLabels }) =>
    `Déposer un document du dossier ${type.nom}`,
  demarcheDocumentsErreurChargement: ({ type }: { type: DemarcheTypeLabels }) =>
    `Impossible de charger les pièces du dossier ${type.nom}`,
  demarcheDocumentsDeposeErreur: 'Échec du dépôt du document',
  demarcheDocumentsSuppressionErreur: 'Échec de la suppression du document',
  demarcheDocumentsCouvertureErreur:
    'Échec de la mise à jour de la couverture de la pièce',
  demarcheDocumentsAdditionalAjouter: 'Ajouter un document',
  demarcheDocumentsAdditionalTitreLabel: 'Titre du document',
  demarcheDocumentsAdditionalTitrePlaceholder:
    'Ex : étude acoustique du territoire',
  demarcheDocumentsAdditionalSaisirNom: 'Saisissez un nom pour ce document',
  demarcheDocumentsAdditionalRenommer: 'Renommer le document',
  demarcheDocumentsAdditionalSupprimer: 'Supprimer le document',
  demarcheDocumentsAdditionalCreationErreur: 'Échec de l’ajout du document',
  demarcheDocumentsAdditionalTitreErreur: 'Échec de l’enregistrement du titre',
  demarcheDocumentsAdditionalSuppressionErreur: 'Échec du retrait du document',
  demarcheProgrammeTitre: 'Associer ou créer le programme d’actions détaillé',
  demarcheProgrammeChargement:
    'Chargement des plans existants dans la plateforme…',
  demarcheProgrammeNoPlanIntro: ({
    typeLabel,
  }: {
    typeLabel: string;
  }): string =>
    `Aucun plan de type « ${typeLabel} » trouvé pour cette collectivité.`,
  demarcheProgrammeRattachementIntro:
    'Associer un plan existant pour le transmettre comme programme d’actions, ou créer un plan pour l’associer.',
  demarcheProgrammeDissocier: 'Dissocier',
  demarcheProgrammeLectureSeule:
    'Le programme d’actions n’est pas modifiable pendant la phase d’avis, ni après la publication.',
  demarcheProgrammePlanParDefaut: ({ id }: { id: number }): string =>
    `Plan #${id}`,
  demarcheProgrammeNomPlanImporte: ({
    annee,
    collectiviteNom,
  }: {
    annee: string | null;
    collectiviteNom: string;
  }): string =>
    annee
      ? `Plan d'actions - PCAET ${annee} - ${collectiviteNom}`
      : `Plan d'actions - PCAET - ${collectiviteNom}`,
  demarcheProgrammeLierCePlan: 'Associer ce plan',
  demarcheProgrammePlanDejaRattache: ({ titre }: { titre: string }): string =>
    `Déjà rattaché à la démarche « ${titre} »`,
  demarchePlanCree: 'Plan d’action créé',
  demarchePlanCreationErreur: 'Échec de la création du plan',
  demarcheProgrammeCreerPlan: 'Créer un plan',
  demarcheProgrammeImporterPlan: 'Importer un plan',
  demarcheProgrammeColonneNom: 'Nom du plan',
  demarcheProgrammeColonneNombreActions: 'Actions',
  demarcheProgrammeColonneActionsAFaire: 'Actions à faire',
  demarcheProgrammeGenereDepuisPdf: 'Généré depuis votre PDF',
  demarcheProgrammeAVerifierEtValider: 'À vérifier et valider',
  demarcheProgrammeSecteursARenseigner: plural({
    one: 'secteur à renseigner',
    other: 'secteurs à renseigner',
  }),
  demarcheProgrammeImportEnCoursLigne: 'Import en cours…',
  demarcheProgrammeAucuneActionAFaire: 'Aucune',
  demarcheProgrammeSansActionAFaire: '—',
  demarcheProgrammeVerifierEtCompleter: 'Vérifier et compléter',
  demarcheProgrammeCompleter: 'Compléter',
  demarcheProgrammeNombreActions: plural({
    zero: 'Aucune action',
    one: 'action',
    other: 'actions',
  }),
  demarcheProgrammeCreerNouveauPlanFromZero: 'Créer un plan manuellement',
  demarcheProgrammeDeposerTitre: 'Déposer le programme d’actions',
  demarcheProgrammeCreerPlanIa:
    'Créer mon plan pilotable à partir de ce PDF, grâce à l’IA',
  demarcheProgrammeCreerPlanIaAide:
    'Notre IA crée les axes, sous-axes et actions dans la plateforme : ce plan est nécessaire à l’étape « Renseigner le programme d’actions ». Elle peut se tromper : vous vérifierez la structure globale du plan avant de le valider. La création se fait en arrière-plan, vous pourrez continuer à naviguer.',
  demarcheProgrammeAjouterEtCreerPlan: 'Ajouter et créer le plan',
  demarcheProgrammeProposerTitre:
    'Programme d’actions déposé : créer votre plan pilotable ?',
  demarcheProgrammeProposerDescription:
    'Notre IA crée les axes, sous-axes et actions de votre programme. Elle peut se tromper : vous vérifierez la structure globale du plan avant de le valider. Ce plan est nécessaire à l’étape suivante, « Renseigner le programme d’actions ».',
  demarcheProgrammeImportPlusTard: 'Plus tard',
  demarcheProgrammeProposerCreer: 'Créer le plan',
  demarcheProgrammeCreationEnCours: ({ etape }: { etape: string }) =>
    `Création du plan en cours · ${etape}`,
  demarcheProgrammeCreationArrierePlan:
    'La création se fait en arrière-plan : vous pouvez continuer à naviguer sur la plateforme. Vous retrouverez votre plan pilotable, prêt à être relu, à l’étape « Renseigner le programme d’actions ».',
  demarcheProgrammePlanCree: ({ nom }: { nom: string }) =>
    `Plan « ${nom} » créé. Vous vérifierez sa structure globale et le compléterez à l’étape suivante.`,
  demarcheProgrammeImportModaleEnCours:
    'Création de votre plan pilotable en cours…',
  demarcheProgrammeImportModalePret: 'Votre plan pilotable est prêt.',
  demarcheProgrammeImportModaleArrierePlan:
    'La création se fait en arrière-plan : vous pouvez fermer cette fenêtre et continuer à naviguer.',
  demarcheProgrammeContinuerArrierePlan: 'Continuer en arrière-plan',
  demarcheProgrammeImportModaleCree: ({
    nom,
    contenu,
    isAssocie,
  }: {
    nom: string;
    contenu: string;
    isAssocie: boolean;
  }) =>
    isAssocie
      ? `Plan « ${nom} » créé et associé à votre démarche : ${contenu}. Il vous reste à vérifier sa structure globale, compléter les secteurs manquants et le valider.`
      : `Plan « ${nom} » créé : ${contenu}. Associez-le à votre démarche, puis vérifiez sa structure globale, complétez les secteurs manquants et validez-le.`,
  demarcheProgrammeAxes: plural({ one: 'axe', other: 'axes' }),
  demarcheProgrammeSousAxes: plural({ one: 'sous-axe', other: 'sous-axes' }),
  demarcheProgrammeImportTermine:
    'Programme d’actions importé : retrouvez le plan à l’étape Programme d’actions.',
  demarcheHeaderDateLancement: 'Date de lancement (délibération)',
  demarcheHeaderDemarcheCreatedAt: 'Créé le',
  demarcheHeaderModifieLe: 'Modifié le',
  demarcheObligationObligatoire:
    COLLECTIVITE_PCAET_OBLIGATION_LABELS.obligatoire,
  demarcheObligationVolontaire: COLLECTIVITE_PCAET_OBLIGATION_LABELS.volontaire,
  demarcheBadgeAdopte: 'Adopté',
  demarcheHeaderPiloteSingulier: 'Pilote',
  demarcheHeaderPilotePluriel: 'Pilotes',
  demarchePilotesTooltip:
    'Ces personnes recevront les notifications mails liées à la démarche',
  demarchePilotesSansEmail:
    'Les notifications par email sont désactivées pour cette collectivité.',
  demarcheListeTitre: ({ type }: { type: DemarcheTypeLabels }) =>
    `Démarches ${type.nom}`,
  demarcheListeCommencerDepot: 'Commencer un dépôt',
  demarcheListeCreationBloquee: ({ type }: { type: DemarcheTypeLabels }) =>
    `Une démarche est déjà en cours — un nouveau dépôt sera possible une fois ${type.complement.replace(
      'du ',
      'le '
    )} adopté ou archivé`,
  demarcheListeColonneTitre: 'Titre',
  demarcheListeColonnePilotes: 'Pilotes',
  demarcheListeColonneStatut: 'Statut',
  demarcheListeColonneCreation: 'Création',
  demarcheListeColonneLancement: 'Lancement',
  demarcheListeColonneModification: 'Modification',
  demarcheListeColonneActions: 'Actions',
  demarcheListeAucunResultat: 'Aucune démarche ne correspond à ces filtres',
  demarcheListeReplierGroupe: ({ titre }: { titre: string }) =>
    `Replier les EPCI couverts par « ${titre} »`,
  demarcheListeDeplierGroupe: ({ titre }: { titre: string }) =>
    `Déplier les EPCI couverts par « ${titre} »`,
  demarcheListeResumeCouvertes: plural({
    one: 'EPCI couvert',
    other: 'EPCI couverts',
  }),
  /** Liste publique : ce que voit qui consulte la collectivité sans l'éditer. */
  demarcheListePubliqueDescription:
    'Les démarches adoptées ou archivées de la collectivité, en lecture seule.',
  demarcheListePubliqueAucune: ({ type }: { type: DemarcheTypeLabels }) =>
    `Aucune démarche ${type.nom} adoptée ou archivée`,
  demarcheConsultationRetourListe: 'Toutes les démarches',
  demarcheConsultationAdopteLe: 'Adopté le',
  demarcheConsultationDocumentsDescription:
    'Les pièces du PCAET adopté : celles de l’adoption, puis le dossier soumis aux avis.',
  /** Sans circuit d'avis sur la plateforme : un seul dossier, rien n'a été « soumis aux avis » ici. */
  demarcheConsultationDocumentsHorsPlateformeDescription:
    'Les pièces du PCAET adopté, transmis pour avis hors de la plateforme.',
  demarcheActionContinuer: 'Continuer',
  demarcheActionConsulter: 'Consulter',
  demarcheActionSupprimer: 'Supprimer',
  demarcheSupprimerModaleTitre: 'Supprimer la démarche',
  demarcheSupprimerModaleDescription: ({ titre }: { titre: string }) =>
    `La démarche « ${titre} » et l’ensemble de sa saisie seront définitivement supprimés.`,
  /** Suppression par un super admin d'un dossier déjà engagé dans le circuit d'avis. */
  demarcheSupprimerForceeModaleEffets: [
    'Les demandes d’avis et les avis reçus sont supprimés : les services instructeurs perdent le dossier.',
    'Les plans rattachés sont détachés, mais conservés.',
    'Les fichiers déposés restent dans la bibliothèque de la collectivité.',
    'Un PCAET précédent archivé par cette publication le reste.',
    'Cette action est irréversible.',
  ],
  /** Correction de statut par un super admin, dans un sens puis dans l'autre. */
  demarcheDeclarerInstruitHorsPlateforme:
    'Passer en « Instruit hors plateforme »',
  demarcheDeclarerInstruitHorsPlateformeEffets: [
    'Le dossier passe directement à la finalisation, sans transmission pour avis par la plateforme.',
    'Les services instructeurs qui couvrent la collectivité voient le dossier, sans avis attendu ni notification.',
    'La collectivité garde la main sur tout son dossier jusqu’à la publication.',
  ],
  demarcheDeclarerInstruitHorsPlateformeSucces:
    'La démarche est passée en « Instruit hors plateforme »',
  demarcheRemettreEnElaboration: 'Passer en « En élaboration »',
  demarcheRemettreEnElaborationEffets: [
    'Le dossier revient en élaboration : la collectivité pourra le transmettre pour avis par la plateforme.',
    "Les services instructeurs ne le voient plus jusqu'à cette transmission.",
  ],
  demarcheRemettreEnElaborationSucces:
    'La démarche est passée en « En élaboration »',
  demarcheDemoSimulerAvis: 'Simuler les avis (démo)',
  demarcheDemoSimulerAvisSucces:
    'Avis simulés : le dossier passe en finalisation',
  demarcheDemoReputerFavorable: 'Marquer comme réputé favorable (démo)',
  demarcheDemoReputerFavorableSucces:
    'Avis réputé favorable : le dossier passe en finalisation',
  demarcheDemoCompleterEtape: 'Compléter l’étape (démo)',
  demarcheDemoCompleterEtapeSucces: 'Étape complétée avec des données de démo',
  demarcheDemoErreur: 'Le raccourci de démo a échoué',
  demarcheTransitionPublier: 'Valider le dépôt final',
  erreurAccesTitre: 'Accès non autorisé',
  erreurAccesMessage: 'Vous n’avez pas accès à cette page.',
  retourTableauDeBord: 'Retour au tableau de bord',
  retourPagePrecedente: 'Revenir à la page précédente',
  /** Titre de la liste et nom accessible du tableau, pour toutes les familles. */
  instructionListeTitre: 'PCAET suivis par mon organisme',
  /** Charge du service qui rend un avis, à côté du titre de la liste. */
  instructionListeSoumisPourAvis: ({ count }: { count: number }) =>
    `${count} soumis pour avis`,
  /**
   * Sans territoire : l'écran sert les cinq familles d'instructeurs, dont les
   * périmètres diffèrent — région pour une DREAL ou un conseil régional,
   * département pour une DDT, aucun pour un service national comme la DGEC. Ne
   * pas y réintroduire « de votre région ». Et « transmis » plutôt que
   * « à instruire » : seules la DREAL et la région déposent un avis, les autres
   * reçoivent le dossier en lecture.
   */
  instructionListeVide: ({ deposeAvis }: { deposeAvis: boolean }) =>
    deposeAvis
      ? 'Les instructions dont vous avez la charge apparaîtront ici.'
      : 'Les dépôts PCAET qui vous sont transmis apparaîtront ici.',
  /** Tous les dossiers filtrés, pas la seule page affichée. */
  instructionListeExporterIndicateurs: 'Exporter les indicateurs (Excel)',
  instructionListeExporterIndicateursAide:
    'Les indicateurs de tous les dossiers filtrés',
  instructionListeExporterPlans: 'Exporter les plans (ZIP)',
  instructionListeExporterPlansAide:
    'Les plans de tous les dossiers filtrés, un classeur par dépôt',
  instructionListeColonneCollectivite: 'Collectivité',
  /**
   * « Pilotes » et non « Contact » : les personnes affichées sont les pilotes
   * désignés sur la démarche, pas les administrateurs de la collectivité. Au
   * pluriel, parce qu'une démarche peut en compter plusieurs.
   */
  instructionListeColonnePilotes: 'Pilotes',
  instructionListeColonneStatut: 'Statut',
  instructionListeColonneDateSaisine: 'Saisine',
  instructionListeColonneDateAdoption: 'Adoption',
  instructionListeColonneEcheance: 'Échéance avis',
  instructionDateSaisine: 'Date de saisine',
  echeanceAvisJoursRestantsInfo: ({ jours }: { jours: number }) =>
    `Il vous reste ${echeanceAvisJour({
      count: jours,
    })} pour être dans le délai réglementaire imparti.`,
  echeanceAvisHorsDelaiInfo: ({ date }: { date: string }) =>
    `Le délai réglementaire est dépassé, vous pouvez néanmoins déposer votre avis jusqu’au ${date}.`,
  echeanceAvisJoursRestants: ({ jours }: { jours: number }) =>
    `J\u2011${jours}`,
  instructionDateSaisineRenseignerAria: 'Renseigner la date de saisine',
  instructionDateSaisineVide: 'jj/mm/aaaa',
  instructionDateSaisineModifierAria: 'Modifier la date de saisine',
  instructionDateSaisineHistorique: 'Historique',
  instructionDateSaisineSaisiePar: ({
    date,
    nom,
  }: {
    date: string;
    nom: string;
  }) =>
    nom.trim() ? `Saisie le ${date} par ${nom.trim()}` : `Saisie le ${date}`,
  instructionDateSaisineEnregistree: 'Date de saisine enregistrée',
  instructionDateSaisineErreur:
    "La date de saisine n'a pas pu être enregistrée",
  instructionListeColonneActions: 'Actions',
  /** Badge d'un Supra dans les suggestions de la recherche. */
  instructionListeBadgeSupra: 'Supra',
  /** Sous le nom d'un Supra : ce que son dépôt couvre, replié ou non. */
  instructionListeResumeCouvertes: ({
    total,
    volontaires,
  }: {
    total: number;
    volontaires: number;
  }) =>
    volontaires > 0
      ? `${total} EPCI dont ${epciVolontaire({ count: volontaires })}`
      : `${total} EPCI`,
  instructionListeRecherche: 'Rechercher un PCAET',
  instructionListeRechercheCollectivites:
    'Collectivités et structures porteuses',
  instructionListeRechercheDepartements: 'Départements',
  instructionListeRechercheRegions: 'Régions',
  instructionListeRechercheCouvertePar: ({ porteur }: { porteur: string }) =>
    `Couverte par ${porteur}`,
  instructionListeRechercheNbCollectivites: plural({
    one: 'collectivité',
    other: 'collectivités',
  }),
  instructionListeRechercheCollectiviteSansNom: 'Collectivité choisie',
  instructionListeRechercheApprochee: ({ recherche }: { recherche: string }) =>
    `Aucun nom ne contient « ${recherche} ». Voici les noms les plus proches.`,
  instructionListeReplierGroupe: ({ porteur }: { porteur: string }) =>
    `Replier les EPCI couverts par ${porteur}`,
  instructionListeDeplierGroupe: ({ porteur }: { porteur: string }) =>
    `Déplier les EPCI couverts par ${porteur}`,
  instructionListeConsulterProjet: 'Consulter le projet',
  instructionListeVoirPcaet: 'Voir le PCAET',
  instructionListeSansPilote: 'Aucun pilote renseigné',
  instructionEtatATraiter: 'Soumis pour avis',
  /**
   * Le même état, dit à un destinataire en lecture : « Soumis pour avis » lui
   * demanderait un travail qu'il n'a pas à faire — une DDT, une DR ADEME et un
   * service national ne déposent aucun avis, ils suivent le dossier.
   */
  instructionEtatInstructionEnCours: 'Instruction en cours',
  instructionEtatBrouillonEnCours: 'Brouillon en cours',
  instructionEtatAvisRendu: 'Instruit',
  instructionEtatDelaiEcoule: 'Pas d’avis déposé',
  instructionEtatClos: 'Archivé',
  instructionDossierMetaCollectivite: 'Collectivité',
  instructionDossierMetaTransmis: 'Transmis le',
  instructionDossierMetaEcheance: 'Date limite de dépôt de l’avis',
  instructionDossierMetaInstruitLe: 'Instruit le',
  /**
   * En tête du panneau d'un dépôt lu avant sa transmission. Le service voit un
   * dossier incomplet, sans avis ni échéance : il doit lire d'emblée que c'est
   * normal, et qu'on ne lui demande rien.
   */
  instructionDossierEnElaborationTitre: 'PCAET en cours d’élaboration',
  instructionDossierEnElaborationDescription:
    'La collectivité n’a pas encore transmis ce PCAET pour avis. Vous le consultez tel qu’il est aujourd’hui : son contenu peut encore évoluer, et aucun avis n’est attendu de votre service à ce stade.',
  instructionDossierEtapesTitre: 'Les étapes de l’instruction',
  instructionDossierPanneauBouton: 'Étapes',
  instructionDossierEtapesNavAriaLabel:
    'Navigation entre les étapes du dossier',
  instructionDossierEtapeDocuments: 'Documents déposés',
  instructionDossierToutTelecharger: 'Tout télécharger',
  instructionDossierEtapeDocumentsDescription:
    'Consultez les pièces déposées par la collectivité pour ce dépôt de PCAET.',
  instructionDossierEtapeDiagnostic: 'Diagnostic et objectifs stratégiques',
  instructionDossierEtapeDiagnosticDescription:
    'Consultez les indicateurs par volet du PCAET : tableau des valeurs et données par secteur.',
  instructionDossierEtapePlan: 'Programme d’actions',
  instructionDossierEtapePlanDescription:
    'Consultez le programme d’actions rattaché à ce PCAET.',
  instructionDossierPlanAucun:
    'Aucun programme d’actions n’est rattaché à ce dossier.',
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
  instructionDossierInstruitLe: ({ date }: { date: string }) =>
    `Instruit le ${date}`,
  instructionDossierAvisTelecharger: 'Avis',
  instructionDossierAvisTelechargerAria: ({ titre }: { titre: string }) =>
    `Télécharger l’avis au titre de ${titre}`,
  /**
   * « Rendus » et non « reçus » : la liste mêle les avis des autres
   * destinataires et, pour une DREAL ou un conseil régional, les siens — qu'il
   * a rendus, pas reçus.
   */
  instructionDossierAvisRendusTitre: 'Avis rendus sur ce dossier',
  instructionDossierAvisRenduLe: ({ date }: { date: string }) =>
    `Avis rendu le ${date}`,
  instructionDossierAvisBrouillonDepuis: ({ date }: { date: string }) =>
    `Brouillon déposé le ${date}`,
  instructionFinaliserBouton: 'Finaliser l’instruction du PCAET',
  instructionFinaliserAvisDejaDepose:
    'L’avis a déjà été déposé : il n’y a plus rien à finaliser.',
  instructionFinaliserVerrouille:
    'La fenêtre d’avis est fermée : l’instruction ne peut plus être finalisée.',
  instructionFinaliserTitre: 'Finaliser l’instruction',
  instructionFinaliserAjouterRapport: 'Ajouter l’avis',
  instructionFinaliserPiecesAide: ({ max }: { max: number }) =>
    `Jusqu’à ${max} fichiers PDF : le courrier et, si besoin, son annexe.`,
  /**
   * Ce que l'instructeur doit savoir de la portée de son acte : la
   * réglementation n'oblige pas la collectivité à suivre l'avis rendu.
   */
  instructionFinaliserAvisConsultatif:
    'Cet avis est consultatif : la collectivité n’est pas tenue de le prendre en compte et peut adopter son PCAET sans le suivre.',
  instructionFinaliserAvertissement:
    'Attention, une fois finalisée, l’instruction ne pourra plus être modifiée ou annulée !',
  instructionFinaliserValider: 'Valider',
  instructionFinaliserRetirerFichier: ({ nom }: { nom: string }) =>
    `Retirer ${nom}`,
  instructionFinaliserFichierRefuse: ({ max }: { max: number }) =>
    `Chaque fichier doit être un PDF de 20 Mo maximum, ${max} fichiers au plus.`,
  instructionFinaliserErreur: 'Le dépôt de l’avis a échoué',
  instructionFinaliseeTitre: 'Votre avis est déposé',
  instructionFinaliseeBravo:
    'Bravo, vous venez de finaliser votre instruction.',
  instructionFinaliseeNotification:
    'La collectivité peut consulter votre avis dans les documents de sa démarche.',
  instructionFinaliseeFermer: 'Fermer',
  demarchePcaetAvisAuTitreDeLabels: PCAET_AVIS_AU_TITRE_DE_LABELS,
  pcaetDiagnosticAnneeReferenceBasculee:
    'Année de référence mise à jour, les valeurs saisies ont suivi.',
  pcaetDiagnosticAnneeReferenceEchec:
    "L'année de référence n'a pas pu être modifiée.",
  pcaetDiagnosticApplicabiliteEchec:
    "L'applicabilité de l'indicateur n'a pas pu être modifiée.",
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
  pcaetExportTelechargerPlan: 'Télécharger le plan (Excel)',
  pcaetExportTelechargerIndicateurs: 'Télécharger les données (Excel)',
  pcaetExportVersionTransmise: ({ date }: { date: string }) =>
    `Version transmise le ${date}`,
  pcaetExportVersionPubliee: ({ date }: { date: string }) =>
    `Version publiée le ${date}`,
  pcaetExportDonneesDuJour: 'Données à ce jour',
  pcaetExportTropDeDepots:
    'L’export est limité à 500 dépôts : resserrez les filtres de la liste.',
} as const;
