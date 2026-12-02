# Tier preview : environnements éphémères, un par pull request.
#
# Aucune base managée ici. Chaque preview embarque son propre Postgres et
# son propre Redis conteneurisés, créés et détruits avec elle — provisionner une
# instance RDB par PR serait lent (plusieurs minutes) et coûteux à l'unité.
#
# Ce stack ne fait que fournir le socle : le serveur, le ramasse-miettes
# disque et le registre des bases issues de la prod. La stack d'une PR est
# décrite par docker-compose.yml, que Coolify déploie en preview
# (infra/coolify/preview-application.tf).

module "app_server" {
  source = "../modules/app-server"

  tier                   = "preview"
  zone                   = var.scaleway_zone
  instance_type          = var.server_instance_type
  root_volume_size_in_gb = var.server_root_volume_size_in_gb

  private_network_id   = local.private_network_id
  private_ipv4_address = var.server_private_ipv4_address

  # Port 22 ouvert à la seule instance Coolify de l'incubateur et à la
  # passerelle VPN des opérateurs.
  ssh_allowed_ips     = local.ssh_allowed_ips
  ssh_authorized_keys = var.server_ssh_authorized_keys

  # Chaque PR tire de nouvelles images et laisse derrière elle des couches
  # orphelines. Sans GC, le volume racine sature en quelques semaines.
  docker_gc_enabled = true
  docker_gc_until   = var.docker_gc_until

  # Rien à préserver : chaque preview est recréable depuis sa PR.
  deletion_protection = false
}

# Images de base des previews tirées de la prod (anonymisée), construites par
# .github/workflows/preview-db-prod.yml et choisies par le label `preview-db-prod-anon`.
# Données de production : registre privé, en France, plutôt que GHCR. Les clés
# API (écriture pour la CI, lecture pour le serveur) sont créées à la main par
# l'admin de l'organisation (cf. infra/README.md, Previews).
resource "scaleway_registry_namespace" "preview_db" {
  name      = "tet-preview-db"
  is_public = false
}
