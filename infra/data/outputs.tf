# --- Serveur ---

output "server_id" {
  description = "ID Scaleway du serveur data."
  value       = module.app_server.server_id
}

output "server_name" {
  description = "Nom du serveur data. Clé d'idempotence côté Coolify."
  value       = module.app_server.server_name
}

output "server_public_ip" {
  description = "IP publique du serveur data. Cible des enregistrements DNS de Streamlit, Metabase, Windmill et du MCP."
  value       = module.app_server.public_ip
}

output "server_private_ip" {
  description = "IP privée du serveur data, dans le Private Network data."
  value       = module.app_server.private_ip
}

output "server_ssh_key_secret_name" {
  description = "Nom du secret Secret Manager contenant la clé privée SSH root du serveur. Enregistrée avec le serveur dans la Team Coolify « TeT - Data » par coolify.tf."
  value       = module.app_server.ssh_key_secret_name
}

output "server_sshd_host_public_key" {
  description = "Clé d'hôte SSH du serveur, imposée par Terraform. À épingler dans le known_hosts des opérateurs."
  value       = module.app_server.sshd_host_public_key
}

# --- Postgres (stats) ---

output "pg_instance_id" {
  description = "ID Scaleway de l'instance RDB stats."
  value       = module.postgres.instance_id
}

output "pg_private_endpoint_ip" {
  description = "IP privée du Postgres stats dans le VPC. C'est cette IP que les conteneurs doivent utiliser."
  value       = module.postgres.private_endpoint_ip
}

output "pg_private_endpoint_port" {
  description = "Port du Postgres stats sur l'endpoint privé."
  value       = module.postgres.private_endpoint_port
}

output "pg_database_name" {
  description = "Nom de la base de stats."
  value       = module.postgres.database_name
}

output "pg_admin_user" {
  description = "Nom de l'utilisateur admin Postgres stats."
  value       = module.postgres.admin_user_name
}

output "pg_admin_password" {
  description = "Mot de passe admin généré (terraform output -raw pg_admin_password)."
  value       = module.postgres.admin_password
  sensitive   = true
}

output "pg_private_connection_uri" {
  description = "URI Postgres admin via le réseau privé. Réservée aux opérateurs : les conteneurs utilisent stats_writer_private_connection_uri."
  value       = module.postgres.private_connection_uri
  sensitive   = true
}

output "stats_writer_private_connection_uri" {
  description = "URI Postgres du rôle stats_writer (lecture/écriture sur stats) via le réseau privé. Pour les scripts de calcul et Streamlit (conteneurs Coolify)."
  value = format("postgres://%s:%s@%s:%d/%s?sslmode=require",
    scaleway_rdb_user.stats_writer.name, random_password.stats_writer.result,
  module.postgres.private_endpoint_ip, module.postgres.private_endpoint_port, module.postgres.database_name)
  sensitive = true
}

output "pg_tls_ca" {
  description = "Certificat auto-signé de la RDB stats, pour vérifier le TLS depuis les conteneurs."
  value       = module.postgres.certificate
  sensitive   = true
}

output "mcp_reader_private_connection_uri" {
  description = "URI Postgres du rôle mcp_reader (lecture seule) via le réseau privé. À injecter dans le serveur MCP."
  value = format("postgres://%s:%s@%s:%d/%s?sslmode=require",
    scaleway_rdb_user.mcp_reader.name, random_password.mcp_reader.result,
  module.postgres.private_endpoint_ip, module.postgres.private_endpoint_port, module.postgres.database_name)
  sensitive = true
}

output "metabase_private_connection_uri" {
  description = "URI Postgres de la base applicative Metabase via le réseau privé. À injecter dans MB_DB_CONNECTION_URI."
  value = format("postgres://%s:%s@%s:%d/%s?sslmode=require",
    scaleway_rdb_user.metabase.name, random_password.metabase.result,
  module.postgres.private_endpoint_ip, module.postgres.private_endpoint_port, scaleway_rdb_database.metabase.name)
  sensitive = true
}

# Sans sslmode : le backend refuse ce paramètre quand une CA est fournie (pg le
# ferait primer sur elle) et vérifie le certificat avec pg_tls_ca. Les deux se
# déposent ensemble : sans la CA, la connexion partirait en clair.
output "backend_reader_public_connection_uri" {
  description = "URI Postgres du rôle backend_reader (lecture seule) par l'endpoint public (ACL), pour ANALYTICS_DATABASE_URL du backend. À déposer avec pg_tls_ca (ANALYTICS_DATABASE_SSL_ROOT_CERT), jamais seule. Null sans endpoint public."
  value = module.postgres.public_endpoint_ip == null ? null : format("postgres://%s:%s@%s:%d/%s",
    scaleway_rdb_user.backend_reader.name, random_password.backend_reader.result,
  module.postgres.public_endpoint_ip, module.postgres.public_endpoint_port, module.postgres.database_name)
  sensitive = true
}

# --- Applications (applications.tf) ---

output "streamlit_basic_auth_password" {
  description = "Mot de passe basic auth de Streamlit (utilisateur tet)."
  value       = random_password.streamlit_basic_auth.result
  sensitive   = true
}
