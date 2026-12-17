import { serializeAiImportQueryState } from '@/app/plans/plans/import-plan/ai-import.query-state';
import {
  personnalisationPageSearchParamsSerializer,
  type PersonnalisationPageSearchParams,
} from '@/app/collectivites/personnalisations/filters/personnalisation-search-params-mapper';
import {
  referentielFiltersSerializer,
  type ReferentielTableFilters,
} from '@/app/referentiels/referentiel.table/use-get-referentiel-table-filters-state';

import {
  isServiceDeconcentre,
  type CollectiviteType,
} from '@tet/domain/collectivites';
import {
  rollUpActionIdToActionLevel,
  type ActionType,
  type ReferentielId,
} from '@tet/domain/referentiels';
import type { ListFichesRequestFilters } from '@tet/domain/plans';
import type { LevierId } from '@tet/domain/shared';
import type { UserRolesAndPermissions } from '@tet/domain/users';
import { FicheSectionId } from '../plans/fiches/show-fiche/content/type';
import { makeUserTdbUrl } from '../tableaux-de-bord/make-user-tdb-url';
import type {
  MakeCollectiviteActionDeReferenceUrl,
  MakeCollectiviteActionsDeReferenceUrl,
} from './paths.contract';

export const homePath = '/';

export const signInPath = `/login`;
export const signUpPath = `/signup`;
export const resetPwdPath = `/recover`;
export const rejoindreCollectivitePath = '/rejoindre-une-collectivite';

/**
 * Lien relatif vers la page de connexion. `redirectTo` est repris après
 * authentification via le search param `redirect_to` (déjà géré par /login).
 * La racine est omise : c'est déjà la destination par défaut.
 */
export const makeSignInUrl = (redirectTo?: string | null) => {
  if (!redirectTo || redirectTo === homePath) {
    return signInPath;
  }
  const params = new URLSearchParams({ redirect_to: redirectTo });
  return `${signInPath}?${params}`;
};

/** Lien relatif vers « rejoindre une collectivité » (navigation intra-app). */
export const makeRejoindreCollectiviteUrl = (redirectTo = homePath) => {
  const params = new URLSearchParams({ redirect_to: redirectTo });
  return `${rejoindreCollectivitePath}?${params}`;
};

export const invitationPath = '/invitation';

// Pont de session OIDC (verifyOtp) et parcours de bienvenue ProConnect (cas 3) :
// accessibles sans session Supabase établie — le premier POSE la session, le
// second peut la précéder (aucune correspondance automatique).
export const authVerifyPath = '/auth/verify';
export const authProconnectPath = '/auth/proconnect';

export const profilPath = '/profil';
export const profilAssistantPath = `${profilPath}/assistant`;
export const profilAssistantExemplesUrl = `${profilAssistantPath}#exemples`;
export const profilAssistantClaudeUrl = `${profilAssistantPath}?onglet=claude`;

export const adminPath = '/admin';

export const recherchesPath = '/recherches';
const recherchesParam = 'recherchesId';
export type RecherchesViewParam = 'collectivites' | 'referentiels' | 'plans';
const recherchesLandingPath = `${recherchesPath}/:${recherchesParam}`;
export const getRechercheViewUrl = (args: {
  collectiviteId?: number;
  view: RecherchesViewParam;
}) => {
  const { collectiviteId, view } = args;
  if (collectiviteId === undefined) {
    return recherchesLandingPath.replace(`:${recherchesParam}`, view);
  }
  return `${collectivitePath.replace(
    `:${collectiviteParam}`,
    collectiviteId.toString()
  )}${recherchesLandingPath.replace(`:${recherchesParam}`, view)}`;
};
export const finaliserMonInscriptionUrl = `/finaliser-mon-inscription`;
// Outils de plateforme de l'espace Administration
export const ajouterCollectiviteUrl = `${adminPath}/ajouter-collectivite`;
export const importerPlanUrl = `${adminPath}/plans/import`;
export const bannerInfoUrl = `${adminPath}/banniere`;
export const labellisationsAdminUrl = `${adminPath}/labellisations`;
export const labellisationsAdminEnCoursUrl = `${labellisationsAdminUrl}/en-cours`;
export const labellisationsAdminClosUrl = `${labellisationsAdminUrl}/clos`;
export const labellisationsAdminCotUrl = `${labellisationsAdminUrl}/cot`;

