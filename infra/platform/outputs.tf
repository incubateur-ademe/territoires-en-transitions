# --- Réseau ---

output "vpc_id" {
  description = "ID du VPC partagé."
  value       = module.network.vpc_id
}

output "private_network_ids" {
  description = "IDs des Private Networks, indexés par tier."
  value       = module.network.private_network_ids
}

output "private_network_subnets" {
  description = "CIDR IPv4 des Private Networks, indexés par tier."
  value       = module.network.private_network_subnets
}

output "network_plan" {
  description = "Plan d'adressage complet. Les stacks applicatifs doivent déclarer les mêmes IP privées de serveur."
  value       = var.network_plan
}

# --- Passerelle VPN ---

output "vpn_public_ip" {
  description = "IP publique de la passerelle VPN. Les stacks nonprod, preview, prod et data la lisent d'office (platform.tf)."
  value       = module.vpn.public_ip
}

output "vpn_private_ip" {
  description = "IP privée de la passerelle VPN."
  value       = module.vpn.private_ip
}

output "vpn_endpoint" {
  description = "Endpoint WireGuard des postes opérateurs."
  value       = module.vpn.endpoint
}

output "vpn_client_allowed_ips" {
  description = "AllowedIPs de la configuration WireGuard de chaque poste, par nom de pair (terraform output -json vpn_client_allowed_ips | jq -r '.\"prenom.nom\"')."
  value       = module.vpn.client_allowed_ips
}

output "vpn_gateway_tunnel_ip" {
  description = "Adresse de la passerelle dans le tunnel : cible SSH (tet-ops) pour l'administrer."
  value       = cidrhost(var.vpn_tunnel_cidr, 1)
}

output "vpn_sshd_host_public_key" {
  description = "Clé d'hôte SSH de la passerelle, à épingler dans known_hosts."
  value       = module.vpn.sshd_host_public_key
}

# --- Stockage ---

output "database_backups_bucket_name" {
  description = "Nom du bucket des dumps de la BDD de prod. À reporter dans la variable BACKUP_BUCKET de l'environnement GitHub prod."
  value       = scaleway_object_bucket.database_backups.name
}

output "database_backups_s3_endpoint" {
  description = "Endpoint S3 régional (path-style), sans le nom du bucket. À reporter dans la variable BACKUP_ENDPOINT_URL de l'environnement GitHub prod."
  value       = "https://s3.${var.scaleway_region}.scw.cloud"
}

output "prod_project_id" {
  description = "ID du projet Scaleway de production. À reporter dans la variable project_id du stack infra/prod."
  value       = var.prod_project_id
}

output "main_project_id" {
  description = "ID du projet Scaleway principal. À reporter dans la variable project_id du stack infra/preview."
  value       = var.main_project_id
}

output "vpn_client_configs" {
  description = "tet.conf de chaque poste, par nom de pair, sans sa clé privée (à remplir par l'opérateur) : terraform output -json vpn_client_configs | jq -r '.\"prenom.nom\"'."
  value = {
    for name, p in var.vpn_peers : name => <<-EOT
      [Interface]
      PrivateKey = <contenu de tet.key>
      Address = ${p.address}/32

      [Peer]
      PublicKey = ${var.vpn_public_key}
      Endpoint = ${module.vpn.endpoint}
      AllowedIPs = ${module.vpn.client_allowed_ips[name]}
      PersistentKeepalive = 25
    EOT
  }
}
