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
  "ssh-rsa AAAAB3NzaC1yc2EAAAADAQABAAACAQDMCbSTRK+8cUXFQaL1DSplExi9UaNF8ICLcqjLzSXEYIDO9ysdcd7xAKZoOrppt/MlI76nvEjidGRJ8B2Yk43/cj7FMTscCOl2tGhEbcNv+VdNuH+quU5SPog2kdqMIJjGCOcWQoywVl4ajdWZMk78emu3cxDiJJRaImNTrH1UVTTgYmLm6nsmEz69TrSo9m/8nhqSXP7kU7A4BCIhIg8XiesV3OCtGlVXX4MCZ/SDjHq9GEeIjG8v0h34AJEGVrqMy9cY3IMS0QO8MDRQcubpri6trjqhYi30p52XUXoldByh+E/BxaoCnGOTrogsmwo9KCWtakDspiWpJ4mrVnXav3padJQMfUK5vNRzjkMuAqMlfam6DQKxSAKJCDOcly5PIgxsQ223Ewio1QuA+RKvit50WbX0sRYwX/bGDs9iEwN6MZChRX7tyJyf3u0c+ZkwU80Qsw97T0ST5Zx74X9kizkZm0LgWB9nV1/bYLVmCKqlGkqTzWwtmXEQX34DuNXKDS3IZ4DPlEOASmyT/Sbb9LbjSA7WOtZjWCuxKmxyK2mCHgjbFQE+5F3LtCFDewkwVcayhknzsklE29bJPKhFJGFsZEvA/hij/hTG3rf55HhOPHhRMp4W6Hu5qdZCHcxm85dQ4TQOwl/QmsSLW+BWjipHe4FLidy1IQY+ifoeTQ== emilien.escalle",
]