const collectiviteParam = 'collectiviteId';
const indicateurViewParam = 'vue';
const indicateurIdParam = 'indicateurId';

const actionParam = 'actionId';

export type IndicateurViewParamOption =
  | 'cae'
  | 'eci'
  | 'te'
  | 'te-test'
  | 'crte'
  | 'perso'
  | 'cles'
  | 'selection';

export type IndicateursListParamOption =
  | 'collectivite' // favoris de la collectivité
  | 'tous';

export const referentielTabs = ['progression', 'evolutions'] as const;
export type ReferentielTab = (typeof referentielTabs)[number];

export const collectiviteBasePath = '/collectivite';
const collectivitePath = `${collectiviteBasePath}/:${collectiviteParam}`;

const collectiviteIndicateursBasePath = `${collectivitePath}/indicateurs`;
const collectiviteIndicateurPath = `${collectiviteIndicateursBasePath}/:${indicateurViewParam}/:${indicateurIdParam}?`;
const collectiviteIndicateursListPath = `${collectiviteIndicateursBasePath}/liste`;
const collectiviteTrajectoirePath = `${collectivitePath}/trajectoire`;
const collectivitePriorisationPath = `${collectivitePath}/priorisation`;
const collectivitePreselectionPath = `${collectivitePriorisationPath}/actions-preselectionnees`;
const collectiviteModifierPath = `${collectivitePath}/modifier`;
const collectiviteAffichageReferentielsPath = `${collectivitePath}/affichage-referentiels`;
const actionDeReferenceIdParam = 'actionDeReferenceId';
export const actionDeReferenceFromParam = 'from';
const collectiviteActionsDeReferencePath = `${collectivitePath}/actions-reference`;
const collectiviteActionDeReferencePath = `${collectiviteActionsDeReferencePath}/:${actionDeReferenceIdParam}`;

const referentielIdParam = 'referentielId';
const referentielVueParam = 'referentielVue';

const referentielRootPath = `${collectivitePath}/referentiel`;
const referentielPath = `${referentielRootPath}/:${referentielIdParam}/:${referentielVueParam}`;
const referentielActionPath = `${referentielRootPath}/:${referentielIdParam}/action/:${actionParam}`;
const referentielAuditLabellisationPath = `${referentielRootPath}/:${referentielIdParam}/audit-labellisation`;

const collectiviteUsersPath = `${collectivitePath}/users`;

const maCollectiviteVueParam = 'paramsVue';
const maCollectivitePath = `${collectivitePath}/ma-collectivite/:${maCollectiviteVueParam}`;
const demarcheIdParam = 'demarcheId';
const collectiviteDemarchePcaetPath = `${collectivitePath}/demarche-pcaet`;
const collectiviteDemarchePcaetNouveauPath = `${collectiviteDemarchePcaetPath}/nouveau`;
const collectiviteDemarchePcaetRootPath = `${collectiviteDemarchePcaetPath}/:${demarcheIdParam}`;
const collectiviteDemarchePcaetDiagnosticPath = `${collectiviteDemarchePcaetPath}/:${demarcheIdParam}/indicateurs`;
const collectiviteDemarchePcaetPlanActionsPath = `${collectiviteDemarchePcaetPath}/:${demarcheIdParam}/plan`;
const collectiviteDemarchePcaetDocumentsPath = `${collectiviteDemarchePcaetPath}/:${demarcheIdParam}/documents`;
const collectiviteDemarchePcaetConsultationPath = `${collectiviteDemarchePcaetPath}/consultation/:${demarcheIdParam}`;
const collectiviteActionsPath = `${collectivitePath}/actions`;
const ficheParam = 'ficheUid';
const planParam = 'planUid';
const collectivitePlansActionsBasePath = `${collectivitePath}/plans`;
const collectivitePlansActionsCreerPath = `${collectivitePlansActionsBasePath}/creer`;
const collectivitePlansActionsImporterPath = `${collectivitePlansActionsBasePath}/importer`;
const collectivitePlansActionsImporterIaPath = `${collectivitePlansActionsBasePath}/importer-ia`;
const collectivitePlansActionsListPath = `${collectivitePlansActionsBasePath}`;
const collectivitePlanActionPath = `${collectivitePlansActionsListPath}/:${planParam}`;
const collectivitePlanSuiviPath = `${collectivitePlanActionPath}/suivi`;
const collectiviteToutesLesFichesPath = `${collectiviteActionsPath}`;
const collectiviteActionPath = `${collectiviteActionsPath}/:${ficheParam}/:content`;

