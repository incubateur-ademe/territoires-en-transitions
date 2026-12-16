# Bucket de l'export anonymisé de la prod : la seule copie de la prod que lisent
# la preprod, le tier data et les previews.
#
#   prod ── prod-anon.dump, chaque nuit ──► ce bucket ◄── lecture ── tet-data-apps (schéma prod_anon)
#                                                         ◄── lecture ── GitHub (base des previews, preview-db-prod.yml)
#                                                         ◄── lecture ── tet-nonprod (preprod, infra/coolify/db-tasks.tf)
#
# La tâche de la prod de infra/coolify (db-tasks.tf) y dépose prod-anon.dump :
# le backup du soir passé par restore.sh et clean_data.sql, comme la preprod
# (data_layer/backup/anon-export.sh). Côté prod et non côté preprod : le tier
# data et GitHub restaurent ce fichier, et une archive pg_dump exécute son SQL. Ni le tier data ni GitHub ne lisent le
# bucket des backups complets, et aucun ne joint la prod.
#
# Les deux applications IAM sont créées par un admin de l'organisation (nos
# credentials n'ont pas ce droit), avec le droit IAM objets sur ce projet ; la
# bucket policy les cantonne ensuite à ce bucket et à leur sens. La lectrice a
# deux clés API : une pour le serveur data, une pour GitHub.

variable "prod_anon" {
  description = "Applications IAM du bucket de l'export anonymisé : writer_application_id dépose (tâche de la prod de infra/coolify), reader_application_id télécharge (serveur data, GitHub pour les previews). Déposer d'abord la clé de la lectrice dans le secret tet-data-prod-anon-reader (db-restore.tf). Null (défaut) : pas de bucket."
  type = object({
    writer_application_id = string
    reader_application_id = string
  })
  default = null
}

locals {
  prod_anon_bucket = "tet-prod-anon"
}

data "scaleway_iam_group" "tet_admin" {
  count = var.prod_anon == null ? 0 : 1
  name  = "tet-admin"
}

module "prod_anon_bucket" {
  count  = var.prod_anon == null ? 0 : 1
  source = "../modules/bucket"

  name = local.prod_anon_bucket

  tags = {
    tier       = "data"
    purpose    = "prod-anon"
    managed-by = "terraform"
  }

  # L'export de la nuit remplace celui de la veille : rien à garder.
  expiration_days = 7

  # Opérateurs : membres du groupe IAM tet-admin (cf. infra/prod/main.tf).
  admin_principals = concat(
    [for id in data.scaleway_iam_group.tet_admin[0].user_ids : "user_id:${id}"],
    [for id in data.scaleway_iam_group.tet_admin[0].application_ids : "application_id:${id}"],
  )

  statements = [
    {
      Sid       = "Writer"
      Effect    = "Allow"
      Principal = { SCW = ["application_id:${var.prod_anon.writer_application_id}"] }
      Action    = ["s3:PutObject"]
      Resource  = ["${local.prod_anon_bucket}/*"]
    },
    {
      Sid       = "Reader"
      Effect    = "Allow"
      Principal = { SCW = ["application_id:${var.prod_anon.reader_application_id}"] }
      Action    = ["s3:GetObject"]
      Resource  = ["${local.prod_anon_bucket}/*"]
    },
  ]
}

output "prod_anon_bucket_name" {
  description = "Bucket de l'export anonymisé de la prod (PROD_ANON_BUCKET de la tâche de la prod et du miroir). Null sans var.prod_anon."
  value       = var.prod_anon == null ? null : local.prod_anon_bucket
}
