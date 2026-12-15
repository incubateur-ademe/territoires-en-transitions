# Tier prod : serveur dédié, Postgres et Redis managés.
#
# Projet Scaleway dédié (créé par un admin de l'organisation) et VPC propre, sans lien
# réseau avec le VPC partagé : nonprod et preview n'ont aucune route vers la
# prod. Coolify pilote le serveur en SSH sur son IP publique, que le security
# group n'ouvre qu'à l'instance Coolify de l'incubateur et au VPN des opérateurs.

module "network" {
  source = "../modules/network"

  region   = var.scaleway_region
  vpc_name = "tet-prod"

  private_networks = {
    prod = { ipv4_subnet = var.private_network_ipv4_subnet }
  }

  # Un seul PN : aucun trafic routé entre PN à filtrer aujourd'hui. Les ACL
  # (IPv4 et IPv6, drop par défaut) restent en place pour qu'un PN ajouté plus
  # tard soit isolé d'office.
  acl_default_policy = "drop"
}

locals {
  private_network_id = module.network.private_network_ids["prod"]

  # Opérateurs autorisés par les bucket policies de tet-prod (modules/bucket) :
  # les membres du groupe IAM tet-admin. Lus dans l'IAM plutôt que listés ici
  # (dépôt public) ou dans terraform.tfvars (la policy est un état partagé, et
  # deux listes locales s'écraseraient). Un nouveau membre reçoit un 403 au
  # refresh du bucket, qui bloque tout plan de ce stack, tant qu'un membre déjà
  # autorisé n'a pas réappliqué.
  bucket_admin_principals = concat(
    [for id in data.scaleway_iam_group.tet_admin.user_ids : "user_id:${id}"],
    [for id in data.scaleway_iam_group.tet_admin.application_ids : "application_id:${id}"],
  )
}

data "scaleway_iam_group" "tet_admin" {
  name = "tet-admin"
}

module "app_server" {
  source = "../modules/app-server"

  tier                   = "prod"
  zone                   = var.scaleway_zone
  instance_type          = var.server_instance_type
  root_volume_size_in_gb = var.server_root_volume_size_in_gb

  private_network_id   = local.private_network_id
  private_ipv4_address = var.server_private_ipv4_address

  # Port 22 ouvert à la seule instance Coolify de l'incubateur et à la
  # passerelle VPN des opérateurs.
  ssh_allowed_ips = local.ssh_allowed_ips

  # Clés tunnel : command coupe le shell (et sftp) si une session est ouverte,
  # restrict coupe le reste, permitopen borne -L à la base. Les sockets unix
  # (-L vers docker.sock = root) et -R sont coupés pour tous dans sshd (module
  # app-server) : permitlisten="none" n'existe pas dans authorized_keys, sshd
  # rejetterait toute la ligne.
  ssh_authorized_keys = concat(var.server_ssh_authorized_keys, [
    for key in var.server_ssh_db_tunnel_keys :
    "command=\"/bin/false\",restrict,port-forwarding,permitopen=\"${module.postgres.private_endpoint_ip}:${module.postgres.private_endpoint_port}\" ${key}"
  ])
}

module "postgres" {
  source = "../modules/postgres"

  environment        = "prod"
  region             = var.scaleway_region
  node_type          = var.pg_node_type
  engine             = "PostgreSQL-17"
  is_ha_cluster      = var.pg_is_ha_cluster
  volume_size_in_gb  = var.pg_volume_size_in_gb
  database_name      = "tet"
  private_network_id = local.private_network_id

  personal_users = var.pg_personal_users

  backup_schedule_frequency = var.pg_backup_schedule_frequency
  backup_schedule_retention = var.pg_backup_schedule_retention

