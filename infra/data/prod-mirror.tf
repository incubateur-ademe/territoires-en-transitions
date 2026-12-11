# --- Schéma prod_anon de la base de stats ---
#
# Les données de prod anonymisées, les mêmes que la preprod, rafraîchies chaque
# nuit depuis l'export que dépose la tâche de la prod de infra/coolify
# (db-backup.tf, data_layer/backup/anon-export.sh) dans le bucket d'export
# (prod-anon-bucket.tf). Le tier data ne joint jamais la prod.
#
# Un conteneur qui ne fait qu'attendre (prod-mirror/Dockerfile.tftpl) ; la tâche
# planifiée Coolify y lance refresh-prod-mirror. Rien ne redéploie l'image :
# après un changement de prod-mirror/, la redéployer depuis l'UI de la Team.
#
# La clé de lecture du bucket (PROD_ANON_AWS_ACCESS_KEY_ID,
# PROD_ANON_AWS_SECRET_ACCESS_KEY) vient du secret tet-data-prod-anon-reader,
# déposé à la main, comme tet-data-metabase-smtp (applications.tf) : le plan
# échoue s'il manque.

resource "coolify_application_dockerfile" "prod_mirror" {
  count = var.prod_anon == null ? 0 : 1

  name             = "prod-mirror"
  description      = "Rafraîchit le schéma prod_anon de stats. Géré par Terraform (infra/data/prod-mirror.tf)."
  project_uuid     = coolify_project.data.uuid
  server_uuid      = coolify_server.server.uuid
  environment_name = "production"

  dockerfile_location = templatefile("${path.module}/prod-mirror/Dockerfile.tftpl", {
    script_b64 = filebase64("${path.module}/prod-mirror/refresh-prod-mirror.sh")
  })
  # Rien n'écoute : un port est exigé par Coolify, aucun domaine ne le sert.
  ports_exposes        = "80"
  autogenerate_domain  = false
  health_check_enabled = false
  instant_deploy       = false
  limits_memory        = "2g"
}

data "scaleway_secret_version" "prod_anon_reader" {
  count = var.prod_anon == null ? 0 : 1

  secret_name = "tet-data-prod-anon-reader"
  revision    = "latest"
}

locals {
  # Format du secret : <access key>|<secret key>.
  prod_anon_reader_key = var.prod_anon == null ? [] : split("|", base64decode(data.scaleway_secret_version.prod_anon_reader[0].data))
}

resource "coolify_environment_variable" "prod_mirror" {
  for_each = var.prod_anon == null ? {} : {
    STATS_DB_URL                    = module.postgres.private_connection_uri
    PROD_ANON_BUCKET                = local.prod_anon_bucket
    PROD_ANON_AWS_ACCESS_KEY_ID     = local.prod_anon_reader_key[0]
    PROD_ANON_AWS_SECRET_ACCESS_KEY = local.prod_anon_reader_key[1]
  }

  application_uuid = coolify_application_dockerfile.prod_mirror[0].uuid
  key              = each.key
  value            = each.value
  is_runtime       = true
  is_build         = false
  is_literal       = true
}

# 02:00 UTC : l'export part de la tâche de la prod de 22:00 UTC (infra/coolify).
resource "coolify_scheduled_task" "prod_mirror" {
  count = var.prod_anon == null ? 0 : 1

  application_uuid = coolify_application_dockerfile.prod_mirror[0].uuid
  name             = "refresh-prod-anon-schema"
  command          = "refresh-prod-mirror"
  frequency        = "0 2 * * *"
  timeout          = 7200
}