// TDB = tableau de bord PA
const tdbPlansEtActionsPath = `${collectivitePlansActionsBasePath}/tableau-de-bord`;

// TDB synthétique et suivi personnel
const tdbCollectivitePath = `${collectivitePath}/tableau-de-bord`;
export const tdbPathShortcut = `${collectiviteBasePath}/tableau-de-bord`;

const demandesAvisPath = `${collectivitePath}/demandes-avis`;

export const makeDemandesAvisUrl = ({
  collectiviteId,
}: {
  collectiviteId: number;
}) =>
  demandesAvisPath.replace(`:${collectiviteParam}`, collectiviteId.toString());

const referentsPcaetPath = `${collectivitePath}/referents-pcaet`;

export const makeReferentsPcaetUrl = ({
  collectiviteId,
}: {
  collectiviteId: number;
}) =>
  referentsPcaetPath.replace(
    `:${collectiviteParam}`,
    collectiviteId.toString()
  );

const cartographiePcaetPath = `${collectivitePath}/cartographie-pcaet`;

export const makeCartographiePcaetUrl = ({
  collectiviteId,
}: {
  collectiviteId: number;
}) =>
  cartographiePcaetPath.replace(
    `:${collectiviteParam}`,
    collectiviteId.toString()
  );

const demandeAvisParam = 'demandeAvisId';

/**
 * Le dossier vit sous la collectivité **instruite**, pas sous le service qui
 * l'instruit : l'ouvrir bascule le contexte sur la déposante. La liste, elle,
 * reste sous le service (`demandesAvisPath`).
 */
const dossierInstructionPath = `${collectivitePath}/instruction/:${demandeAvisParam}`;

export const makeDossierInstructionUrl = ({
  collectiviteInstruiteId,
  demandeAvisId,
}: {
  /** La collectivité déposante — celle dont on prend le contexte. */
  collectiviteInstruiteId: number;
  demandeAvisId: number;
}) =>
  dossierInstructionPath
    .replace(`:${collectiviteParam}`, collectiviteInstruiteId.toString())
    .replace(`:${demandeAvisParam}`, demandeAvisId.toString());

/**
 * Le même dossier, désigné par sa démarche : un dépôt en élaboration n'a saisi
 * personne, il n'a pas de saisine à mettre dans l'URL. Le segment `demarche`
 * le distingue de la route par saisine, qui garde son URL — les emails y
 * mènent.
 */
const demarcheInstructionPath = `${collectivitePath}/instruction/demarche/:${demarcheIdParam}`;

export const makeDemarcheInstructionUrl = ({
  collectiviteInstruiteId,
  demarcheId,
}: {
  collectiviteInstruiteId: number;
  demarcheId: number;
}) =>
  demarcheInstructionPath
    .replace(`:${collectiviteParam}`, collectiviteInstruiteId.toString())
    .replace(`:${demarcheIdParam}`, demarcheId.toString());

export type TDBViewId = 'synthetique' | 'personnel';

export const makeCollectiviteRootUrl = ({
  user,
  collectiviteId,
  collectiviteType,
}: {
  user: UserRolesAndPermissions;
  collectiviteId: number;
  collectiviteType: CollectiviteType;
}) =>
  isServiceDeconcentre(collectiviteType)
    ? makeDemandesAvisUrl({ collectiviteId })
    : makeUserTdbUrl({ user, collectiviteId });

