# --- Manifeste des variables d'environnement ---
#
# LA liste des variables de chaque application, par environnement. Deux formes
# d'entrée, exclusives :
#
#   CLE = { value = "…" }                    en clair, versionné, relu en PR
#   CLE = { secret = "nom", multiline = … }  lu dans Secret Manager à l'apply :
#                                             tet-<env>-<nom> dans /coolify-env/<env>
#
# Le manifeste est public par construction (plan, outputs, logs CI) : jamais de
# valeur secrète en `value`. Les préconditions de env-push.tf le vérifient.
#
# Pas de variables partagées Coolify ({{environment.X}}) : une valeur commune à
# plusieurs applications vit dans un seul secret, lu pour chacune. Rotation et
# déduplication se font dans Secret Manager, sans référence à résoudre côté
# Coolify, donc sans risque de chaîne non interpolée au boot.
#
# Ne figurent ici que les clés requises par le code ou qui s'écartent de leur
# défaut. Références : apps/backend/src/utils/config/configuration.model.ts,
# packages/api/src/public-env.ts, apps/app/src/utils/runtime-env/.

locals {
  # Valeurs littérales propres à chaque environnement, réutilisées par
  # plusieurs applications : une seule source, ici.
  coolify_env_settings = {
    preprod = {
      secret_project_id = var.project_id
      env_name          = "preprod"
      app_url           = local.application_environments_catalog.preprod.domains.app[0]
      backend_url       = local.application_environments_catalog.preprod.domains.backend[0]
      site_url          = local.application_environments_catalog.preprod.domains.site[0]
      supabase_url      = "https://${local.service_environments_catalog.preprod.supabase_api_host}"
      # Nom propre à l'environnement : avec GoTrue self-hosté, le nom par défaut
      # (sb-supabase-api-auth-token) est le même partout, et les sessions des
      # environnements s'écrasent sur le domaine racine.
      supabase_auth_cookie_name = "sb-tet-preprod-auth-token"
      crisp_website_id          = "96fe7866-d005-4623-80b1-bd772e99855c"
      axeptio_id                = "65ef34473dcae5d0c7a47699"
      strapi_url                = "https://phenomenal-trust-ee3da2c906.strapiapp.com"
    }
    # Secrets dans le projet tet-prod, celui du serveur. Phase 2 de la bascule
    # (doc/plans/2026-05-15-001-…, « Stratégie de bascule ») : base, auth et
    # fichiers sur Scaleway (RDB, supabase-api, Object Storage).
    prod = {
      secret_project_id = local.server_key_project_ids.prod
      env_name          = "prod"
      app_url           = replace(local.application_environments_catalog.prod.domains.app[0], "/^https?:/", "https:")
      backend_url       = replace(local.application_environments_catalog.prod.domains.backend[0], "/^https?:/", "https:")
      site_url          = replace(local.application_environments_catalog.prod.domains.site[0], "/^https?:/", "https:")
      supabase_url      = "https://${local.service_environments_catalog.prod.supabase_api_host}"
      # Nom hérité de Supabase Cloud, gardé tel quel : en changer déconnecterait
      # tout le monde, même avec le même JWT secret.
      supabase_auth_cookie_name = "__Host-sb-rlarzronkgoyvtdkltqy-auth-token"
      crisp_website_id          = "582ff50a-5ac4-4f38-a8bc-62f51beeef89"
      axeptio_id                = "65ef34473dcae5d0c7a47699"
      strapi_url                = "https://phenomenal-trust-ee3da2c906.strapiapp.com"
    }
  }

  coolify_env_posthog_host = "https://p.territoiresentransitions.fr"

  # Secrets écrits par le stack du tier (infra/<tier>/coolify-env-secrets.tf) :
  # ce stack ne crée pas leur coquille.
  coolify_env_derived_secrets = [
    "supabase-database-url", "gotrue-db-database-url", "storage-db-database-url",
    "queue-redis-url", "queue-redis-tls-ca", "postgres-tls-ca",
    "cockpit-token", "cockpit-metrics-push-url", "cockpit-logs-push-url",
    "rencontres-s3-access-key-id", "rencontres-s3-secret-access-key",
    "storage-files-s3-access-key-id", "storage-files-s3-secret-access-key",
  ]

  # Fournies par l'image ou par le déploiement : les poser dans Coolify
  # écraserait le ENV de l'image (/version figé sur un vieux SHA, healthcheck
  # menteur) ou produirait un diff à chaque apply.
  coolify_env_image_provided_keys = [
    "GIT_SHORT_HASH", "GIT_COMMIT_TIMESTAMP", "APPLICATION_VERSION",
    "GIT_COMMIT_SHORT_SHA", "DEPLOYMENT_TIMESTAMP",
    "NODE_ENV", "PORT", "HOSTNAME", "LANG",
  ]

  # Entrées identiques dans tous les environnements, par application, fusionnées
  # (merge) dans chaque manifeste, qui garde la main en cas de clé en double.
  # Un `secret` reste propre à l'environnement : tet-<env>-<nom>.
  coolify_env_common = {
    backend = {
      ALBERT_API_KEY                             = { secret = "albert-api-key" }
      ALBERT_MODEL                               = { value = "openweight-large" }
      GRIST_API_KEY                              = { secret = "grist-api-key" }
      ELECTRIFICATION_LAUREATS_GRIST_DOCUMENT_ID = { value = "mmaV6245VHYR" }
    }

    aldo = {
      ALDO_EMAIL       = { value = "aldo@ademe.fr" }
      GOOGLE_SHEETS_ID = { value = "1utt1PDrsTXpIpGPIxm5W4HPXH2EZNghAOsPpbZ67swU" }
      # Clé de compte de service : JSON indenté, tel que Google le fournit.
      GOOGLE_SHEETS_CREDENTIALS = { secret = "aldo-google-sheets-credentials", multiline = true }
      SIB_API_KEY               = { secret = "aldo-brevo-api-key" }
      SLACK_COMMUNITY_URL       = { value = "https://join.slack.com/t/opencarbonpractice/shared_invite/zt-3gmnrmvcg-PNPWejQ8fLSHfIsQHtqoEQ" }
    }

    # Variables lues par l'entrypoint de l'image officielle (applications.tf).
    clamav = {
      # 25M par défaut, sous la limite de taille de Storage.
      CLAMD_CONF_StreamMaxLength = { value = "60M" }
      # Sans quoi clamd garde deux bases en mémoire pendant un rechargement,
      # sur un serveur partagé. L'analyse attend la fin du rechargement.
      CLAMD_CONF_ConcurrentDatabaseReload = { value = "no" }
      FRESHCLAM_CHECKS                    = { value = "24" }
    }

    # Tâches de db-tasks.tf (db-backup en prod, db-restore en preprod). Export anonymisé (bucket de l'output
    # prod_anon_bucket_name de infra/data) : une clé par environnement, d'une
    # application IAM distincte, en prod celle qui dépose, en preprod celle
    # qui lit. Une clé d'écriture sur le serveur nonprod permettrait d'y
    # déposer un faux export. PGSSLMODE : chiffré, sans vérifier le
    # certificat auto-signé de la RDB (réseau privé).
    db-task = {
      PROD_ANON_BUCKET                = { value = "tet-prod-anon" }
      PROD_ANON_REGION                = { value = "fr-par" }
      PROD_ANON_ENDPOINT_URL          = { value = "https://s3.fr-par.scw.cloud" }
      PROD_ANON_AWS_ACCESS_KEY_ID     = { secret = "prod-anon-s3-access-key-id" }
      PROD_ANON_AWS_SECRET_ACCESS_KEY = { secret = "prod-anon-s3-secret-access-key" }
      RESTORE_ENCRYPTED_PASSWORD      = { secret = "restore-encrypted-password" }
      PGSSLMODE                       = { value = "require" }
    }

    # Variables du compose infra/observability/alloy/docker-compose.yml,
    # complétées par serveur dans services.tf (alloy_env_manifests).
    # Token et URL de push : Cockpit du projet de l'environnement, écrits par
    # le stack du tier (infra/nonprod ou infra/prod, observability.tf).
    alloy = {
      COCKPIT_TOKEN            = { secret = "cockpit-token" }
      COCKPIT_METRICS_PUSH_URL = { secret = "cockpit-metrics-push-url" }
      COCKPIT_LOGS_PUSH_URL    = { secret = "cockpit-logs-push-url" }
    }

    # Repris du service Koyeb <env>-tools-autom-api/tools, sans ce qui n'est
    # plus lu (MATTERMOST_*, GITHUB_WEBHOOK_SECRET, NOTION_BUG_*_ID
    # hors support, CALENDLY_SESSIONS_DEMO). Référence :
    # apps/tools/src/config/configuration.model.ts.
    #
    # ENABLE_CRON_JOBS volontairement absente : son absence coupe les tâches
    # planifiées (z.stringbool, défaut false). Elle n'entre en
    # prod qu'à l'étape de la bascule qui les coupe sur Koyeb (doc/plans/
    # 2026-05-15-001-…, « Phase 1 ») : jamais sur les deux hébergements à la fois.
    tools = {
      # Clé service role : tools appelle le backend en service.
      TET_API_TOKEN = { secret = "supabase-service-role-key" }

      # Redis du backend : tools consomme sa file webhook-notifications.
      QUEUE_REDIS_URL    = { secret = "queue-redis-url" }
      QUEUE_REDIS_TLS_CA = { secret = "queue-redis-tls-ca", multiline = true }

      CRISP_TOKEN_IDENTIFIER         = { secret = "tools-crisp-token-identifier" }
      CRISP_TOKEN_KEY                = { secret = "tools-crisp-token-key" }
      NOTION_TOKEN                   = { secret = "tools-notion-token" }
      NOTION_BUG_SUPPORT_DATABASE_ID = { secret = "tools-notion-bug-support-database-id" }
      NOTION_BUG_TEMPLATE_ID         = { secret = "tools-notion-bug-template-id" }
      NOTION_SUPPORT_TEMPLATE_ID     = { secret = "tools-notion-support-template-id" }
      # JSON compacté (jq -c .) avant dépôt, comme gcloud-service-account-key.
      EXTERNAL_SYSTEM_SECRET_MAP = { secret = "tools-external-system-secret-map" }

      # Identifiants Airtable : en secrets sur Koyeb, repris tels quels.
      AIRTABLE_PERSONAL_ACCESS_TOKEN               = { secret = "tools-airtable-personal-access-token" }
      AIRTABLE_IMPORT_DATABASE_ID                  = { secret = "tools-airtable-import-database-id" }
      AIRTABLE_CRM_DATABASE_ID                     = { secret = "tools-airtable-crm-database-id" }
      AIRTABLE_CRM_DATABASE_COLLECTIVITES_TABLE_ID = { value = "tblGnZF1U12YCheyo" }
      AIRTABLE_CRM_FEEDBACKS_TABLE_ID              = { secret = "tools-airtable-crm-feedbacks-table-id" }
      AIRTABLE_CRM_USERS_TABLE_ID                  = { secret = "tools-airtable-crm-users-table-id" }
      AIRTABLE_CRM_PROSPECTS_TABLE_ID              = { secret = "tools-airtable-crm-prospects-table-id" }
      AIRTABLE_CRM_COLLECTIVITES_TABLE_ID          = { secret = "tools-airtable-crm-collectivites-table-id" }
      AIRTABLE_CRM_PERSONNES_TABLE_ID              = { secret = "tools-airtable-crm-personnes-table-id" }
      AIRTABLE_CRM_DROITS_TABLE_ID                 = { secret = "tools-airtable-crm-droits-table-id" }
      AIRTABLE_CRM_LABELLISATIONS_TABLE_ID         = { secret = "tools-airtable-crm-labellisations-table-id" }
      AIRTABLE_CRM_USAGES_TABLE_ID                 = { secret = "tools-airtable-crm-usages-table-id" }
      AIRTABLE_CRM_INDICATEURS_TABLE_ID            = { secret = "tools-airtable-crm-indicateurs-table-id" }
      AIRTABLE_CRM_PLANS_TABLE_ID                  = { secret = "tools-airtable-crm-plans-table-id" }

      CALENDLY_ACCESS_TOKEN = { secret = "tools-calendly-access-token" }
      SIRENE_API_KEY        = { secret = "tools-sirene-api-key" }
      SIRENE_API_URL        = { secret = "tools-sirene-api-url" }
      CONNECT_URL           = { secret = "tools-connect-url" }
      CONNECT_CLIENT_ID     = { secret = "tools-connect-client-id" }
      CONNECT_CLIENT_SECRET = { secret = "tools-connect-client-secret" }

      POSTHOG_HOST = { value = local.coolify_env_posthog_host }
      POSTHOG_KEY  = { secret = "posthog-key" }

      OTEL_EXPORTER_OTLP_ENDPOINT = { value = "https://eu.i.posthog.com/i" }
      OTEL_SERVICE_NAME           = { value = "tools" }
    }
  }

  # URL publique d'une application Git, toujours en https : même tant que le
  # domaine est déclaré en http:// avant la bascule DNS.
  git_application_urls = {
    for id, a in local.git_applications_catalog : id => replace(a.domains[0], "/^https?:/", "https:")
  }

  # Manifestes écrits à la main. Ceux d'Alloy sont générés (services.tf) et
  # fusionnés plus bas, dans coolify_env_manifests.
  coolify_env_app_manifests = {
    preprod = {
      app = {
        ENV_NAME     = { value = local.coolify_env_settings.preprod.env_name }
        APP_URL      = { value = local.coolify_env_settings.preprod.app_url }
        BACKEND_URL  = { value = local.coolify_env_settings.preprod.backend_url }
        SITE_URL     = { value = local.coolify_env_settings.preprod.site_url }
        SUPABASE_URL = { value = local.coolify_env_settings.preprod.supabase_url }
        # Identique côté backend, qui lit ce cookie.
        SUPABASE_AUTH_COOKIE_NAME = { value = local.coolify_env_settings.preprod.supabase_auth_cookie_name }
        # Appels navigateur → backend par l'origine de l'app (app.…/api, cf.
        # applications.tf).
        BACKEND_BROWSER_URL = { value = local.coolify_env_settings.preprod.app_url }
        CRISP_WEBSITE_ID    = { value = local.coolify_env_settings.preprod.crisp_website_id }
        POSTHOG_HOST        = { value = local.coolify_env_posthog_host }
        SUPABASE_ANON_KEY   = { secret = "supabase-anon-key" }
        POSTHOG_KEY         = { secret = "posthog-key" }
      }

      backend = merge(local.coolify_env_common.backend, {
        ENV_NAME                  = { value = local.coolify_env_settings.preprod.env_name }
        APP_URL                   = { value = local.coolify_env_settings.preprod.app_url }
        BACKEND_PUBLIC_URL        = { value = local.coolify_env_settings.preprod.backend_url }
        SUPABASE_URL              = { value = local.coolify_env_settings.preprod.supabase_url }
        SUPABASE_AUTH_COOKIE_NAME = { value = local.coolify_env_settings.preprod.supabase_auth_cookie_name }

        SUPABASE_DATABASE_URL           = { secret = "supabase-database-url" }
        SUPABASE_DATABASE_SSL_ROOT_CERT = { secret = "postgres-tls-ca", multiline = true }

        # Base de stats du tier data, lue par son endpoint public (ACL sur l'IP
        # du serveur) : outputs backend_reader_public_connection_uri et pg_tls_ca
        # de infra/data, déposés à la main (autre stack, autre Team Coolify).
        ANALYTICS_DATABASE_URL           = { secret = "analytics-database-url" }
        ANALYTICS_DATABASE_SSL_ROOT_CERT = { secret = "analytics-database-tls-ca", multiline = true }
        SUPABASE_JWT_SECRET              = { secret = "supabase-jwt-secret" }
        SUPABASE_SERVICE_ROLE_KEY        = { secret = "supabase-service-role-key" }
        SUPABASE_ANON_KEY                = { secret = "supabase-anon-key" }

        # Migrations Sqitch au démarrage du conteneur (apps/backend/docker-entrypoint.sh).
        RUN_MIGRATIONS = { value = "true" }

        QUEUE_REDIS_URL    = { secret = "queue-redis-url" }
        QUEUE_REDIS_TLS_CA = { secret = "queue-redis-tls-ca", multiline = true }

        # JSON compacté (jq -c .) avant dépôt : une ligne évite tout aller-retour
        # de retours à la ligne à travers le .env généré par Coolify.
        GCLOUD_SERVICE_ACCOUNT_KEY = { secret = "gcloud-service-account-key" }
        GOOGLE_CLOUD_PROJECT       = { value = "tet-gcloud" }
        GOOGLE_CLOUD_LOCATION      = { value = "eu" }
        GEMINI_MODEL               = { value = "gemini-3.5-flash" }

        TRAJECTOIRE_SNBC_SHEET_ID           = { value = "1JsZyIVCa0qn2wGzilUeVUZ3hHm1GiIWA0DRwbtwguGQ" }
        TRAJECTOIRE_SNBC_XLSX_ID            = { value = "1EYPH3_rsJQFn0pZ1ONCQWlUeMUCyp6S3" }
        TRAJECTOIRE_SNBC_RESULT_FOLDER_ID   = { value = "1mxoT-dROWbr_RzaZzfJ78gbnkPqfHglX" }
        REFERENTIEL_TE_SHEET_ID             = { value = "13HGNkJez8wiLpjQEoKS_C1ibYIrHPEYCS5I6lP9F_gs" }
        REFERENTIEL_CAE_SHEET_ID            = { value = "1c8cPHSSulW8SAraqmVq1zH3hOQDYQB6yRa9w8Q1zdzE" }
        REFERENTIEL_ECI_SHEET_ID            = { value = "1obiQ6ijwvjmJoHuMeE0O1pKaz2eqbt43iFr7xYbc4oA" }
        INDICATEUR_DEFINITIONS_SHEET_ID     = { value = "1im08NvNBGsVb-xB2Lmh-3sgKO7Tje7jUAYQOCNixnuM" }
        PERSONNALISATION_QUESTIONS_SHEET_ID = { value = "14zHHgti8nkDI7URZ6VTaJ4ARLr9SJAtOHnQtjs41AYA" }

        BREVO_API_KEY = { secret = "brevo-api-key" }

        POSTHOG_HOST = { value = local.coolify_env_posthog_host }
        POSTHOG_KEY  = { secret = "posthog-key" }

        # Les deux URI doivent être déclarées chez l'ADEME pour ce client.
        MON_COMPTE_ADEME_ENABLED                  = { value = "true" }
        MON_COMPTE_ADEME_ISSUER                   = { value = "https://preprod-fa.ademe.fr/auth/realms/master" }
        MON_COMPTE_ADEME_CLIENT_ID                = { value = "preprod-territoiresentransitions" }
        MON_COMPTE_ADEME_CLIENT_SECRET            = { secret = "mon-compte-ademe-client-secret" }
        MON_COMPTE_ADEME_REDIRECT_URI             = { value = "${local.coolify_env_settings.preprod.backend_url}/api/v1/moncompteademe/callback" }
        MON_COMPTE_ADEME_POST_LOGOUT_REDIRECT_URI = { value = "${local.coolify_env_settings.preprod.backend_url}/api/v1/moncompteademe/logout/callback" }
        OIDC_TICKET_SECRET                        = { secret = "oidc-ticket-secret" }

        # Lues par le SDK OpenTelemetry (utils/telemetry-init.ts), pas par le
        # schéma de configuration. L'authentification vient de POSTHOG_KEY.
        OTEL_EXPORTER_OTLP_ENDPOINT = { value = "https://eu.i.posthog.com/i" }
        OTEL_SERVICE_NAME           = { value = "backend" }
        OTEL_RESOURCE_ATTRIBUTES    = { value = "deployment.environment.name=preprod" }

        # Emails vers le Mailpit du serveur (applications.tf), par son alias
        # réseau. Mailpit accepte n'importe quels identifiants : ceux-ci ne
        # sont là que parce qu'EmailService en exige.
        SMTP_URL  = { value = "smtp://tet@mailpit:1025" }
        SMTP_KEY  = { value = "mailpit" }
        SMTP_FROM = { value = "Territoires en Transitions <notifications@territoiresentransitions.fr>" }

        # clamd du serveur (applications.tf), par son alias réseau. Port 3310 par
        # défaut. Mode audit par défaut : rien n'est supprimé.
        CLAMAV_HOST = { value = "clamav" }
      })

      # Toute la configuration du site est lue au runtime, comme pour l'app
      # (cf. packages/api/src/public-env.ts) : une seule image tet-site:<sha>
      # pour tous les environnements.
      site = {
        ENV_NAME         = { value = local.coolify_env_settings.preprod.env_name }
        APP_URL          = { value = local.coolify_env_settings.preprod.app_url }
        BACKEND_URL      = { value = local.coolify_env_settings.preprod.backend_url }
        SITE_URL         = { value = local.coolify_env_settings.preprod.site_url }
        CRISP_WEBSITE_ID = { value = local.coolify_env_settings.preprod.crisp_website_id }
        AXEPTIO_ID       = { value = local.coolify_env_settings.preprod.axeptio_id }
        STRAPI_URL       = { value = local.coolify_env_settings.preprod.strapi_url }
        STRAPI_KEY       = { secret = "strapi-key" }
        POSTHOG_HOST     = { value = local.coolify_env_posthog_host }
        POSTHOG_KEY      = { secret = "posthog-key" }
        PCAET_LAUNCHED   = { value = "true" }
      }

      # Variables du compose infra/nonprod/supabase-api/docker-compose.yml :
      # toutes ses ${VAR} sauf STACK_ENV et SUPABASE_API_HOST, substitués dans
      # le compose par services.tf (labels Traefik). Le manifeste fait autorité.
      supabase-api = {
        # Aussi {{ .SiteURL }} des templates d'email : liens vers /login et
        # /signup de l'app.
        GOTRUE_SITE_URL = { value = local.coolify_env_settings.preprod.app_url }
        GOTRUE_URI_ALLOW_LIST = { value = join(",", [
          local.coolify_env_settings.preprod.app_url,
          local.coolify_env_settings.preprod.backend_url,
          local.coolify_env_settings.preprod.site_url,
        ]) }

        # Le même secret que le backend : un JWT signé par GoTrue doit passer
        # chez Storage et chez le backend.
        SUPABASE_JWT_SECRET       = { secret = "supabase-jwt-secret" }
        SUPABASE_ANON_KEY         = { secret = "supabase-anon-key" }
        SUPABASE_SERVICE_ROLE_KEY = { secret = "supabase-service-role-key" }

        GOTRUE_DB_DATABASE_URL   = { secret = "gotrue-db-database-url" }
        GOTRUE_DB_SSL_ROOT_CERT  = { secret = "postgres-tls-ca", multiline = true }
        STORAGE_DB_DATABASE_URL  = { secret = "storage-db-database-url" }
        STORAGE_DB_SSL_ROOT_CERT = { secret = "postgres-tls-ca", multiline = true }

        # Mailpit du serveur (applications.tf), par l'IP privée : GoTrue n'est
        # pas sur le réseau coolify. Sans SMTP_USER / SMTP_PASS : sans TLS, le
        # client SMTP de Go (PlainAuth) refuse de s'authentifier hors
        # localhost. En prod : Brevo (smtp-relay.brevo.com, port 2525 tant que
        # Scaleway bloque 25/465/587), avec identifiants.
        SMTP_HOST         = { value = local.nonprod_private_ip }
        SMTP_PORT         = { value = "1025" }
        SMTP_SENDER_EMAIL = { value = "notifications@territoiresentransitions.fr" }
        SMTP_SENDER_NAME  = { value = "Territoires en Transitions (${local.coolify_env_settings.preprod.env_name})" }

        # Bucket de infra/nonprod/storage.tf, clé IAM de storage.tf, rangée à la main.
        SCW_S3_BUCKET         = { value = "tet-preprod-storage" }
        SCW_ACCESS_KEY_ID     = { secret = "supabase-storage-s3-access-key-id" }
        SCW_SECRET_ACCESS_KEY = { secret = "supabase-storage-s3-secret-access-key" }
      }

      # Application Git (git-applications.tf). BASE_URL forme les liens
      # absolus du sitemap et de l'export Excel (aldo#215).
      aldo = merge(local.coolify_env_common.aldo, {
        BASE_URL = { value = local.git_application_urls["preprod/aldo"] }
      })

      # Mêmes base (supabase-database-url) et Redis que le backend. Tâches
      # planifiées coupées : elles synchronisent Airtable, Calendly, Connect et
      # PostHog, comptes de prod compris.
      tools = merge(local.coolify_env_common.tools, {
        ENV_NAME                        = { value = local.coolify_env_settings.preprod.env_name }
        APP_URL                         = { value = local.coolify_env_settings.preprod.app_url }
        TET_API_URL                     = { value = local.coolify_env_settings.preprod.backend_url }
        SUPABASE_DATABASE_URL           = { secret = "supabase-database-url" }
        SUPABASE_DATABASE_SSL_ROOT_CERT = { secret = "postgres-tls-ca", multiline = true }
        OTEL_RESOURCE_ATTRIBUTES        = { value = "deployment.environment.name=preprod" }
      })

      # SMTP sans mot de passe, comme en preview : GoTrue ne peut pas
      # s'authentifier sans TLS, et le port n'est joignable que du réseau
      # privé. Seule l'interface web est protégée : mailpit-auth vaut
      # « tet:<mot de passe> ».
      mailpit = {
        MP_SMTP_AUTH_ACCEPT_ANY     = { value = "true" }
        MP_SMTP_AUTH_ALLOW_INSECURE = { value = "true" }
        MP_UI_AUTH                  = { secret = "mailpit-auth" }
        # Volume non persistant : la boîte se vide au redéploiement.
        MP_MAX_MESSAGES = { value = "5000" }
      }

      clamav = local.coolify_env_common.clamav

      # Restauration de l'export anonymisé de la prod (mot de passe de tous
      # les comptes : le hash bcrypt de restore-encrypted-password).
      db-restore = merge(local.coolify_env_common["db-task"], {
        TO_DB_URL                       = { secret = "supabase-database-url" }
        STORAGE_FILES_ACCESS_KEY_ID     = { secret = "supabase-storage-s3-access-key-id" }
        STORAGE_FILES_SECRET_ACCESS_KEY = { secret = "supabase-storage-s3-secret-access-key" }
        STORAGE_FILES_PRIVATE_KEY       = { secret = "storage-files-private-key", multiline = true }
      })
    }

    prod = {
      app = {
        ENV_NAME                  = { value = local.coolify_env_settings.prod.env_name }
        APP_URL                   = { value = local.coolify_env_settings.prod.app_url }
        BACKEND_URL               = { value = local.coolify_env_settings.prod.backend_url }
        SITE_URL                  = { value = local.coolify_env_settings.prod.site_url }
        SUPABASE_URL              = { value = local.coolify_env_settings.prod.supabase_url }
        SUPABASE_AUTH_COOKIE_NAME = { value = local.coolify_env_settings.prod.supabase_auth_cookie_name }
        BACKEND_BROWSER_URL       = { value = local.coolify_env_settings.prod.app_url }
        CRISP_WEBSITE_ID          = { value = local.coolify_env_settings.prod.crisp_website_id }
        POSTHOG_HOST              = { value = local.coolify_env_posthog_host }
        SUPABASE_ANON_KEY         = { secret = "supabase-anon-key" }
        POSTHOG_KEY               = { secret = "posthog-key" }
      }

      # Repris du service Koyeb prod-backend/backend, sans ce qui n'est plus lu
      # (DATABASE_URL) ni les valeurs par défaut du schéma.
      backend = merge(local.coolify_env_common.backend, {
        ENV_NAME                  = { value = local.coolify_env_settings.prod.env_name }
        APP_URL                   = { value = local.coolify_env_settings.prod.app_url }
        BACKEND_PUBLIC_URL        = { value = local.coolify_env_settings.prod.backend_url }
        SUPABASE_URL              = { value = local.coolify_env_settings.prod.supabase_url }
        SUPABASE_AUTH_COOKIE_NAME = { value = local.coolify_env_settings.prod.supabase_auth_cookie_name }

        SUPABASE_DATABASE_URL           = { secret = "supabase-database-url" }
        SUPABASE_DATABASE_SSL_ROOT_CERT = { secret = "postgres-tls-ca", multiline = true }
        SUPABASE_JWT_SECRET             = { secret = "supabase-jwt-secret" }
        SUPABASE_SERVICE_ROLE_KEY       = { secret = "supabase-service-role-key" }
        SUPABASE_ANON_KEY               = { secret = "supabase-anon-key" }

        # Base de stats Koyeb tant que les calculs du data analyst ne tournent
        # pas sur le tier data (tet-stats-pg figée au 2026-11-27). Ensuite :
        # URL de tet-stats-pg et ANALYTICS_DATABASE_SSL_ROOT_CERT, comme en
        # preprod.
        ANALYTICS_DATABASE_URL = { secret = "analytics-database-url" }

        # Backend Koyeb en pause depuis la bascule DNS (2026-12-06) : les
        # migrations passent désormais par l'entrypoint, comme en preprod.
        RUN_MIGRATIONS = { value = "true" }

        # Redis Scaleway, partagé avec tools : les deux changent de Redis
        # ensemble (file webhook-notifications). tools sur Coolify, branchée sur
        # ce Redis, est donc un prérequis de la bascule DNS du backend : sans
        # elle, les jobs de cette file ne sont jamais traités.
        QUEUE_REDIS_URL    = { secret = "queue-redis-url" }
        QUEUE_REDIS_TLS_CA = { secret = "queue-redis-tls-ca", multiline = true }

        GCLOUD_SERVICE_ACCOUNT_KEY  = { secret = "gcloud-service-account-key" }
        GOOGLE_CLOUD_PROJECT        = { value = "tet-gcloud" }
        GOOGLE_CLOUD_LOCATION       = { value = "eu" }
        GEMINI_MODEL                = { value = "gemini-3.5-flash" }
        ALBERT_MAX_CONCURRENT_CALLS = { value = "5" }
        # Analyse nocturne des fiches (tâche analyze-fiches, applications.tf).
        MISTRAL_API_KEY = { secret = "mistral-api-key" }

        TRAJECTOIRE_SNBC_SHEET_ID           = { value = "1JsZyIVCa0qn2wGzilUeVUZ3hHm1GiIWA0DRwbtwguGQ" }
        TRAJECTOIRE_SNBC_XLSX_ID            = { value = "1EYPH3_rsJQFn0pZ1ONCQWlUeMUCyp6S3" }
        TRAJECTOIRE_SNBC_RESULT_FOLDER_ID   = { value = "1VJ_-iUK8emArszdPO_Gh7r3LRdb55BWZ" }
        REFERENTIEL_TE_SHEET_ID             = { value = "13HGNkJez8wiLpjQEoKS_C1ibYIrHPEYCS5I6lP9F_gs" }
        REFERENTIEL_CAE_SHEET_ID            = { value = "1c8cPHSSulW8SAraqmVq1zH3hOQDYQB6yRa9w8Q1zdzE" }
        REFERENTIEL_ECI_SHEET_ID            = { value = "1obiQ6ijwvjmJoHuMeE0O1pKaz2eqbt43iFr7xYbc4oA" }
        INDICATEUR_DEFINITIONS_SHEET_ID     = { value = "1im08NvNBGsVb-xB2Lmh-3sgKO7Tje7jUAYQOCNixnuM" }
        PERSONNALISATION_QUESTIONS_SHEET_ID = { value = "14zHHgti8nkDI7URZ6VTaJ4ARLr9SJAtOHnQtjs41AYA" }

        COMMUNS_API_URL = { secret = "communs-api-url" }
        COMMUNS_API_KEY = { secret = "communs-api-key" }

        BREVO_API_KEY = { secret = "brevo-api-key" }

        POSTHOG_HOST             = { value = local.coolify_env_posthog_host }
        POSTHOG_KEY              = { secret = "posthog-key" }
        POSTHOG_PERSONAL_API_KEY = { secret = "posthog-personal-api-key" }
        CRISP_API_IDENTIFIER     = { secret = "crisp-api-identifier" }
        CRISP_API_KEY            = { secret = "crisp-api-key" }
        GITHUB_API_TOKEN         = { secret = "github-api-token" }

        # URI déclarées chez l'ADEME pour ce client : sur l'origine de l'app.
        MON_COMPTE_ADEME_ENABLED                  = { value = "true" }
        MON_COMPTE_ADEME_ISSUER                   = { value = "https://moncompte.ademe.fr/auth/realms/master" }
        MON_COMPTE_ADEME_CLIENT_ID                = { value = "prod-territoiresentransitions" }
        MON_COMPTE_ADEME_CLIENT_SECRET            = { secret = "mon-compte-ademe-client-secret" }
        MON_COMPTE_ADEME_REDIRECT_URI             = { value = "${local.coolify_env_settings.prod.app_url}/api/v1/moncompteademe/callback" }
        MON_COMPTE_ADEME_POST_LOGOUT_REDIRECT_URI = { value = "${local.coolify_env_settings.prod.app_url}/api/v1/moncompteademe/logout/callback" }
        OIDC_TICKET_SECRET                        = { secret = "oidc-ticket-secret" }

        OTEL_EXPORTER_OTLP_ENDPOINT = { value = "https://eu.i.posthog.com/i" }
        OTEL_SERVICE_NAME           = { value = "backend" }
        OTEL_RESOURCE_ATTRIBUTES    = { value = "deployment.environment.name=prod" }

        # Brevo. smtp-url porte l'identifiant : smtp://<login>@smtp-relay.brevo.com:2525
        # tant que Scaleway bloque 25/465/587 sur tet-prod.
        SMTP_URL  = { secret = "smtp-url" }
        SMTP_KEY  = { secret = "smtp-key" }
        SMTP_FROM = { value = "Territoires en Transitions <notifications@territoiresentransitions.fr>" }

        # clamd du serveur (applications.tf), par son alias réseau. Mode audit,
        # lot repris de Koyeb.
        CLAMAV_HOST             = { value = "clamav" }
        FICHIER_SCAN_BATCH_SIZE = { value = "2000" }
      })

      site = {
        ENV_NAME         = { value = local.coolify_env_settings.prod.env_name }
        APP_URL          = { value = local.coolify_env_settings.prod.app_url }
        BACKEND_URL      = { value = local.coolify_env_settings.prod.backend_url }
        SITE_URL         = { value = local.coolify_env_settings.prod.site_url }
        CRISP_WEBSITE_ID = { value = local.coolify_env_settings.prod.crisp_website_id }
        AXEPTIO_ID       = { value = local.coolify_env_settings.prod.axeptio_id }
        STRAPI_URL       = { value = local.coolify_env_settings.prod.strapi_url }
        STRAPI_KEY       = { secret = "strapi-key" }
        POSTHOG_HOST     = { value = local.coolify_env_posthog_host }
        POSTHOG_KEY      = { secret = "posthog-key" }
        PCAET_LAUNCHED   = { value = "true" }
      }

      # Même compose et mêmes clés que la preprod.
      supabase-api = {
        GOTRUE_SITE_URL = { value = local.coolify_env_settings.prod.app_url }
        # L'app seule : pas de joker de sous-domaine, qui laisserait partir un
        # jeton de prod vers la preprod ou une preview.
        GOTRUE_URI_ALLOW_LIST = { value = "${local.coolify_env_settings.prod.app_url}/**" }

        # Mêmes clés que Supabase Cloud : les sessions en cours restent valides.
        SUPABASE_JWT_SECRET       = { secret = "supabase-jwt-secret" }
        SUPABASE_ANON_KEY         = { secret = "supabase-anon-key" }
        SUPABASE_SERVICE_ROLE_KEY = { secret = "supabase-service-role-key" }

        GOTRUE_DB_DATABASE_URL   = { secret = "gotrue-db-database-url" }
        GOTRUE_DB_SSL_ROOT_CERT  = { secret = "postgres-tls-ca", multiline = true }
        STORAGE_DB_DATABASE_URL  = { secret = "storage-db-database-url" }
        STORAGE_DB_SSL_ROOT_CERT = { secret = "postgres-tls-ca", multiline = true }

        # Brevo, port 2525 tant que Scaleway bloque 25/465/587. Mot de passe :
        # la clé SMTP du backend (smtp-key) ; identifiant : le login de smtp-url.
        SMTP_HOST         = { value = "smtp-relay.brevo.com" }
        SMTP_PORT         = { value = "2525" }
        SMTP_USER         = { secret = "smtp-user" }
        SMTP_PASS         = { secret = "smtp-key" }
        SMTP_SENDER_EMAIL = { value = "notifications@territoiresentransitions.fr" }
        SMTP_SENDER_NAME  = { value = "Territoires en Transitions" }

        # Bucket et clé IAM de infra/prod/storage.tf, clé rangée à la main.
        SCW_S3_BUCKET         = { value = "tet-prod-storage" }
        SCW_ACCESS_KEY_ID     = { secret = "supabase-storage-s3-access-key-id" }
        SCW_SECRET_ACCESS_KEY = { secret = "supabase-storage-s3-secret-access-key" }
      }

      clamav = local.coolify_env_common.clamav

      # Dump de la base servie : la RDB, comme le backend.
      # BACKEND_URL : version notée à côté du dump. Bucket des dumps complets :
      # outputs de infra/platform, clé de l'application IAM qui y écrit
      # (backup.sh), sans droit de suppression. Puis export anonymisé
      # (anon-export.sh).
      db-backup = merge(local.coolify_env_common["db-task"], {
        FROM_DB_URL                     = { secret = "supabase-database-url" }
        BACKEND_URL                     = { value = local.coolify_env_settings.prod.backend_url }
        BACKUP_BUCKET                   = { value = "tet-database-backups" }
        BACKUP_REGION                   = { value = "fr-par" }
        BACKUP_ENDPOINT_URL             = { value = "https://s3.fr-par.scw.cloud" }
        BACKUP_AWS_ACCESS_KEY_ID        = { secret = "backup-s3-access-key-id" }
        BACKUP_AWS_SECRET_ACCESS_KEY    = { secret = "backup-s3-secret-access-key" }
        STORAGE_FILES_ACCESS_KEY_ID     = { secret = "storage-files-s3-access-key-id" }
        STORAGE_FILES_SECRET_ACCESS_KEY = { secret = "storage-files-s3-secret-access-key" }
        STORAGE_FILES_RECIPIENT_CERT    = { secret = "storage-files-recipient-cert", multiline = true }
      })

      aldo = merge(local.coolify_env_common.aldo, {
        BASE_URL = { value = local.git_application_urls["prod/aldo"] }
      })

      # Même base que le backend. TET_API_URL : appelée par les tâches
      # planifiées et le rappel Crisp (tRPC).
      tools = merge(local.coolify_env_common.tools, {
        ENV_NAME                        = { value = local.coolify_env_settings.prod.env_name }
        APP_URL                         = { value = local.coolify_env_settings.prod.app_url }
        TET_API_URL                     = { value = local.coolify_env_settings.prod.backend_url }
        SUPABASE_DATABASE_URL           = { secret = "supabase-database-url" }
        SUPABASE_DATABASE_SSL_ROOT_CERT = { secret = "postgres-tls-ca", multiline = true }
        OTEL_RESOURCE_ATTRIBUTES        = { value = "deployment.environment.name=prod" }
        ENABLE_CRON_JOBS                = { value = "true" }
      })

      # Application Git (git-applications.tf). Base et fichiers sur tet-prod
      # depuis le 2026-11-20 : base rencontres de tet-prod-pg et bucket
      # tet-prod-rencontres (infra/prod/rencontres.tf).
      rencontres = {
        WEBSITE_URL          = { value = local.git_application_urls["prod/rencontres"] }
        DATABASE_URL         = { secret = "rencontres-database-url" }
        S3_BUCKET            = { value = "tet-prod-rencontres" }
        S3_ACCESS_KEY_ID     = { secret = "rencontres-s3-access-key-id" }
        S3_SECRET_ACCESS_KEY = { secret = "rencontres-s3-secret-access-key" }
        JWT_SECRET           = { secret = "rencontres-jwt-secret" }
        BREVO_KEY            = { secret = "rencontres-brevo-key" }
        # Relances par email planifiées dans le process (lib/cron.js). Un seul
        # hébergement à la fois : sur un autre, les laisser coupées, sinon
        # chaque relance part deux fois.
        CRON_ENABLED = { value = "true" }
      }
    }
  }

  # Une entrée par application (applications.tf) ou service (services.tf)
  # déclaré dont l'environnement a un manifeste. Les entrées sont mises sous la forme attendue par
  # scripts/coolify-push-env.sh, noms de secrets complets.
  coolify_env_manifests = {
    for env in setunion(keys(local.coolify_env_app_manifests), keys(local.alloy_env_manifests)) : env => merge(
      try(local.coolify_env_app_manifests[env], {}),
      try({ alloy = local.alloy_env_manifests[env] }, {}),
    )
  }

  coolify_env_pushes = {
    for id, a in merge(
      { for k, v in local.applications : k => merge(v, { resource = "applications" }) },
      { for k, v in local.services : k => merge(v, { resource = "services" }) },
      { for k, v in local.alloy_services : k => merge(v, { resource = "services" }) },
      { for k, v in local.git_applications : k => merge(v, { resource = "applications", git = true }) },
      { for k, v in local.tool_applications : k => merge(v, { resource = "applications" }) },
      { for k, v in local.db_task_applications : k => merge(v, { resource = "applications" }) },
      ) : id => {
      env               = a.env
      app               = a.app
      resource          = a.resource
      secret_project_id = local.coolify_env_settings[a.env].secret_project_id
      secret_path       = "/coolify-env/${a.env}"
      entries           = local.coolify_env_manifests[a.env][a.app]
      manifest = [
        for key in sort(keys(local.coolify_env_manifests[a.env][a.app])) : merge(
          { key = key, multiline = try(local.coolify_env_manifests[a.env][a.app][key].multiline, false) },
          try({ value = local.coolify_env_manifests[a.env][a.app][key].value }, {}),
          try({ secret = "tet-${a.env}-${local.coolify_env_manifests[a.env][a.app][key].secret}" }, {}),
        )
      ]
    }
    # Une application Git sans entrée dans le manifeste est écartée ici : la
    # précondition de git-applications.tf la signale au lieu d'un « Invalid index ».
    if contains(keys(local.coolify_env_manifests), a.env)
    && (!try(a.git, false) || contains(keys(try(local.coolify_env_manifests[a.env], {})), a.app))
  }

  # Secrets saisis à la main, dont ce stack crée la coquille (env-secrets.tf) :
  # ceux des ressources déclarées, plus ceux gardés hors manifeste.
  coolify_env_manual_secrets = setunion(toset(flatten([
    for id, p in local.coolify_env_pushes : [
      for key, e in p.entries : "${p.env}/${e.secret}"
      if try(e.secret, null) != null && !contains(local.coolify_env_derived_secrets, try(e.secret, ""))
    ]
  ])), local.coolify_env_retained_secrets)

  # Plus lus par aucune application, mais gardés (prevent_destroy bloquerait
  # sinon le plan) : l'URL Supabase Cloud sert au retour arrière de la phase 2
  # tant que Supabase Cloud n'est pas décommissionné (J+14).
  coolify_env_retained_secrets = ["prod/supabase-cloud-database-url"]

  # Secrets dérivés que les ressources déclarées référencent : le stack du
  # tier doit les avoir écrits avant ce stack (env-secrets.tf).
  coolify_env_derived_secret_refs = toset(flatten([
    for id, p in local.coolify_env_pushes : [
      for key, e in p.entries : "${p.env}/${e.secret}"
      if contains(local.coolify_env_derived_secrets, try(e.secret, ""))
    ]
  ]))
}