  # Mêmes timeouts qu'en preprod : c'est la conf que preprod a pour mission de
  # valider avant d'arriver ici.
  settings = {
    "statement_timeout"                   = "600000"
    "idle_in_transaction_session_timeout" = "120000"
    # Réglages de mémoire et de parallélisme, calés sur pg_node_type (4 vCPU,
    # 16 Go) : à revoir avec lui. Les déclarer évite que le plan les remette à
    # null, ce qui peut redémarrer l'instance (max_connections). Tailles en Mo.
    "effective_cache_size"            = "12000" # ~75 % de la RAM
    "maintenance_work_mem"            = "1024"
    "max_connections"                 = "100"
    "max_parallel_workers"            = "4"
    "max_parallel_workers_per_gather" = "2"
    # Par nœud de tri ou de hachage et par connexion : 16 Mo × 100 connexions
    # reste loin de la RAM.
    "work_mem" = "16"
    # Volume SBS (SSD réseau) : le défaut de 4 suppose des disques rotatifs et
    # détourne le planificateur des index.
    "random_page_cost" = "1.1"
    # La requête de liste des fiches (22 sous-requêtes, des milliers de
    # paramètres) dépasse jit_above_cost : 1,5 s de compilation pour 0,2 s
    # d'exécution, à chaque appel.
    "jit" = "off"
  }
}

# Rôle dédié à GoTrue self-hosted (supabase/auth). Créé via l'API Scaleway
# parce que sur Scaleway PG l'admin (tet_admin) n'est pas superuser et ne peut
# pas accorder CONNECT/CREATE sur la DB via psql.
resource "random_password" "supabase_auth_admin" {
  length  = 32
  special = true
  # Set restreint aux caractères URL-safe, pour injection directe dans
  # DATABASE_URL sans percent-encoding.
  override_special = "-_.!*~"
  # Scaleway exige au moins un de chaque classe.
  min_lower   = 1
  min_upper   = 1
  min_numeric = 1
  min_special = 1
}

resource "scaleway_rdb_user" "supabase_auth_admin" {
  instance_id = module.postgres.instance_id
  name        = "supabase_auth_admin"
  password    = random_password.supabase_auth_admin.result
  is_admin    = false
}

resource "scaleway_rdb_privilege" "supabase_auth_admin" {
  instance_id   = module.postgres.instance_id
  database_name = module.postgres.database_name
  user_name     = scaleway_rdb_user.supabase_auth_admin.name
  permission    = "all"

  # « all » ne vaut qu'à la création, base vide. Scaleway passe en « custom » dès
  # qu'un objet est créé ensuite (restore, migrations) : réappliquer « all »
  # donnerait à ce rôle lecture/écriture sur toutes les tables de TET.
  lifecycle {
    ignore_changes = [permission]
  }
}

# Rôle de connexion de Storage API self-hostée (supabase/storage-api), créé via
# l'API Scaleway pour la même raison que supabase_auth_admin : seule l'API peut
# lui accorder CONNECT/CREATE sur la base. Les rôles de requête (anon,
# authenticated, service_role), sa membership et le schéma storage sont posés
# ensuite par supabase-api/sql/002 et 003 (cf. README de la stack).
resource "random_password" "supabase_storage_admin" {
  length           = 32
  special          = true
  override_special = "-_.!*~"
  min_lower        = 1
  min_upper        = 1
  min_numeric      = 1
  min_special      = 1
}

resource "scaleway_rdb_user" "supabase_storage_admin" {
  instance_id = module.postgres.instance_id
  name        = "supabase_storage_admin"
  password    = random_password.supabase_storage_admin.result
  is_admin    = false
}

resource "scaleway_rdb_privilege" "supabase_storage_admin" {
  instance_id   = module.postgres.instance_id
  database_name = module.postgres.database_name
  user_name     = scaleway_rdb_user.supabase_storage_admin.name
  permission    = "all"

  # « all » ne vaut qu'à la création, base vide. Scaleway passe en « custom » dès
  # qu'un objet est créé ensuite (restore, migrations) : réappliquer « all »
  # donnerait à ce rôle lecture/écriture sur toutes les tables de TET.
  lifecycle {
    ignore_changes = [permission]
  }
}

module "redis" {
  source = "../modules/redis"

  environment        = "prod"
  zone               = var.scaleway_zone
  node_type          = var.redis_node_type
  cluster_size       = var.redis_cluster_size
  private_network_id = local.private_network_id
}