export const makeTdbPlansEtActionsUrl = ({
  collectiviteId,
}: {
  collectiviteId: number;
}) =>
  tdbPlansEtActionsPath.replace(
    `:${collectiviteParam}`,
    collectiviteId.toString()
  );

export const makeTdbCollectiviteUrl = ({
  collectiviteId,
  view,
  module,
}: {
  collectiviteId: number;
  view?: TDBViewId;
  module?: string;
}) => {
  let path = tdbCollectivitePath.replace(
    `:${collectiviteParam}`,
    collectiviteId.toString()
  );
  if (view) path += `/${view}`;
  if (module) path += `/${module}`;
  return path;
};

export const makeCollectiviteTousLesIndicateursUrl = ({
  collectiviteId,
}: {
  collectiviteId: number;
}) =>
  makeCollectiviteIndicateursListUrl({
    collectiviteId,
    listId: 'tous',
  });

export const makeCollectiviteIndicateursListUrl = ({
  collectiviteId,
  listId,
}: {
  collectiviteId: number;
  listId?: IndicateursListParamOption;
}) =>
  collectiviteIndicateursListPath
    .replace(`:${collectiviteParam}`, collectiviteId.toString())
    .concat(listId ? `/${listId}` : '');

export const makeCollectiviteIndicateursVueUrl = ({
  collectiviteId,
  vueId,
}: {
  collectiviteId: number;
  vueId: string;
}) =>
  makeCollectiviteIndicateursListUrl({ collectiviteId }).concat(
    '/vue/',
    encodeURIComponent(vueId)
  );

export const makeCollectiviteIndicateursUrl = ({
  collectiviteId,
  indicateurView,
  indicateurId,
  identifiantReferentiel,
}: {
  collectiviteId: number;
  indicateurView?: IndicateurViewParamOption;
  indicateurId?: number;
  identifiantReferentiel?: string | null;
}) =>
  collectiviteIndicateurPath
    .replace(`:${collectiviteParam}`, collectiviteId.toString())
    .replace(`:${indicateurViewParam}`, indicateurView || '')
    .replace(
      `:${indicateurIdParam}`,
      identifiantReferentiel
        ? identifiantReferentiel.toString()
        : indicateurId?.toString() || ''
    );

export const makeCollectiviteTrajectoirelUrl = ({
  collectiviteId,
}: {
  collectiviteId: number;
}) =>
  collectiviteTrajectoirePath.replace(
    `:${collectiviteParam}`,
    collectiviteId.toString()
  );

export const makeCollectivitePriorisationUrl = ({
  collectiviteId,
}: {
  collectiviteId: number;
}): string =>
  collectivitePriorisationPath.replace(
    `:${collectiviteParam}`,
    collectiviteId.toString()
  );

export const priorisationLevierQueryParam = 'levier';

export const makeCollectivitePriorisationLevierUrl = ({
  collectiviteId,
  levierId,
}: {
  collectiviteId: number;
  levierId: LevierId;
}): string =>
  `${makeCollectivitePriorisationUrl({
    collectiviteId,
  })}?${priorisationLevierQueryParam}=${levierId}`;

export const makeCollectivitePreselectionUrl = ({
  collectiviteId,
}: {
  collectiviteId: number;
}): string =>
  collectivitePreselectionPath.replace(
    `:${collectiviteParam}`,
    collectiviteId.toString()
  );

export const makeReferentielUrl = ({
  collectiviteId,
  referentielId,
  referentielTab = 'progression',
  axeId,
  filters,
}: {
  collectiviteId: number;
  referentielId: ReferentielId;
  referentielTab?: ReferentielTab;
  axeId?: string;
  filters?: ReferentielTableFilters;
}) => {
  let pathName = referentielPath
    .replace(`:${collectiviteParam}`, collectiviteId.toString())
    .replace(`:${referentielIdParam}`, referentielId)
    .replace(`:${referentielVueParam}`, referentielTab);

  const searchParams = new URLSearchParams();

  if (axeId?.length) {
    searchParams.set('axe', axeId);
  }

  if (filters) {
    const filterParams = referentielFiltersSerializer(filters);
    const filterSearchParams = new URLSearchParams(filterParams);
    filterSearchParams.forEach((value, key) => {
      searchParams.set(key, value);
    });
  }

  const queryString = searchParams.toString();
  if (queryString) {
    pathName += `?${queryString}`;
  }

  return pathName;
};

