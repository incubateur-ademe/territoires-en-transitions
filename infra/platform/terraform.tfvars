# Versionné : aucune valeur secrète ici (les secrets arrivent par TF_VAR_ ou
# Secret Manager).

# Projets créés par l'admin de l'organisation (cf. README « Prérequis admin »).
main_project_id             = "ddfb298c-fbcf-4b11-a133-76200482002d"
prod_project_id             = "ab89df2d-0d28-4b5b-9ad8-74e5160e9a31"
database_backups_project_id = "6f1fbb1d-dbe8-4de6-bfdc-42b1a0c61404"

# --- VPN des opérateurs (cf. README « Accès aux serveurs (VPN) ») ---

# wg pubkey de la clé privée tet-platform-vpn-private-key (publique, sans secret).
vpn_public_key = "g7bMx1H7nH4prX+DBorcFRE/sPr9KW4wzQe4K8GklmA="

# Un pair par opérateur : sa clé publique (wg pubkey) et son adresse dans le
# tunnel (10.99.0.1 est la passerelle).
vpn_peers = {
  "fred.arnoux" = { public_key = "aX23oguuyiHmi8JXSVwaaRmTBGkrd6qeQtgjh1uNlTg=", address = "10.99.0.2" }
  # Data analyst : accès restreint au tier data.
  "baptiste.larrouy" = { public_key = "2TN9K3RrLscZDvtn7qMduAQYOKT/ATUVKLTWwBznKSk=", address = "10.99.0.3", tiers = ["data"] }
  "gael.servaud"     = { public_key = "Uo4B4FlZouOnR0FnXMk1wZKufk4bHXZHndIljfkBCG0=", address = "10.99.0.4" }
  "marc.rutkowski"   = { public_key = "OZinK1VP3AXdZjyR4Dk6L2xY2uuwSJUpOjsZpbUD7jE=", address = "10.99.0.5" }
  "leny.bernard"     = { public_key = "/jXDJNDIYUVgOhPCKNRtBVH5j6v1Rh3GNBnsez4YTWw=", address = "10.99.0.6" }
  "emilien.escalle"  = { public_key = "ak1gKOjDd17tQAY6LsqbddD8XZP6viQo6lkzjSA86D8=", address = "10.99.0.7" }
  "mehdi.louraoui"   = { public_key = "30QN/PU+7VOW5/XpODIzFGkOncT8aIYgWf6OXZqEHFc=", address = "10.99.0.8" }
}

# Clés SSH publiques des opérateurs qui administrent la passerelle
# (ssh tet-ops@10.99.0.1). Commentaire de clé : prenom.nom, pas d'e-mail.
vpn_ssh_authorized_keys = [
  "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAINFY3vI0e/1bszOi6Qfe1nE1vZe22UrXpGH4COH8hYCM fred.arnoux",
]
