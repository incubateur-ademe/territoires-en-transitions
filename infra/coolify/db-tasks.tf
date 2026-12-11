# --- Backup de la BDD de prod et restauration de la preprod ---
#
# Les RDB n'ont pas d'endpoint public : ces tâches tournent sur le serveur de
# leur environnement, dans son réseau privé, et non plus sur un runner GitHub.
# Les dumps ne passent donc plus par GitHub.
#
# Un conteneur par environnement, qui ne fait qu'attendre (image
# infra/db-tasks) ; la tâche planifiée Coolify s'y exécute. tet-db
# récupère data_layer/backup de main à chaque exécution, comme le faisait le
# workflow : les scripts suivent le schéma sans redéployer l'image.
#
# Noms : l'application dit ce qu'elle fait à la base de son environnement, la
# tâche l'opération, la commande est `tet-db <tâche>`. Le tier data restaure le
# même export sous les mêmes noms (infra/data/db-restore.tf).
#
#   prod     db-backup / backup-and-export-prod-anon : dump vers tet-database-backups (rétention par le cycle de vie
#            du bucket, infra/platform), puis ce dump passé par restore.sh et clean_data.sql et exporté vers
#            tet-prod-anon (anon-export.sh) :
#            source de la preprod, du schéma prod_anon de la base de stats
#            (infra/data/db-restore.tf) et de la base des previews
#            (preview-db-prod.yml)
#   preprod  db-restore / restore-prod-anon : restauration de cet export, à 02:00 comme ses autres lecteurs
#
# Le serveur nonprod ne lit que l'export anonymisé, jamais les dumps complets.
# L'export se fait côté prod : le tier data et GitHub restaurent ce fichier, et
# une archive pg_dump exécute son SQL. Le produire sur le serveur nonprod
# ferait de celui-ci un point d'entrée vers eux. Il reconstruit la base dans
# le conteneur : de la place disque (~3 fois le dump) et de la mémoire sur le
# serveur de la prod, la nuit.
# Heures en UTC, fuseau des serveurs Coolify.
locals {
  db_task_catalog = {
    prod = {
      app       = "db-backup"
      task      = "backup-and-export-prod-anon"
      frequency = "0 22 * * *"
      timeout   = 10800
      memory    = "2g"
    }
    preprod = {
      app       = "db-restore"
      task      = "restore-prod-anon"
      frequency = "0 2 * * *"
      timeout   = 5400
      memory    = "1g"
    }
  }

  db_task_applications = {
    for env, b in local.db_task_catalog : "${env}/${b.app}" => merge(b, {
      env    = env
      server = local.application_environments_catalog[env].server
    }) if contains(var.application_environments, env)
  }
}

# Rien ne redéploie l'image : après un changement d'infra/db-tasks, lancer
#   APP_ID=prod/db-backup infra/scripts/coolify-deploy.sh
#   APP_ID=preprod/db-restore infra/scripts/coolify-deploy.sh
resource "coolify_application_dockerfile" "db_task" {
  for_each = local.db_task_applications

  name             = each.value.app
  description      = "Tâche ${each.value.task} sur la BDD ${each.value.env}. Géré par Terraform (infra/coolify/db-tasks.tf). (tet-app=${each.key})"
  project_uuid     = coolify_project.tet.uuid
  server_uuid      = coolify_server.app[each.value.server].uuid
  environment_name = local.coolify_environment_names[each.value.env]

  dockerfile_location = templatefile("${path.module}/../db-tasks/Dockerfile.tftpl", {
    entrypoint_b64 = filebase64("${path.module}/../db-tasks/tet-db.sh")
  })
  # Rien n'écoute : un port est exigé par Coolify, aucun domaine ne le sert.
  ports_exposes        = "80"
  autogenerate_domain  = false
  health_check_enabled = false
  instant_deploy       = false
  limits_memory        = each.value.memory

  depends_on = [coolify_environment.env]
}

resource "coolify_scheduled_task" "db_task" {
  for_each = local.db_task_applications

  application_uuid = coolify_application_dockerfile.db_task[each.key].uuid
  name             = each.value.task
  command          = "tet-db ${each.value.task}"
  frequency        = each.value.frequency
  timeout          = each.value.timeout
}

# Renommage des applications et des tâches (2026-12-11) : mises à jour sur
# place, sans recréer les applications ni leurs variables.
moved {
  from = coolify_application_dockerfile.db_backup["prod/db-backup"]
  to   = coolify_application_dockerfile.db_task["prod/db-backup"]
}
moved {
  from = coolify_application_dockerfile.db_backup["preprod/db-backup"]
  to   = coolify_application_dockerfile.db_task["preprod/db-restore"]
}
moved {
  from = coolify_scheduled_task.db_backup["prod/db-backup"]
  to   = coolify_scheduled_task.db_task["prod/db-backup"]
}
moved {
  from = coolify_scheduled_task.db_backup["preprod/db-backup"]
  to   = coolify_scheduled_task.db_task["preprod/db-restore"]
}
moved {
  from = terraform_data.env_push["preprod/db-backup"]
  to   = terraform_data.env_push["preprod/db-restore"]
}