export const makeReferentielActionUrl = ({
  collectiviteId,
  actionId,
  referentielId,
  searchParams,
}: {
  collectiviteId: number;
  actionId: string;
  referentielId: ReferentielId;
  searchParams?: URLSearchParams;
}) => {
  return referentielActionPath
    .replace(`:${collectiviteParam}`, collectiviteId.toString())
    .replace(`:${referentielIdParam}`, referentielId)
    .replace(`:${actionParam}`, actionId)
    .concat(searchParams?.size ? `?${searchParams.toString()}` : '');
};

export const makeReferentielTacheUrl = ({
  collectiviteId,
  actionId,
  referentielId,
  hierarchie,
}: {
  collectiviteId: number;
  actionId: string;
  referentielId: ReferentielId;
  hierarchie: ActionType[];
  searchParams?: URLSearchParams;
}) => {
  // remonte jusqu'à la mesure (niveau `action`) et ancre le nœud d'origine
  const mesureId = hierarchie.length
    ? rollUpActionIdToActionLevel(actionId, hierarchie)
    : actionId;

  const pathname = makeReferentielActionUrl({
    collectiviteId,
    referentielId,
    actionId: mesureId,
  });
  const hash = mesureId === actionId ? '' : `#${actionId}`;
  return pathname + hash;
};

export const makeReferentielAuditLabellisationUrl = ({
  collectiviteId,
  referentielId,
}: {
  collectiviteId: number;
  referentielId: ReferentielId;
}) =>
  referentielAuditLabellisationPath
    .replace(`:${collectiviteParam}`, collectiviteId.toString())
    .replace(`:${referentielIdParam}`, referentielId);

export const makeCollectivitePlansActionsCreerUrl = ({
  collectiviteId,
}: {
  collectiviteId: number;
}) =>
  collectivitePlansActionsCreerPath.replace(
    `:${collectiviteParam}`,
    collectiviteId.toString()
  );

export const makeCollectivitePlansActionsImporterUrl = ({
  collectiviteId,
}: {
  collectiviteId: number;
}) =>
  collectivitePlansActionsImporterPath.replace(
    `:${collectiviteParam}`,
    collectiviteId.toString()
  );

export const makeCollectivitePlansActionsImporterIaUrl = ({
  collectiviteId,
  importJobId,
  retryJobId,
}: {
  collectiviteId: number;
  importJobId?: string;
  retryJobId?: string;
}) =>
  serializeAiImportQueryState(
    collectivitePlansActionsImporterIaPath.replace(
      `:${collectiviteParam}`,
      collectiviteId.toString()
    ),
    { importJobId, retryJobId }
  );

export const makeCollectivitePlanImportsUrl = ({
  collectiviteId,
  importJobId,
}: {
  collectiviteId: number;
  importJobId?: string;
}) =>
  serializeAiImportQueryState(
    `${collectivitePlansActionsBasePath}/imports`.replace(
      `:${collectiviteParam}`,
      collectiviteId.toString()
    ),
    { importJobId }
  );

export const makeCollectivitePlansActionsListUrl = ({
  collectiviteId,
}: {
  collectiviteId: number;
}) =>
  collectivitePlansActionsListPath.replace(
    `:${collectiviteParam}`,
    collectiviteId.toString()
  );

export const makeCollectiviteToutesLesFichesUrl = ({
  collectiviteId,
  searchParams,
}: {
  collectiviteId: number;
  searchParams?: string;
}) =>
  collectiviteToutesLesFichesPath
    .replace(`:${collectiviteParam}`, collectiviteId.toString())
    .concat(searchParams ? `?${searchParams}` : '');

