# Versionné : aucune valeur secrète ici (les secrets arrivent par TF_VAR_ ou
# Secret Manager).

project_id      = "ab89df2d-0d28-4b5b-9ad8-74e5160e9a31"
main_project_id = "ddfb298c-fbcf-4b11-a133-76200482002d"

# IP de sortie de l'instance Coolify de l'incubateur. La passerelle VPN est
# ajoutée d'office (platform.tf).
ssh_allowed_ips = ["51.15.216.229/32"]

# Avant la mise en service réelle de la production, revoir au minimum :
#   server_instance_type          — dimensionner sur la charge mesurée
#   pg_is_ha_cluster              — HA à activer
#   pg_volume_size_in_gb          — taille réelle de la base + marge

# Destinataires des alertes du Cockpit prod (observability.tf).
alert_emails = ["alerting@territoiresentransitions.fr"]

# Clés SSH publiques des opérateurs (utilisateur tet-ops), une par opérateur.
# Commentaire de clé : prenom.nom, pas d'e-mail (fichier public).
server_ssh_authorized_keys = [
  "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAINFY3vI0e/1bszOi6Qfe1nE1vZe22UrXpGH4COH8hYCM fred.arnoux",
]

# Clés limitées au tunnel vers la base (sans shell, donc sans sudo), même format.
server_ssh_db_tunnel_keys = [
  "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIEUfD0AzsuXkZzaFh6nGI06ki9yo/nLP14JktLJdn1gm gael.servaud",
  "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIDexs5zbJYkTLcrf3SVlnROQp560aIQKWs3jLQGuioaP marc.rutkowski",
  "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIJPhdQZJQjDqOxLp6P+NIGHBtkOqG4Wr0ip7c7tgFZuK leny.bernard",
  "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIGgB5ATzPPKQbD3vOOAq13mm695wZ0zBkhekokHyGn/t emilien.escalle",
  "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIKaGymTQ6PHPg8TLlYS5nqlHDo4SJg6pUQv94W58Ndiw mehdi.louraoui",
]

# Utilisateurs Postgres personnels, pour se connecter à la base depuis un client
# SQL (cf. infra/README.md). Après l'apply : make team-access.
pg_personal_users = [
  "emilien_escalle",
  "fred_arnoux",
  "gael_servaud",
  "leny_bernard",
  "marc_rutkowski",
  "mehdi_louraoui",
]
