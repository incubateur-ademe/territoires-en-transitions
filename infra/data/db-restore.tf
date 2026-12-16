# --- Schéma prod_anon de la base de stats ---
#
# Les données de prod anonymisées, les mêmes que la preprod, rafraîchies chaque
# nuit depuis l'export que dépose la tâche de la prod de infra/coolify
# (db-tasks.tf, data_layer/backup/anon-export.sh) dans le bucket d'export
# (prod-anon-bucket.tf). Le tier data ne joint jamais la prod.
#
# Un conteneur qui ne fait qu'attendre (db-restore/Dockerfile.tftpl) ; la tâche
# planifiée Coolify y lance `tet-db restore-prod-anon`. Mêmes noms que la
# restauration de la preprod (infra/coolify/db-tasks.tf) : même export, même
# opération. Rien ne redéploie l'image : après un changement de db-restore/, la
# redéployer depuis l'UI de la Team.
#
# La clé de lecture du bucket (PROD_ANON_AWS_ACCESS_KEY_ID,
# PROD_ANON_AWS_SECRET_ACCESS_KEY) vient du secret tet-data-prod-anon-reader,
# déposé à la main, comme tet-data-metabase-smtp (applications.tf) : le plan
# échoue s'il manque.

resource "coolify_application_dockerfile" "db_restore" {
  count = var.prod_anon == null ? 0 : 1

  name             = "db-restore"
  description      = "Tâche restore-prod-anon dans le schéma prod_anon de stats. Géré par Terraform (infra/data/db-restore.tf)."
  project_uuid     = coolify_project.data.uuid
  server_uuid      = coolify_server.server.uuid
  environment_name = "production"

  dockerfile_location = templatefile("${path.module}/db-restore/Dockerfile.tftpl", {
    script_b64 = filebase64("${path.module}/db-restore/tet-db.sh")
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

resource "coolify_environment_variable" "db_restore" {
  for_each = var.prod_anon == null ? {} : {
    STATS_DB_URL                    = module.postgres.private_connection_uri
    PROD_ANON_BUCKET                = local.prod_anon_bucket
    PROD_ANON_AWS_ACCESS_KEY_ID     = local.prod_anon_reader_key[0]
    PROD_ANON_AWS_SECRET_ACCESS_KEY = local.prod_anon_reader_key[1]
  }

  application_uuid = coolify_application_dockerfile.db_restore[0].uuid
  key              = each.key
  value            = each.value
  is_runtime       = true
  is_build         = false
  is_literal       = true
}

# 02:00 UTC : l'export part de la tâche de la prod de 22:00 UTC (infra/coolify).
resource "coolify_scheduled_task" "db_restore" {
  count = var.prod_anon == null ? 0 : 1

  application_uuid = coolify_application_dockerfile.db_restore[0].uuid
  name             = "restore-prod-anon"
  command          = "tet-db restore-prod-anon"
  frequency        = "0 2 * * *"
  timeout          = 7200
}

# Renommage de prod-mirror et de sa tâche (2026-12-11) : mises à jour sur
# place, sans recréer l'application ni ses variables.
moved {
  from = coolify_application_dockerfile.prod_mirror
  to   = coolify_application_dockerfile.db_restore
}
moved {
  from = coolify_environment_variable.prod_mirror
  to   = coolify_environment_variable.db_restore
}
moved {
  from = coolify_scheduled_task.prod_mirror
  to   = coolify_scheduled_task.db_restore
}