export const makeCollectiviteActionUrl = ({
  collectiviteId,
  ficheUid,
  content,
  planId,
}: {
  collectiviteId: number;
  ficheUid: string;
  content?: FicheSectionId;
  planId?: number;
}) =>
  collectiviteActionPath
    .replace(`:${collectiviteParam}`, collectiviteId.toString())
    .replace(`:${ficheParam}`, ficheUid)
    .replace(':content', content ?? 'details')
    .concat(planId ? `?planId=${planId}` : '');

export const OPEN_AXES_KEY_SEARCH_PARAMETER = 'openAxes';
export const PLAN_DISPLAY_OPTIONS_PARAMETER = 'options';
/** Panneau de vérification des secteurs ouvert sur la page du plan. */
export const PLAN_SECTEURS_PARAMETER = 'secteurs';
export const PLAN_SECTEURS_LISTE = 'liste';
export const PLAN_FILTERS_PARAMETER = 'filters';
export const makeCollectivitePlanActionUrl = ({
  collectiviteId,
  planActionUid,
  openAxes,
  options,
  openSecteurs,
  filters,
}: {
  collectiviteId: number;
  planActionUid: string;
  openAxes?: number[];
  options?: string[];
  openSecteurs?: boolean;
  filters?: Pick<
    ListFichesRequestFilters,
    | 'statuts'
    | 'noStatut'
    | 'priorites'
    | 'noPriorite'
    | 'personnePiloteIds'
    | 'noPilote'
    | 'personneReferenteIds'
    | 'noReferent'
    | 'enCoursSansAvancement'
    | 'notModifiedForOverAYear'
  >;
}) => {
  const params = new URLSearchParams();
  if (openAxes?.length)
    params.set(OPEN_AXES_KEY_SEARCH_PARAMETER, openAxes.join(','));
  if (options?.length)
    params.set(PLAN_DISPLAY_OPTIONS_PARAMETER, options.join(','));
  if (openSecteurs) params.set(PLAN_SECTEURS_PARAMETER, PLAN_SECTEURS_LISTE);
  if (filters) params.set(PLAN_FILTERS_PARAMETER, JSON.stringify(filters));
  const queryString = params.toString();

  return collectivitePlanActionPath
    .replace(`:${collectiviteParam}`, collectiviteId.toString())
    .replace(`:${planParam}`, planActionUid)
    .concat(queryString ? `?${queryString}` : '');
};

export const makeCollectivitePlanSuiviUrl = ({
  collectiviteId,
  planActionUid,
}: {
  collectiviteId: number;
  planActionUid: string;
}) =>
  collectivitePlanSuiviPath
    .replace(`:${collectiviteParam}`, collectiviteId.toString())
    .replace(`:${planParam}`, planActionUid);

export const makeCollectiviteUsersUrl = ({
  collectiviteId,
}: {
  collectiviteId: number;
}) =>
  collectiviteUsersPath.replace(
    `:${collectiviteParam}`,
    collectiviteId.toString()
  );

export const makeMaCollectiviteUrl = ({
  collectiviteId,
  view = 'presentation',
  searchParams,
}: {
  collectiviteId: number;
  view?: 'presentation' | 'personnalisation';
  searchParams?: Record<string, string>;
}) => {
  let queryString = '';
  if (searchParams) {
    queryString = new URLSearchParams(searchParams).toString();
  }
  return `${maCollectivitePath
    .replace(`:${collectiviteParam}`, collectiviteId.toString())
    .replace(`:${maCollectiviteVueParam}`, view)}${
    queryString ? `?${queryString}` : ''
  }`;
};

export const makeMaCollectivitePersonnalisationUrl = ({
  collectiviteId,
  searchParams,
}: {
  collectiviteId: number;
  searchParams?: PersonnalisationPageSearchParams;
}) => {
  const baseUrl = maCollectivitePath
    .replace(`:${collectiviteParam}`, collectiviteId.toString())
    .replace(`:${maCollectiviteVueParam}`, 'personnalisation');

  if (!searchParams) {
    return baseUrl;
  }

  return `${baseUrl}${personnalisationPageSearchParamsSerializer(
    searchParams
  )}`;
};

