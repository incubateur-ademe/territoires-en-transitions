# Versionné : aucune valeur secrète ici (les secrets arrivent par TF_VAR_ ou
# Secret Manager). Le token de la Team Coolify « TeT - Data » arrive par
# TF_VAR_coolify_data_token :
#
#   source infra/scripts/tf-env.sh
#   source infra/scripts/coolify-env.sh

project_id = "ddfb298c-fbcf-4b11-a133-76200482002d"

# Projet de production : seule l'IP publique de son serveur y est lue.
prod_project_id = "ab89df2d-0d28-4b5b-9ad8-74e5160e9a31"

# Backends applicatifs autorisés à lire la base de stats (endpoint public + ACL).
# Ajouter "prod" quand le backend de prod aura quitté Koyeb, dont les IP de
# sortie ne sont pas fixes.
pg_public_reader_tiers     = ["nonprod"]
pg_public_endpoint_enabled = true

# Instance Coolify de l'incubateur (Team « TeT - Data »).
coolify_endpoint = "https://ops.incubateur.ademe.fr/api/v1"

# IP de sortie de l'instance Coolify de l'incubateur. La passerelle VPN est
# ajoutée d'office (platform.tf).
ssh_allowed_ips = ["51.15.216.229/32"]

# Clés SSH publiques des opérateurs (utilisateur tet-ops), une par opérateur.
# Commentaire de clé : prenom.nom, pas d'e-mail (fichier public).
server_ssh_authorized_keys = [
  "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAINFY3vI0e/1bszOi6Qfe1nE1vZe22UrXpGH4COH8hYCM fred.arnoux",
  "ssh-rsa AAAAB3NzaC1yc2EAAAADAQABAAACAQDMCbSTRK+8cUXFQaL1DSplExi9UaNF8ICLcqjLzSXEYIDO9ysdcd7xAKZoOrppt/MlI76nvEjidGRJ8B2Yk43/cj7FMTscCOl2tGhEbcNv+VdNuH+quU5SPog2kdqMIJjGCOcWQoywVl4ajdWZMk78emu3cxDiJJRaImNTrH1UVTTgYmLm6nsmEz69TrSo9m/8nhqSXP7kU7A4BCIhIg8XiesV3OCtGlVXX4MCZ/SDjHq9GEeIjG8v0h34AJEGVrqMy9cY3IMS0QO8MDRQcubpri6trjqhYi30p52XUXoldByh+E/BxaoCnGOTrogsmwo9KCWtakDspiWpJ4mrVnXav3padJQMfUK5vNRzjkMuAqMlfam6DQKxSAKJCDOcly5PIgxsQ223Ewio1QuA+RKvit50WbX0sRYwX/bGDs9iEwN6MZChRX7tyJyf3u0c+ZkwU80Qsw97T0ST5Zx74X9kizkZm0LgWB9nV1/bYLVmCKqlGkqTzWwtmXEQX34DuNXKDS3IZ4DPlEOASmyT/Sbb9LbjSA7WOtZjWCuxKmxyK2mCHgjbFQE+5F3LtCFDewkwVcayhknzsklE29bJPKhFJGFsZEvA/hij/hTG3rf55HhOPHhRMp4W6Hu5qdZCHcxm85dQ4TQOwl/QmsSLW+BWjipHe4FLidy1IQY+ifoeTQ== emilien.escalle",
]

# Emails de Metabase par Brevo (secret tet-data-metabase-smtp, cf. README).
metabase_smtp_enabled = true

# Applications IAM du bucket tet-prod-anon, créées par l'admin de l'organisation
# (cf. prod-anon-bucket.tf).
prod_anon = {
  writer_application_id = "bdf0f961-314e-4037-85c0-b9e2af2be920" # tet-prod-anon-writer
  reader_application_id = "f7d1a8df-dbb2-4c28-b979-42b66e9b54e8" # tet-prod-anon-reader
}
