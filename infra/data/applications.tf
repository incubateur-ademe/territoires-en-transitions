# Metabase et Streamlit sur tet-data-apps, dans la Team « TeT - Data ».
#
# Les URIs des rôles sont déjà dans le state de ce stack (outputs.tf) : les
# variables d'environnement se posent ici, sans passer par Secret Manager comme
# dans infra/coolify.
#
# Rien n'est déployé à l'apply (instant_deploy = false) : les noms DNS
# (A vers server_public_ip, DNS only chez Cloudflare) doivent exister avant le
# premier déploiement, sinon Traefik enchaîne les échecs Let's Encrypt. Déployer
# ensuite depuis l'UI de la Team (bouton Deploy), cf. infra/README.md.

locals {
  data_domain = "data.territoiresentransitions.fr"
}

resource "coolify_project" "data" {
  name        = "tet-data"
  description = "Stack d'analyse de Territoires en Transitions (Metabase, Streamlit). Géré par Terraform (infra/data)."
}

# --- Metabase ---
#
# Base applicative : la base metabase de tet-stats-pg (main.tf). Comme source
# de données, Metabase lit stats en mcp_reader (à saisir dans l'UI).
#
# Pas de basic auth : Metabase a ses comptes. Mais /setup reste ouvert jusqu'à
# la création du compte admin : la faire dès le premier déploiement.

# Chiffre les identifiants des sources de données dans la base metabase. Ne
# jamais le changer après le premier démarrage : Metabase ne saurait plus les
# relire.
resource "random_password" "metabase_encryption_key" {
  length  = 64
  special = false
}

resource "coolify_application_docker_image" "metabase" {
  name             = "metabase"
  description      = "Metabase du tier data. Géré par Terraform (infra/data/applications.tf)."
  project_uuid     = coolify_project.data.uuid
  server_uuid      = coolify_server.server.uuid
  environment_name = "production"

  docker_image              = "metabase/metabase"
  docker_registry_image_tag = "v0.65.7.4"
  ports_exposes             = "3000"
  autogenerate_domain       = false
  domains                   = "https://metabase.${local.data_domain}"
  is_force_https_enabled    = true
  noindex_domains           = ["https://metabase.${local.data_domain}"]
  # L'image n'a pas de HEALTHCHECK. Sonde Coolify (curl, présent dans l'image) :
  # l'ancien conteneur n'est arrêté qu'une fois le nouveau prêt.
  health_check_enabled      = true
  health_check_path         = "/api/health"
  health_check_port         = "3000"
  health_check_start_period = 120
  limits_memory             = "3g"
  instant_deploy            = false
}

# Emails (invitations, réinitialisation de mot de passe, abonnements) par le
# SMTP de Brevo, comme GoTrue en prod. Port 2525 en STARTTLS : Scaleway bloque
# 25/465/587 en sortie. L'expéditeur doit rester un expéditeur vérifié chez
# Brevo. Identifiants dans le secret tet-data-metabase-smtp, déposé à la main
# avant de passer metabase_smtp_enabled à true (cf. infra/README.md).
data "scaleway_secret_version" "metabase_smtp" {
  count = var.metabase_smtp_enabled ? 1 : 0

  secret_name = "tet-data-metabase-smtp"
  revision    = "latest"
}

locals {
  # Format du secret : <login SMTP>|<clé SMTP>.
  metabase_smtp_credentials = var.metabase_smtp_enabled ? split("|", base64decode(data.scaleway_secret_version.metabase_smtp[0].data)) : []
  metabase_smtp_env = var.metabase_smtp_enabled ? {
    MB_EMAIL_SMTP_HOST     = "smtp-relay.brevo.com"
    MB_EMAIL_SMTP_PORT     = "2525"
    MB_EMAIL_SMTP_SECURITY = "starttls"
    MB_EMAIL_SMTP_USERNAME = local.metabase_smtp_credentials[0]
    MB_EMAIL_SMTP_PASSWORD = local.metabase_smtp_credentials[1]
    MB_EMAIL_FROM_ADDRESS  = "notifications@territoiresentransitions.fr"
    MB_EMAIL_FROM_NAME     = "Territoires en Transitions (Metabase)"
  } : {}
}

resource "coolify_environment_variable" "metabase" {
  for_each = merge(local.metabase_smtp_env, {
    MB_DB_TYPE = "postgres"
    # Identifiants à part : Metabase les préfère à ceux de l'URI.
    MB_DB_CONNECTION_URI = format("postgres://%s:%d/%s?sslmode=require",
    module.postgres.private_endpoint_ip, module.postgres.private_endpoint_port, scaleway_rdb_database.metabase.name)
    MB_DB_USER               = scaleway_rdb_user.metabase.name
    MB_DB_PASS               = random_password.metabase.result
    MB_ENCRYPTION_SECRET_KEY = random_password.metabase_encryption_key.result
    MB_SITE_URL              = "https://metabase.${local.data_domain}"
    JAVA_TIMEZONE            = "Europe/Paris"
    # Le JVM prend 25 % de la limite mémoire par défaut.
    JAVA_OPTS = "-XX:MaxRAMPercentage=75"
  })

  application_uuid = coolify_application_docker_image.metabase.uuid
  key              = each.key
  value            = each.value
  is_runtime       = true
  is_build         = false
  is_literal       = true
}

# --- Streamlit ---
#
# Dashboard interne (incubateur-ademe/territoires-en-transitions-dashboard),
# construit par Railpack sur le serveur. L'application n'a pas d'authentification
# et montre des données de collectivités et d'utilisateurs : basic auth Traefik
# (streamlit_basic_auth_password).
#
# Seul DATABASE_URL (stats, en stats_writer) est fourni : les pages qui lisent
# database_prod / database_pre_prod ou appellent une API d'IA échouent, aucun
# flux ne part du tier data vers la prod (cf. infra/README.md).

resource "random_password" "streamlit_basic_auth" {
  length  = 32
  special = false
}

resource "coolify_application" "streamlit" {
  name             = "streamlit"
  description      = "Dashboard Streamlit, construit depuis incubateur-ademe/territoires-en-transitions-dashboard. Géré par Terraform (infra/data/applications.tf)."
  project_uuid     = coolify_project.data.uuid
  server_uuid      = coolify_server.server.uuid
  environment_name = "production"

  git_repository = "https://github.com/incubateur-ademe/territoires-en-transitions-dashboard"
  git_branch     = "main"
  build_pack     = "railpack"
  start_command  = "streamlit run app.py --server.port 8501 --server.address 0.0.0.0 --server.headless true --browser.gatherUsageStats false"
  ports_exposes  = "8501"
  limits_memory  = "2g"

  domains                = "https://streamlit.${local.data_domain}"
  is_force_https_enabled = true
  noindex_domains        = ["https://streamlit.${local.data_domain}"]

  is_http_basic_auth_enabled = true
  http_basic_auth_username   = "tet"
  http_basic_auth_password   = random_password.streamlit_basic_auth.result

  instant_deploy = false
}

resource "coolify_environment_variable" "streamlit_database_url" {
  application_uuid = coolify_application.streamlit.uuid
  key              = "DATABASE_URL"
  # postgresql:// : SQLAlchemy refuse postgres://.
  value = format("postgresql://%s:%s@%s:%d/%s?sslmode=require",
    scaleway_rdb_user.stats_writer.name, random_password.stats_writer.result,
  module.postgres.private_endpoint_ip, module.postgres.private_endpoint_port, module.postgres.database_name)
  is_runtime = true
  is_build   = false
  is_literal = true
}