export const makeCollectiviteDemarchePcaetUrl = ({
  collectiviteId,
}: {
  collectiviteId: number;
}) =>
  collectiviteDemarchePcaetPath.replace(
    `:${collectiviteParam}`,
    collectiviteId.toString()
  );

export const makeCollectiviteDemarchePcaetNouveauUrl = ({
  collectiviteId,
}: {
  collectiviteId: number;
}) =>
  collectiviteDemarchePcaetNouveauPath.replace(
    `:${collectiviteParam}`,
    collectiviteId.toString()
  );

export const makeCollectiviteDemarchePcaetRootUrl = ({
  collectiviteId,
  demarcheId,
}: {
  collectiviteId: number;
  demarcheId: number;
}) =>
  collectiviteDemarchePcaetRootPath
    .replace(`:${collectiviteParam}`, collectiviteId.toString())
    .replace(`:${demarcheIdParam}`, demarcheId.toString());

/** Lecture seule d'une démarche publique, pour qui n'en édite pas. */
export const makeCollectiviteDemarchePcaetConsultationUrl = ({
  collectiviteId,
  demarcheId,
}: {
  collectiviteId: number;
  demarcheId: number;
}) =>
  collectiviteDemarchePcaetConsultationPath
    .replace(`:${collectiviteParam}`, collectiviteId.toString())
    .replace(`:${demarcheIdParam}`, demarcheId.toString());

export const makeCollectiviteDemarchePcaetDiagnosticUrl = ({
  collectiviteId,
  demarcheId,
}: {
  collectiviteId: number;
  demarcheId: number;
}) =>
  collectiviteDemarchePcaetDiagnosticPath
    .replace(`:${collectiviteParam}`, collectiviteId.toString())
    .replace(`:${demarcheIdParam}`, demarcheId.toString());

export const makeCollectiviteDemarchePcaetPlanActionsUrl = ({
  collectiviteId,
  demarcheId,
}: {
  collectiviteId: number;
  demarcheId: number;
}) =>
  collectiviteDemarchePcaetPlanActionsPath
    .replace(`:${collectiviteParam}`, collectiviteId.toString())
    .replace(`:${demarcheIdParam}`, demarcheId.toString());

export const makeCollectiviteDemarchePcaetDocumentsUrl = ({
  collectiviteId,
  demarcheId,
}: {
  collectiviteId: number;
  demarcheId: number;
}) =>
  collectiviteDemarchePcaetDocumentsPath
    .replace(`:${collectiviteParam}`, collectiviteId.toString())
    .replace(`:${demarcheIdParam}`, demarcheId.toString());

export const makeCollectiviteModifierUrl = ({
  collectiviteId,
}: {
  collectiviteId: number;
}) =>
  collectiviteModifierPath.replace(
    `:${collectiviteParam}`,
    collectiviteId.toString()
  );

export const makeCollectiviteAffichageReferentielsUrl = ({
  collectiviteId,
}: {
  collectiviteId: number;
}) =>
  collectiviteAffichageReferentielsPath.replace(
    `:${collectiviteParam}`,
    collectiviteId.toString()
  );

export const makeCollectiviteActionsDeReferenceUrl: MakeCollectiviteActionsDeReferenceUrl =
  ({ collectiviteId }) =>
    collectiviteActionsDeReferencePath.replace(
      `:${collectiviteParam}`,
      collectiviteId.toString()
    );

export const makeCollectiviteActionDeReferenceUrl: MakeCollectiviteActionDeReferenceUrl =
  ({ collectiviteId, actionDeReferenceId, from }) => {
    const path = collectiviteActionDeReferencePath
      .replace(`:${collectiviteParam}`, collectiviteId.toString())
      .replace(`:${actionDeReferenceIdParam}`, actionDeReferenceId.toString());
    return from === undefined
      ? path
      : `${path}?${new URLSearchParams({
          [actionDeReferenceFromParam]: from,
        }).toString()}`;
  };
