# --- Serveur ---

output "server_id" {
  description = "ID Scaleway du serveur de production."
  value       = module.app_server.server_id
}

output "server_name" {
  description = "Nom du serveur de production. Clé d'idempotence côté Coolify."
  value       = module.app_server.server_name
}

output "server_public_ip" {
  description = "IP publique du serveur de production. Cible des enregistrements DNS de production."
  value       = module.app_server.public_ip
}

output "server_private_ip" {
  description = "IP privée du serveur de production, dans le VPC prod. Injoignable depuis Coolify : ne pas l'enregistrer comme adresse SSH."
  value       = module.app_server.private_ip
}

output "server_ssh_host" {
  description = "Adresse SSH du serveur de production pour Coolify : son IP publique, ouverte à l'instance Coolify et au VPN (ssh_allowed_ips). Valeur ssh_host de app_servers.prod dans infra/coolify."
  value       = module.app_server.public_ip
}

output "vpc_id" {
  description = "ID du VPC prod."
  value       = module.network.vpc_id
}

output "server_ssh_key_secret_name" {
  description = "Nom du secret Secret Manager contenant la clé privée SSH root du serveur. Consommé par le stack infra/coolify."
  value       = module.app_server.ssh_key_secret_name
}

output "server_sshd_host_public_key" {
  description = "Clé d'hôte SSH du serveur, imposée par Terraform. Valeur sshd_host_public_key de app_servers.<tier> dans infra/coolify, et à épingler dans le known_hosts des opérateurs."
  value       = module.app_server.sshd_host_public_key
}

# --- Postgres (prod) ---

output "pg_instance_id" {
  description = "ID Scaleway de l'instance RDB prod."
  value       = module.postgres.instance_id
}

output "pg_private_endpoint_ip" {
  description = "IP privée du Postgres de production dans le VPC. C'est cette IP que les conteneurs doivent utiliser."
  value       = module.postgres.private_endpoint_ip
}

output "pg_private_endpoint_port" {
  description = "Port du Postgres de production sur l'endpoint privé."
  value       = module.postgres.private_endpoint_port
}

output "pg_admin_user" {
  description = "Nom de l'utilisateur admin Postgres de production."
  value       = module.postgres.admin_user_name
}

output "pg_admin_password" {
  description = "Mot de passe admin généré. À récupérer après le premier apply (terraform output -raw pg_admin_password) et à stocker dans Secret Manager."
  value       = module.postgres.admin_password
  sensitive   = true
}

output "pg_tls_ca" {
  description = "Certificat de la RDB, pour vérifier son TLS hors des conteneurs (infra/scripts/restore-db.sh)."
  value       = module.postgres.certificate
  sensitive   = true
}

output "pg_database_name" {
  description = "Nom de la base de données applicative."
  value       = module.postgres.database_name
}

output "pg_private_connection_uri" {
  description = "URI Postgres via le réseau privé. À injecter dans les variables d'environnement des conteneurs de production."
  value       = module.postgres.private_connection_uri
  sensitive   = true
}

output "pg_personal_users" {
  description = "Utilisateurs Postgres personnels créés. Lu par make team-access."
  value       = module.postgres.personal_users
}

output "pg_personal_user_passwords" {
  description = "Mot de passe de chaque utilisateur personnel : terraform output -json pg_personal_user_passwords | jq -r .<prenom_nom>, à transmettre par un canal chiffré."
  value       = module.postgres.personal_user_passwords
  sensitive   = true
}

output "supabase_auth_admin_password" {
  description = "Mot de passe du rôle supabase_auth_admin. À injecter dans GOTRUE_DB_DATABASE_URL. Lu par le Makefile bootstrap-supabase-auth-roles-sql."
  value       = random_password.supabase_auth_admin.result
  sensitive   = true
}

output "supabase_storage_admin_password" {
  description = "Mot de passe du rôle supabase_storage_admin. À injecter dans STORAGE_DB_DATABASE_URL (Storage API)."
  value       = random_password.supabase_storage_admin.result
  sensitive   = true
}

# --- Redis (prod) ---

output "redis_cluster_id" {
  description = "ID Scaleway du cluster Redis de production."
  value       = module.redis.cluster_id
}

output "redis_private_ip" {
  description = "IP privée du cluster Redis dans le VPC. Les conteneurs de production utilisent QUEUE_REDIS_URL, qui porte aussi l'authentification et le TLS."
  value       = module.redis.private_ip
}

output "redis_admin_user" {
  description = "Nom de l'utilisateur admin Redis de production."
  value       = module.redis.admin_user_name
}

output "redis_admin_password" {
  description = "Mot de passe admin Redis. À récupérer via terraform output -raw redis_admin_password."
  value       = module.redis.admin_password
  sensitive   = true
}

output "redis_private_connection_uri" {
  description = "URI Redis via le réseau privé (TLS)."
  value       = module.redis.private_connection_uri
  sensitive   = true
}

# --- Observabilité ---

output "cockpit_metrics_url" {
  description = "URL de la source de métriques custom du Cockpit prod. Cible de make cockpit-rules (API Mimir des règles)."
  value       = module.cockpit.metrics_url
}

output "grafana_dashboards_url" {
  description = "Dossier des dashboards dans le Grafana du Cockpit prod (connexion IAM)."
  value       = module.cockpit.dashboards_folder_url
}

# --- rencontres ---

output "rencontres_db_password" {
  description = "Mot de passe du rôle rencontres, pour la restauration (PGPASSWORD)."
  value       = random_password.rencontres.result
  sensitive   = true
}

output "rencontres_database_url" {
  description = "DATABASE_URL de rencontres par le réseau privé. À ranger dans le secret rencontres-database-url à la bascule (cf. rencontres.tf). sslmode=require : Prisma chiffre sans vérifier le certificat auto-signé de RDB. connection_limit=5 : taille de pool par PrismaClient, pas un plafond serveur (l'appli en instancie deux, soit 10 connexions au plus). Rien ne plafonne le rôle côté serveur."
  value = format("postgres://%s:%s@%s:%d/%s?sslmode=require&connection_limit=5",
    scaleway_rdb_user.rencontres.name, random_password.rencontres.result,
  module.postgres.private_endpoint_ip, module.postgres.private_endpoint_port, scaleway_rdb_database.rencontres.name)
  sensitive = true
}

# --- Storage API ---

output "storage_s3_access_key_id" {
  description = "Access key S3 de Storage API prod. À ranger dans le secret supabase-storage-s3-access-key-id (cf. storage.tf)."
  value       = scaleway_iam_api_key.storage.access_key
}

output "storage_s3_secret_key" {
  description = "Secret key S3 de Storage API prod. À ranger dans le secret supabase-storage-s3-secret-access-key (cf. storage.tf)."
  value       = scaleway_iam_api_key.storage.secret_key
  sensitive   = true
}
