# Tier nonprod : le serveur de la preprod, répétition générale iso-prod.
# Postgres et Redis managés, comme en production : c'est ce qui permet de
# détecter avant la prod les bugs liés au fait que l'admin RDB Scaleway n'est
# pas superuser.

module "app_server" {
  source = "../modules/app-server"

  tier                   = "nonprod"
  zone                   = var.scaleway_zone
  instance_type          = var.server_instance_type
  root_volume_size_in_gb = var.server_root_volume_size_in_gb

  private_network_id   = local.private_network_id
  private_ipv4_address = var.server_private_ipv4_address

  # Port 22 ouvert à la seule instance Coolify de l'incubateur et à la
  # passerelle VPN des opérateurs.
  ssh_allowed_ips     = local.ssh_allowed_ips
  ssh_authorized_keys = var.server_ssh_authorized_keys
}

module "postgres" {
  source = "../modules/postgres"

  environment        = "preprod"
  region             = var.scaleway_region
  node_type          = var.pg_node_type
  engine             = "PostgreSQL-17"
  is_ha_cluster      = false
  volume_size_in_gb  = var.pg_volume_size_in_gb
  database_name      = "tet"
  private_network_id = local.private_network_id

  personal_users = var.pg_personal_users

  backup_schedule_frequency = 24
  backup_schedule_retention = 7

  # Aligne les timeouts sur la conf Supabase Cloud actuelle :
  # statement_timeout=10min, idle_in_transaction_session_timeout=2min.
  # lock_timeout et idle_session_timeout restent au défaut PG (0).
  settings = {
    "statement_timeout"                   = "600000"
    "idle_in_transaction_session_timeout" = "120000"
  }
}

# Rôle dédié à GoTrue self-hosted (supabase/auth). Créé via l'API Scaleway
# parce que sur Scaleway PG l'admin (tet_admin) n'est pas superuser et ne peut
# pas accorder CONNECT/CREATE sur la DB via psql — seule l'API, qui agit comme
# _rdb_superadmin côté serveur, le peut. Le bootstrap SQL
# (supabase-api/sql/001-bootstrap-auth-roles.sql) se charge ensuite de la
# création du schéma auth et de l'extension pgcrypto.
resource "random_password" "supabase_auth_admin" {
  length  = 32
  special = true
  # Set restreint aux caractères URL-safe (unreserved + sub-delims sans
  # ambiguïté) pour que le password puisse être injecté tel quel dans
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

  # Cf. infra/prod/main.tf : « custom » après restauration, réappliquer « all »
  # ouvrirait toutes les tables de TET à ce rôle.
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

  # Cf. infra/prod/main.tf : « custom » après restauration, réappliquer « all »
  # ouvrirait toutes les tables de TET à ce rôle.
  lifecycle {
    ignore_changes = [permission]
  }
}

module "redis" {
  source = "../modules/redis"

  environment        = "preprod"
  zone               = var.scaleway_zone
  node_type          = var.redis_node_type
  cluster_size       = 1
  private_network_id = local.private_network_id
}
