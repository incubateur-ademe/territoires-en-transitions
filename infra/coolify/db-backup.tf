# --- Backup de la BDD de prod et restauration de la preprod ---
#
# Les RDB n'ont pas d'endpoint public : ces tâches tournent sur le serveur de
# leur environnement, dans son réseau privé, et non plus sur un runner GitHub.
# Les dumps ne passent donc plus par GitHub.
#
# Un conteneur db-backup par environnement, qui ne fait qu'attendre
# (infra/db-backup) ; la tâche planifiée Coolify s'y exécute. tet-db-backup
# récupère data_layer/backup de main à chaque exécution, comme le faisait le
# workflow : les scripts suivent le schéma sans redéployer l'image.
#
#   prod     dump vers tet-database-backups, rétention (cleanup.sh), puis le
#            dump de la veille, celui de la preprod, passé par restore.sh et
#            clean_data.sql et exporté vers tet-prod-anon (anon-export.sh) :
#            source du schéma prod_anon de la base de stats
#            (infra/data/prod-mirror.tf) et de la base des previews
#            (preview-db-prod.yml)
#   preprod  dump de la veille : restauration anonymisée (clean_data.sql)
#
# La tâche preprod tourne avant le backup du soir : elle ne dépend pas de sa
# réussite, et reprend le décalage d'un jour du workflow (preprod = D-1).
# L'export se fait côté prod : le tier data et GitHub restaurent ce fichier, et
# une archive pg_dump exécute son SQL. Le produire sur le serveur nonprod
# ferait de celui-ci un point d'entrée vers eux. Il reconstruit la base dans
# le conteneur : de la place disque (~3 fois le dump) et de la mémoire sur le
# serveur de la prod, la nuit.
# Heures en UTC, fuseau des serveurs Coolify.
locals {
  db_backup_catalog = {
    prod = {
      task      = "backup-database"
      command   = "tet-db-backup backup"
      frequency = "0 22 * * *"
      timeout   = 10800
      memory    = "2g"
    }
    preprod = {
      task      = "restore-database"
      command   = "tet-db-backup restore"
      frequency = "0 21 * * *"
      timeout   = 5400
      memory    = "1g"
    }
  }

  db_backup_applications = {
    for env, b in local.db_backup_catalog : "${env}/db-backup" => merge(b, {
      env    = env
      app    = "db-backup"
      server = local.application_environments_catalog[env].server
    }) if contains(var.application_environments, env)
  }
}

# Rien ne redéploie l'image : après un changement d'infra/db-backup, lancer
# `APP_ID=<env>/db-backup infra/scripts/coolify-deploy.sh`.
resource "coolify_application_dockerfile" "db_backup" {
  for_each = local.db_backup_applications

  name             = each.value.app
  description      = "Backup et restauration de la BDD ${each.value.env}. Géré par Terraform (infra/coolify/db-backup.tf). (tet-app=${each.key})"
  project_uuid     = coolify_project.tet.uuid
  server_uuid      = coolify_server.app[each.value.server].uuid
  environment_name = local.coolify_environment_names[each.value.env]

  dockerfile_location = templatefile("${path.module}/../db-backup/Dockerfile.tftpl", {
    entrypoint_b64 = filebase64("${path.module}/../db-backup/tet-db-backup.sh")
  })
  # Rien n'écoute : un port est exigé par Coolify, aucun domaine ne le sert.
  ports_exposes        = "80"
  autogenerate_domain  = false
  health_check_enabled = false
  instant_deploy       = false
  limits_memory        = each.value.memory

  depends_on = [coolify_environment.env]
}

resource "coolify_scheduled_task" "db_backup" {
  for_each = local.db_backup_applications

  application_uuid = coolify_application_dockerfile.db_backup[each.key].uuid
  name             = each.value.task
  command          = each.value.command
  frequency        = each.value.frequency
  timeout          = each.value.timeout
}
