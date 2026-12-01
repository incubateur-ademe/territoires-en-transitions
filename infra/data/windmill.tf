# Windmill sur tet-data-apps, projet tet-data : crons et lancements à la
# demande des scripts Python du data analyst, depuis l'UI, l'API ou le serveur
# MCP de Windmill (Claude Code), sans accès SSH au serveur.
#
# Compose : windmill/docker-compose.yml (Postgres embarqué, cf. son en-tête).
# Les scripts lisent et écrivent stats en stats_writer : l'URI se range dans
# une ressource Windmill, saisie dans l'UI (output
# stats_writer_private_connection_uri).
#
# Joignable par le seul VPN des opérateurs (filtre Traefik sur l'IP de la
# passerelle, cf. l'en-tête du compose) : le data analyst y a un pair
# tiers = ["data"]. Pas de basic auth : elle prendrait l'en-tête Authorization
# des jetons d'API et du MCP. Windmill crée au premier démarrage le superadmin
# admin@windmill.dev / changeme : le remplacer quand même dès la fin du premier
# déploiement (cf. infra/README.md). Comme Metabase, rien n'est déployé à
# l'apply.

resource "random_password" "windmill_db" {
  length  = 32
  special = false
}

resource "coolify_service" "windmill" {
  name             = "windmill"
  description      = "Windmill du tier data (crons et scripts Python). Géré par Terraform (infra/data/windmill.tf)."
  project_uuid     = coolify_project.data.uuid
  server_uuid      = coolify_server.server.uuid
  environment_name = "production"

  # Pas d'urls : le routage et le filtre VPN sont portés par les labels.
  docker_compose_raw = replace(
    replace(file("${path.module}/windmill/docker-compose.yml"), "$${WINDMILL_HOST}", "windmill.${local.data_domain}"),
    "$${VPN_PUBLIC_IP}", local.vpn_public_ip,
  )

  # Rien ne démarre à la création : DNS et variables d'abord.
  instant_deploy = false
}

# Coolify crée lui-même, vide, chaque ${VAR} du compose : un POST de
# coolify_environment_variable répond 409. envs_bulk passe par un PATCH, qui
# met à jour la variable existante.
resource "coolify_envs_bulk" "windmill" {
  resource_type = "service"
  resource_uuid = coolify_service.windmill.uuid
  variables = {
    WINDMILL_DB_PASSWORD = random_password.windmill_db.result
  }
}
