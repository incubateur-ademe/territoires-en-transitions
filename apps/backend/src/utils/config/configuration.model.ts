import { z } from 'zod';

export const backendConfigurationSchema = z
  .object({
    APP_URL: z.string().min(1).describe('Main front app URL'),
    SUPABASE_DATABASE_URL: z
      .string()
      .min(1)
      .describe(
        'Url de connexion complète à la base de données Postgres Supabase (postgres://)'
      ),
    // Optionnel : sans CA, TLS reste piloté par le sslmode de l'URL (local, CI,
    // Supabase Cloud).
    SUPABASE_DATABASE_SSL_ROOT_CERT: z
      .string()
      .optional()
      .describe(
        "CA (PEM) du serveur Postgres, pour un TLS vérifié face à un certificat auto-signé (RDB Scaleway). L'URL ne doit alors pas porter de sslmode, qui remplacerait cette configuration."
      ),
    SUPABASE_JWT_SECRET: z
      .string()
      .min(1)
      .describe(
        "Clé secrète pour la génération des JWT pour l'authentification Supabase"
      ),
    SUPABASE_URL: z
      .string()
      .min(1)
      .describe(
        "Url de connexion à l'API Supabase. Utilisé pour initialiser le client supabase indépendamment de la base de données"
      ),
    SUPABASE_SERVICE_ROLE_KEY: z
      .string()
      .min(1)
      .describe(
        "Clé pour la connexion à l'API Supabase. Utilisé pour initialiser le client supabase indépendamment de la base de données"
      ),
    SUPABASE_ANON_KEY: z
      .string()
      .min(1)
      .describe(
        "Clé pour la connexion à l'API Supabase en tant qu'utilisateur anonyme, permet de générér des urls d'accès anonyme"
      ),
    SUPABASE_AUTH_COOKIE_NAME: z
      .string()
      .min(1)
      .optional()
      .describe(
        "Nom du cookie de session Supabase, identique à celui de l'app ; par défaut dérivé de SUPABASE_URL (sb-<label>-auth-token)"
      ),
    GCLOUD_SERVICE_ACCOUNT_KEY: z
      .string()
      .min(1)
      .describe(
        "Clé du compte de service Google Cloud pour l'accès aux api drive, sheets et Vertex AI"
      ),
    // TODO(import-ia) : passer GOOGLE_API_KEY et GEMINI_MODEL en .min(1) (requis au boot)
    // une fois les clés présentes sur tous les environnements : les rendre requises
    // casserait le démarrage du backend partout où la clé Gemini manque.
    GOOGLE_API_KEY: z
      .string()
      .optional()
      .describe(
        "Clé API Google Generative Language (Gemini) pour l'import IA de plan d'action ; ignorée quand Vertex AI est configuré"
      ),
    // Vertex AI s'authentifie avec le compte de service de GCLOUD_SERVICE_ACCOUNT_KEY
    // (cf. initGoogleCloudCredentials) : aucun secret de plus, juste le projet et la région.
    GOOGLE_CLOUD_PROJECT: z
      .string()
      .optional()
      .describe(
        'Projet Google Cloud qui porte Vertex AI (Gemini) ; avec GOOGLE_CLOUD_LOCATION, prime sur GOOGLE_API_KEY'
      ),
    GOOGLE_CLOUD_LOCATION: z
      .string()
      .optional()
      .describe(
        'Région Vertex AI (ex : eu, multi-région UE, ou global) ; requise avec GOOGLE_CLOUD_PROJECT'
      ),
    GEMINI_MODEL: z
      .string()
      .optional()
      .describe(
        "Identifiant du modèle Gemini pour l'import IA (ex : gemini-3.5-flash) ; requis à l'usage"
      ),
    // Fournisseur des appels LLM de l'import IA (l'analyse des collectivités a
    // son propre service, sur Mistral). Albert API par défaut depuis que la clé
    // a le quota de production ; Gemini reste en secours, la bascule se fait
    // par cette seule variable.
    LLM_PROVIDER: z
      .enum(['gemini', 'albert'])
      .default('albert')
      .describe(
        'Fournisseur LLM : gemini (Vertex AI) ou albert (Albert API, socle interministériel de la DINUM)'
      ),
    ALBERT_API_KEY: z
      .string()
      .optional()
      .describe(
        "Clé d'API Albert (sk-…, expire au plus tard un an après sa création) ; requise avec LLM_PROVIDER=albert"
      ),
    ALBERT_API_BASE_URL: z
      .string()
      .default('https://albert.api.etalab.gouv.fr/v1')
      .describe("URL de base de l'API Albert, compatible OpenAI"),
    // Contexte de 131 072 tokens pour openweight-large : il faut y loger la sortie
    // (DEFAULT_MAX_OUTPUT_TOKENS) et les consignes des prompts.
    ALBERT_MAX_INPUT_TOKENS: z.coerce
      .number()
      .int()
      .positive()
      .prefault(60000)
      .describe(
        'Taille maximale estimée, en tokens, du document envoyé au modèle Albert'
      ),
    ALBERT_MAX_CONCURRENT_CALLS: z.coerce
      .number()
      .int()
      .positive()
      .prefault(2)
      .describe(
        "Appels simultanés vers Albert API, tous imports confondus ; une étape en demande jusqu'à 5, mais la vraie limite reste le quota de requêtes par minute de la clé (ALBERT_MAX_REQUESTS_PER_MINUTE)"
      ),
    ALBERT_MODEL: z
      .string()
      .optional()
      .describe(
        'Modèle Albert du palier fort, qui extrait et structure (ex : openweight-large) ; requis avec LLM_PROVIDER=albert'
      ),
    ALBERT_MODEL_LIGHT: z
      .string()
      .default('openweight-small')
      .describe(
        'Modèle Albert du palier léger, qui trie les extraits ; vide : le palier fort'
      ),
    ALBERT_MODEL_OCR: z
      .string()
      .default('openweight-ocr')
      .describe(
        "Modèle image-texte d'Albert qui transcrit les pages scannées ; vide : OCR désactivé"
      ),
    // Quota observé sur la clé : « 128000 input tokens per minute exceeded ».
    ALBERT_MAX_INPUT_TOKENS_PER_MINUTE: z.coerce
      .number()
      .int()
      .positive()
      .prefault(128000)
      .describe(
        "Tokens d'entrée par minute accordés par modèle à la clé Albert, lissés avant l'appel plutôt que subis en 429"
      ),
    // Quota observé sur la clé : « 10 requests per minute exceeded ».
    ALBERT_MAX_REQUESTS_PER_MINUTE: z.coerce
      .number()
      .int()
      .positive()
      .prefault(10)
      .describe(
        "Requêtes par minute accordées par modèle à la clé Albert, lissées avant l'appel plutôt que subies en 429"
      ),
    // Optionnel : sans valeur, le modèle garde son effort par défaut (medium
    // pour gpt-oss). Ses tokens de raisonnement, non comptés dans l'usage, se
    // prennent sur la limite de réponse.
    ALBERT_REASONING_EFFORT: z
      .enum(['low', 'medium', 'high'])
      .optional()
      .describe(
        'Effort de raisonnement du modèle Albert du palier fort (low, medium, high) ; vide : celui du modèle'
      ),
    MISTRAL_API_KEY: z
      .string()
      .optional()
      .describe(
        "Clé d'API Mistral AI (La Plateforme) de l'analyse des fiches ; sans elle, les appels Mistral échouent"
      ),
    // Optionnel : sans hôte, le balayage antivirus ne fait rien (dev sans
    // conteneur clamav, environnements de test).
    CLAMAV_HOST: z
      .string()
      .optional()
      .describe(
        "Hôte du démon clamd (réseau privé, jamais exposé) ; vide : l'analyse antivirus des fichiers est désactivée"
      ),
    CLAMAV_PORT: z.coerce
      .number()
      .int()
      .positive()
      .prefault(3310)
      .describe('Port TCP du démon clamd'),
    FICHIER_SCAN_BATCH_SIZE: z.coerce
      .number()
      .int()
      .positive()
      .prefault(50)
      .describe(
        'Objets analysés par balayage antivirus ; à relever le temps de résorber le stock existant'
      ),
    FICHIER_SCAN_MODE: z
      .enum(['audit', 'enforce'])
      .prefault('audit')
      .describe(
        "audit : verdicts consignés, rien n'est supprimé. enforce : un fichier infecté est supprimé, ses administrateurs prévenus, son dépôt refusé"
      ),
    TRAJECTOIRE_SNBC_SHEET_ID: z
      .string()
      .min(1)
      .describe(
        'Identifiant de la feuille de calcul Google Sheets pour le calcul de la trajectoire SNBC'
      ),
    TRAJECTOIRE_SNBC_XLSX_ID: z
      .string()
      .min(1)
      .describe(
        'Identifiant de la feuille de calcul Xlsx pour le téléchargement de la trajectoire SNBC en conservant les styles'
      ),
    TRAJECTOIRE_SNBC_RESULT_FOLDER_ID: z
      .string()
      .min(1)
      .describe(
        'Identifiant du dossier Google Drive pour le stockage des résultats de calcul de la trajectoire SNBC'
      ),
    // Seul l'import manuel de la trajectoire SNBC 3 s'en sert : le dépôt est
    // public, l'URL par défaut suffit et le jeton est facultatif.
    TRAJECTOIRE_SNBC3_REPOSITORY_URL: z
      .url({
        hostname: /^github\.com$/,
        error:
          'Doit être l’URL d’un dépôt github.com : l’import SNBC 3 lit les releases GitHub',
      })
      .default('https://github.com/incubateur-ademe/snbc3')
      .describe(
        'URL du dépôt GitHub snbc3 (hôte github.com) dont l’import de la trajectoire SNBC 3 lit les releases (assets de la release taguée v<version>)'
      ),
    TRAJECTOIRE_SNBC3_GITHUB_TOKEN: z
      .string()
      .optional()
      .describe(
        'Jeton GitHub facultatif pour l’import de la trajectoire SNBC 3 : élargit le quota de l’API et permet de lire un dépôt privé'
      ),
    TRAJECTOIRE_SNBC3_LOCAL_RELEASES: z
      .string()
      .optional()
      .describe(
        'Chemin d’un dossier de paquets V<version>/ de snbc3 (le releases/ d’un clone après main.py release) ; s’il est défini, l’import SNBC 3 y lit les releases plutôt que sur GitHub (dev)'
      ),
    BREVO_API_KEY: z
      .string()
      .min(1)
      .describe("Clé pour la connexion à l'api de Brevo"),
    REFERENTIEL_TE_SHEET_ID: z
      .string()
      .min(1)
      .describe(
        "Identifiant de la feuille de calcul Google Sheets pour l'import du nouveau référentiel"
      ),
    REFERENTIEL_CAE_SHEET_ID: z
      .string()
      .min(1)
      .describe(
        "Identifiant de la feuille de calcul Google Sheets pour l'import du référentiel CAE"
      ),
    REFERENTIEL_ECI_SHEET_ID: z
      .string()
      .min(1)
      .describe(
        "Identifiant de la feuille de calcul Google Sheets pour l'import du référentiel ECI"
      ),
    INDICATEUR_DEFINITIONS_SHEET_ID: z
      .string()
      .optional()
      .describe(
        "Identifiant de la feuille de calcul Google Sheets pour l'import des définitions d'indicateurs"
      ),
    // Facultative : uniquement pour la lecture des sources Grist lors d'une publication.
    GRIST_API_KEY: z
      .string()
      .optional()
      .describe(
        'Clé du compte Grist autorisé à lire les sources Électrification'
      ),
    // Facultative au boot ; requise uniquement pour préparer les lauréats depuis Grist.
    ELECTRIFICATION_LAUREATS_GRIST_DOCUMENT_ID: z
      .string()
      .regex(/^[a-zA-Z0-9_-]+$/)
      .optional(),
    PERSONNALISATION_QUESTIONS_SHEET_ID: z
      .string()
      .min(1)
      .describe(
        "Identifiant de la feuille de calcul Google Sheets pour l'import des questions de personnalisation"
      ),
    // Optionnelles au boot : sans elles, les secteurs des fiches restent
    // « en cours de calcul » au lieu de casser le démarrage du backend.
    COMMUNS_API_URL: z
      .url()
      .optional()
      .describe(
        "Url de base de l'API Communs (ex : https://api.collectivites.beta.gouv.fr), pour les secteurs réglementaires des fiches"
      ),
    COMMUNS_API_KEY: z
      .string()
      .optional()
      .describe(
        "Clé TeT de l'API Communs (Authorization: Bearer), pour les secteurs réglementaires des fiches"
      ),
    // Serveur MCP (utils/mcp) : optionnelle, le backend démarre sans elle ;
    // les outils analytiques répondent alors ANALYTICS_DATABASE_NOT_CONFIGURED.
    ANALYTICS_DATABASE_URL: z
      .string()
      .optional()
      .describe(
        'URL Postgres de la base analytique (rôle en lecture seule) interrogée par le serveur MCP'
      ),
    ANALYTICS_DATABASE_SSL_ROOT_CERT: z
      .string()
      .optional()
      .describe(
        "CA (PEM) de la base analytique, pour un TLS vérifié face à un certificat auto-signé (RDB Scaleway). L'URL ne doit alors pas porter de sslmode."
      ),
    // Outils « support » du serveur MCP : optionnels, sans eux ces outils
    // répondent CRISP_NOT_CONFIGURED. Jeton REST Crisp de niveau `website`.
    CRISP_API_IDENTIFIER: z
      .string()
      .optional()
      .describe('Identifiant du jeton API Crisp (lecture des conversations)'),
    CRISP_API_KEY: z
      .string()
      .optional()
      .describe('Clé du jeton API Crisp (lecture des conversations)'),
    CRISP_DELETE_API_IDENTIFIER: z
      .string()
      .optional()
      .describe(
        "Identifiant du jeton API Crisp (scopes website:people:profiles, website:people:conversations, website:conversation:sessions) pour supprimer les données d'un compte effacé"
      ),
    CRISP_DELETE_API_KEY: z
      .string()
      .optional()
      .describe(
        'Clé du jeton API Crisp de suppression ; sans elle, la purge Crisp répond CRISP_NOT_CONFIGURED'
      ),
    AIRTABLE_DELETE_ACCESS_TOKEN: z
      .string()
      .optional()
      .describe(
        "Jeton Airtable (data.records:read et data.records:write sur les bases import et CRM) pour supprimer les enregistrements d'un compte effacé ; sans lui, la purge Airtable répond AIRTABLE_NOT_CONFIGURED"
      ),
    AIRTABLE_IMPORT_DATABASE_ID: z
      .string()
      .optional()
      .describe(
        'Base Airtable alimentée depuis la plateforme (personnes, droits)'
      ),
    AIRTABLE_CRM_PERSONNES_TABLE_ID: z
      .string()
      .optional()
      .describe('Table des personnes de la base import, par user_id'),
    AIRTABLE_CRM_DROITS_TABLE_ID: z
      .string()
      .optional()
      .describe('Table des droits de la base import, par user_id'),
    AIRTABLE_CRM_DATABASE_ID: z
      .string()
      .optional()
      .describe('Base Airtable du CRM (users, prospects)'),
    AIRTABLE_CRM_USERS_TABLE_ID: z
      .string()
      .optional()
      .describe('Table des users du CRM, par email'),
    AIRTABLE_CRM_PROSPECTS_TABLE_ID: z
      .string()
      .optional()
      .describe('Table des prospects du CRM, par Email'),
    GITHUB_API_TOKEN: z
      .string()
      .optional()
      .describe(
        "Jeton GitHub en lecture seule (dépôt public) pour les outils de lecture du code de l'assistant ; sans lui, la recherche de code répond GITHUB_NOT_CONFIGURED"
      ),
    CRISP_WEBSITE_ID: z
      .string()
      .prefault('582ff50a-5ac4-4f38-a8bc-62f51beeef89')
      .describe(
        'Espace de travail Crisp de TeT (public : il est dans le widget)'
      ),
    // Agent du backend (utils/assistant) : boucle d'appels d'outils MCP.
    ASSISTANT_MAX_MODEL_CALLS: z.coerce
      .number()
      .int()
      .positive()
      .prefault(8)
      .describe('Appels au modèle par question avant de forcer une réponse'),
    ASSISTANT_TIMEOUT_MS: z.coerce
      .number()
      .int()
      .positive()
      .prefault(120_000)
      .describe("Durée maximale de réponse de l'assistant, en millisecondes"),
    ASSISTANT_TIER: z
      .enum(['strong', 'light'])
      .prefault('strong')
      .describe(
        "Palier de modèle de l'assistant (strong : ALBERT_MODEL ou GEMINI_MODEL)"
      ),
    BACKEND_PUBLIC_URL: z
      .url()
      .optional()
      .describe(
        "URL publique de l'API (ex : https://api.territoiresentransitions.fr) pour les métadonnées OAuth du serveur MCP ; à défaut, l'en-tête Host de la requête"
      ),
    // Requis sauf si QUEUE_REDIS_URL est fourni (cf. superRefine) : le Redis
    // managé Scaleway exige utilisateur, mot de passe et TLS, que seule l'URL
    // porte.
    QUEUE_REDIS_HOST: z
      .string()
      .optional()
      .describe(
        'Host du serveur Redis pour les queues Bull, sans authentification (dev local, CI)'
      ),
    QUEUE_REDIS_URL: z
      .string()
      .optional()
      .describe(
        'URL Redis complète des queues Bull (redis:// ou rediss://user:password@host:port) ; prime sur QUEUE_REDIS_HOST et QUEUE_REDIS_PORT'
      ),
    QUEUE_REDIS_TLS_CA: z
      .string()
      .optional()
      .describe(
        'Certificat PEM du cluster Redis, épinglé en rediss:// ; requis pour un Redis managé Scaleway, dont le certificat est auto-signé'
      ),
    QUEUE_REDIS_PORT: z.coerce
      .number()
      .int()
      .positive()
      .prefault(6379)
      .describe('Port du serveur Redis pour les queues Bull'),
    PUBLIC_API_THROTTLE_TTL: z.coerce
      .number()
      .int()
      .positive()
      .prefault(60000)
      .describe('The throttle TTL in milliseconds'),
    PUBLIC_API_THROTTLE_LIMIT: z.coerce
      .number()
      .int()
      .positive()
      .prefault(100)
      .describe('The throttle limit'),
    ENV_NAME: z
      .string()
      .optional()
      .describe(
        'Environnement de déploiement (prod, preprod, staging, local, ci)'
      ),
    POSTHOG_KEY: z.string().optional().describe('The PostHog key'),
    POSTHOG_HOST: z.string().optional().describe('The PostHog host'),
    // Lecture de l'API PostHog (requêtes HogQL du serveur MCP), distincte de
    // POSTHOG_KEY qui ne sert qu'à envoyer des événements.
    POSTHOG_PERSONAL_API_KEY: z
      .string()
      .optional()
      .describe(
        'Clé API personnelle PostHog (lecture) pour les requêtes HogQL du serveur MCP'
      ),
    POSTHOG_DELETE_PERSONS_API_KEY: z
      .string()
      .optional()
      .describe(
        "Clé API personnelle PostHog (scopes person:read et person:write) pour retrouver et supprimer les personnes d'un compte effacé ; sans elle, la purge PostHog répond POSTHOG_NOT_CONFIGURED"
      ),
    POSTHOG_PROJECT_ID: z.coerce
      .number()
      .int()
      .positive()
      .prefault(12975)
      .describe('Identifiant du projet PostHog interrogé par le serveur MCP'),
    POSTHOG_API_HOST: z
      .url()
      .prefault('https://eu.posthog.com')
      .describe("Hôte de l'API PostHog interrogée par le serveur MCP"),
    SMTP_URL: z
      .string()
      .optional()
      .describe('SMTP API URL (smtp://<username>@<host>:<port>)'),
    SMTP_KEY: z.string().optional().describe('SMTP API key'),
    SMTP_FROM: z
      .string()
      .optional()
      .default('Plateforme TET <notifications@territoiresentransitions.fr>')
      .describe('SMTP sender name and address'),
    SMTP_TO_EMAIL_WHITELIST: z
      .string()
      .transform((val) => val.split(',').map((v) => v.trim()))
      .optional()
      .describe(
        'List of email addresses that are allowed to receive emails sent by the SMTP server'
      ),
    DELAY_IN_MIN_BEFORE_NOTIFY_PILOTE: z.coerce
      .number()
      .int()
      .positive()
      .prefault(15)
      .describe(
        "Délai en minutes avant envoi de la notification d'assignation comme pilote d'une action"
      ),
    // Contournement du diagnostic PCAET : même effet que le feature flag PostHog
    // `is-demarche-pcaet-bypass-diagnostic-enabled`, mais sans PostHog. Prévu
    // pour le développement local et les démonstrations, où le flag n'est pas
    // évaluable (clé PostHog absente, ou utilisateur inconnu du projet).
    DEMARCHE_PCAET_BYPASS_DIAGNOSTIC: z
      .stringbool()
      .prefault('false')
      .describe(
        'Force le contournement du diagnostic PCAET pour tous les utilisateurs de cette instance (démonstration / dev local)'
      ),
    // Notifications PCAET adressées aux conseils régionaux, en pause tant que
    // les régions ne sont pas embarquées et que la collectivité ne peut pas
    // choisir son référent PCAET ni régler ses notifications. Absente = false.
    DEMARCHE_PCAET_NOTIFICATIONS_REGIONS_ENABLED: z
      .stringbool()
      .prefault('false')
      .describe(
        'Active les notifications PCAET adressées aux conseils régionaux (en pause si false)'
      ),
    // Authentification externe OIDC — ProConnect.
    // PRO_CONNECT_ENABLED=false par défaut : les endpoints /proconnect/* sont
    // inertes (404) tant que le flag est désactivé. Les autres variables
    // sont optionnelles au boot pour ne pas casser le démarrage des
    // environnements sans ProConnect ; elles sont requises à l'usage quand le
    // flag est activé (mirroir du style GOOGLE_API_KEY / GEMINI_MODEL).
    PRO_CONNECT_ENABLED: z
      .stringbool()
      .prefault('false')
      .describe(
        'Active les endpoints OIDC ProConnect (endpoints inertes si false)'
      ),
    PRO_CONNECT_ISSUER: z
      .url()
      .optional()
      .describe(
        "Issuer OIDC ProConnect (ex : https://fca.integ01.dev-agentconnect.fr/api/v2) ; requis à l'usage"
      ),
    PRO_CONNECT_CLIENT_ID: z
      .string()
      .optional()
      .describe("Client id ProConnect ; requis à l'usage"),
    PRO_CONNECT_CLIENT_SECRET: z
      .string()
      .optional()
      .describe(
        "Client secret ProConnect (ne quitte jamais le serveur) ; requis à l'usage"
      ),
    PRO_CONNECT_REDIRECT_URI: z
      .url()
      .optional()
      .describe(
        "URI de callback déclarée auprès de ProConnect (correspondance exacte requise, ex : http://localhost:8080/proconnect/callback) ; requis à l'usage"
      ),
    PRO_CONNECT_POST_LOGOUT_REDIRECT_URI: z
      .url()
      .optional()
      .describe(
        'URI de retour après déconnexion ProConnect (déclarée auprès du provider)'
      ),
    // Authentification externe OIDC — MonCompteAdeme (MCA, second provider).
    // Même contrat que ProConnect : désactivé par défaut (endpoints inertes),
    // variables optionnelles au boot, requises à l'usage quand le flag est
    // activé. MCA est indépendant de ProConnect (on peut activer l'un sans
    // l'autre).
    MON_COMPTE_ADEME_ENABLED: z
      .stringbool()
      .prefault('false')
      .describe(
        'Active les endpoints OIDC MonCompteAdeme (endpoints inertes si false)'
      ),
    MON_COMPTE_ADEME_ISSUER: z
      .url()
      .optional()
      .describe(
        "Issuer OIDC MonCompteAdeme (ex : https://rec-fa.ademe.fr/auth/realms/integration) ; requis à l'usage"
      ),
    MON_COMPTE_ADEME_CLIENT_ID: z
      .string()
      .optional()
      .describe("Client id MonCompteAdeme ; requis à l'usage"),
    MON_COMPTE_ADEME_CLIENT_SECRET: z
      .string()
      .optional()
      .describe(
        "Client secret MonCompteAdeme (ne quitte jamais le serveur) ; requis à l'usage"
      ),
    MON_COMPTE_ADEME_REDIRECT_URI: z
      .url()
      .optional()
      .describe(
        "URI de callback déclarée auprès de MonCompteAdeme (correspondance exacte requise, ex : http://localhost:8080/api/v1/moncompteademe/callback) ; requis à l'usage"
      ),
    MON_COMPTE_ADEME_POST_LOGOUT_REDIRECT_URI: z
      .url()
      .optional()
      .describe(
        'URI de retour après déconnexion MonCompteAdeme (déclarée auprès du provider)'
      ),
    // Ticket signé du parcours OIDC (cas 3) — commun à tous les providers
    // (ProConnect puis MonCompteAdeme). Requis à l'usage dès qu'un provider OIDC
    // est activé.
    OIDC_TICKET_SECRET: z
      .string()
      .optional()
      .describe(
        "Secret de signature du ticket OIDC (claims vérifiés en attente de la réponse à la dialog de bienvenue) ; requis à l'usage"
      ),
  })
  // Fail-fast au démarrage : un provider OIDC activé (`*_ENABLED`) sans sa config
  // complète serait sinon silencieusement inerte (404) ; le ticket OIDC lèverait
  // une erreur nue à l'usage. On rend donc ces valeurs requises *conditionnellement*
  // à l'activation, sans impacter les environnements où le provider est désactivé.
  .superRefine((config, ctx) => {
    const values = config as Record<string, unknown>;

    if (!config.QUEUE_REDIS_HOST && !config.QUEUE_REDIS_URL) {
      ctx.addIssue({
        code: 'custom',
        path: ['QUEUE_REDIS_HOST'],
        message: 'QUEUE_REDIS_HOST ou QUEUE_REDIS_URL est requis',
      });
    }
    const requisParProvider: Array<[boolean, string[]]> = [
      [
        config.PRO_CONNECT_ENABLED,
        [
          'PRO_CONNECT_ISSUER',
          'PRO_CONNECT_CLIENT_ID',
          'PRO_CONNECT_CLIENT_SECRET',
          'PRO_CONNECT_REDIRECT_URI',
        ],
      ],
      [
        config.MON_COMPTE_ADEME_ENABLED,
        [
          'MON_COMPTE_ADEME_ISSUER',
          'MON_COMPTE_ADEME_CLIENT_ID',
          'MON_COMPTE_ADEME_CLIENT_SECRET',
          'MON_COMPTE_ADEME_REDIRECT_URI',
        ],
      ],
    ];

    for (const [enabled, fields] of requisParProvider) {
      if (!enabled) continue;
      for (const field of fields) {
        if (!values[field]) {
          ctx.addIssue({
            code: 'custom',
            path: [field],
            message: `${field} est requis quand le provider OIDC associé est activé`,
          });
        }
      }
    }

    if (
      (config.PRO_CONNECT_ENABLED || config.MON_COMPTE_ADEME_ENABLED) &&
      !config.OIDC_TICKET_SECRET
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['OIDC_TICKET_SECRET'],
        message:
          'OIDC_TICKET_SECRET est requis quand un provider OIDC est activé',
      });
    }
  });
export type BackendConfigurationType = z.infer<
  typeof backendConfigurationSchema
>;
