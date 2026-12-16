terraform {
  required_version = ">= 1.10.0"

  required_providers {
    scaleway = {
      source  = "scaleway/scaleway"
      version = "~> 2.79"
    }
    tls = {
      source  = "hashicorp/tls"
      version = "~> 4.0"
    }
  }
}

locals {
  # Nom imposé : infra/platform et infra/coolify retrouvent le serveur par ce nom.
  server_name = "tet-${var.tier}-apps"
  common_tags = concat(
    ["tet", "tier:${var.tier}", "managed-by:terraform"],
    var.tags,
  )
}

# Clé SSH que Coolify utilisera pour piloter ce serveur en root.
#
# Une clé par serveur, et non une clé partagée : permet de révoquer l'accès à un
# seul serveur (ex. compromission d'une preview) sans casser les autres. La
# publique est injectée dans root via cloud-init, la privée part dans Secret
# Manager et est enregistrée dans Coolify par le stack infra/coolify.
resource "tls_private_key" "server" {
  algorithm = "ED25519"
}

# Clé d'hôte du serveur SSH (sshd), générée par Terraform et installée par
# cloud-init au premier boot. Sa publique est connue avant toute connexion :
# les scripts qui poussent des secrets en SSH (clé root, PAT GHCR, clés S3)
# vérifient ainsi l'hôte en mode strict, au lieu d'accepter la première clé
# venue.
#
# Contrepartie : la privée transite par le state et par le user_data de
# l'instance, lisible depuis la machine elle-même via l'API de métadonnées. Un
# attaquant déjà sur la machine pourrait s'en servir pour usurper l'hôte, mais
# il n'y gagnerait rien de plus que ce qu'il a déjà.
resource "tls_private_key" "sshd_host" {
  algorithm = "ED25519"
}

# Publique de la clé d'hôte, publiée pour infra/coolify qui la lit par data
# source (vérification stricte de l'hôte). Rien de secret : Secret Manager sert
# ici de point de publication entre stacks.
#
# Le serveur ignore les changements de user_data : remplacer
# tls_private_key.sshd_host seul publierait une clé que le serveur n'a pas.
# Une rotation passe par le remplacement du serveur (ou une réinstallation de
# la clé sur la machine).
resource "scaleway_secret" "sshd_host_public_key" {
  name        = "tet-${var.tier}-server-sshd-host-public-key"
  description = "Clé d'hôte SSH publique du serveur ${local.server_name}. Publiée par Terraform, lue par infra/coolify."
  tags        = local.common_tags
}

resource "scaleway_secret_version" "sshd_host_public_key" {
  secret_id = scaleway_secret.sshd_host_public_key.id
  data      = trimspace(tls_private_key.sshd_host.public_key_openssh)
}

resource "scaleway_secret" "server_key" {
  name        = "tet-${var.tier}-server-ssh-key"
  description = "Clé privée SSH root du serveur ${local.server_name}, utilisée par Coolify. Gérée par Terraform."
  tags        = local.common_tags
}

resource "scaleway_secret_version" "server_key" {
  secret_id = scaleway_secret.server_key.id
  # Le provider gère lui-même l'encodage base64 avant l'appel API.
  data = tls_private_key.server.private_key_openssh
}

# Security group : ne filtre que l'interface *publique* sur Scaleway.
#
# Port 22 ouvert aux seuls ssh_allowed_ips : l'instance Coolify de
# l'incubateur, hors de nos VPC, et la passerelle VPN des opérateurs. Le trafic
# privé est filtré par l'ACL du VPC, pas ici.
resource "scaleway_instance_security_group" "server" {
  name = "${local.server_name}-sg"
  description = (
    length(var.ssh_allowed_ips) > 0
    ? "Serveur applicatif TET (${var.tier}). SSH public limité à : ${join(", ", var.ssh_allowed_ips)}."
    : "Serveur applicatif TET (${var.tier}). SSH public fermé."
  )
  inbound_default_policy  = "drop"
  outbound_default_policy = "accept"
  external_rules          = true
  zone                    = var.zone
}

resource "scaleway_instance_security_group_rules" "server" {
  security_group_id = scaleway_instance_security_group.server.id

  dynamic "inbound_rule" {
    for_each = var.ssh_allowed_ips
    content {
      action   = "accept"
      protocol = "TCP"
      port     = 22
      ip_range = inbound_rule.value
    }
  }

  # Trafic applicatif : Traefik (déployé par Coolify) écoute sur 80/443 et
  # termine TLS. 80 doit rester ouvert au monde pour les challenges HTTP-01
  # Let's Encrypt.
  inbound_rule {
    action   = "accept"
    protocol = "TCP"
    port     = 80
    ip_range = "0.0.0.0/0"
  }

  inbound_rule {
    action   = "accept"
    protocol = "TCP"
    port     = 443
    ip_range = "0.0.0.0/0"
  }
}

resource "scaleway_instance_ip" "server" {
  zone = var.zone
  tags = local.common_tags
}

# Sous-réseau du Private Network cible, pour vérifier au plan que l'IP privée
# demandée y appartient. Sans ça, un private_network_id recopié depuis un
# autre tier n'échoue qu'à l'apply, après création du serveur, avec un message
# IPAM peu parlant (« These IPs are in no existing subnets »).
#
# Recherché par ID, le data source ne renseigne pas `name` (reste null) : ne
# pas l'utiliser dans les messages.
data "scaleway_vpc_private_network" "server" {
  private_network_id = var.private_network_id
}

locals {
  pn_ipv4_subnet = data.scaleway_vpc_private_network.server.ipv4_subnet[0].subnet
}

# IP privée réservée : l'adresse que Coolify enregistre comme cible SSH du
# serveur. La réserver explicitement évite qu'un remplacement de NIC change
# l'adresse et casse la connexion côté Coolify.
resource "scaleway_ipam_ip" "server" {
  address = var.private_ipv4_address

  source {
    private_network_id = var.private_network_id
  }

  tags = local.common_tags

  lifecycle {
    precondition {
      condition = (
        cidrhost("${var.private_ipv4_address}/${split("/", local.pn_ipv4_subnet)[1]}", 0)
        == cidrhost(local.pn_ipv4_subnet, 0)
      )
      error_message = "private_ipv4_address (${var.private_ipv4_address}) n'appartient pas au Private Network ${var.private_network_id} (${local.pn_ipv4_subnet}) : private_network_id vise probablement le PN d'un autre tier."
    }
  }
}

resource "scaleway_instance_server" "server" {
  name  = local.server_name
  type  = var.instance_type
  image = "ubuntu_jammy"
  zone  = var.zone

  security_group_id = scaleway_instance_security_group.server.id
  ip_id             = scaleway_instance_ip.server.id

  # Le disque racine porte des données (volumes Docker) : protégé contre la suppression via l'API, et conservé si le serveur
  # est détruit. Pour détruire volontairement, passer deletion_protection à
  # false et appliquer d'abord.
  protected = var.deletion_protection

  root_volume {
    size_in_gb            = var.root_volume_size_in_gb
    delete_on_termination = !var.deletion_protection
  }

  user_data = {
    cloud-init = templatefile("${path.module}/cloud-init.yaml.tftpl", {
      server_name           = local.server_name
      coolify_public_key    = trimspace(tls_private_key.server.public_key_openssh)
      sshd_host_private_key = trimspace(tls_private_key.sshd_host.private_key_openssh)
      sshd_host_public_key  = trimspace(tls_private_key.sshd_host.public_key_openssh)
      docker_gc_enabled     = var.docker_gc_enabled
      docker_gc_until       = var.docker_gc_until
    })
  }

  tags = local.common_tags

  # cloud-init ne tourne qu'au premier boot : ignorer les changements ultérieurs
  # évite une destruction/recréation accidentelle du serveur.
  lifecycle {
    ignore_changes = [user_data]
  }
}

resource "scaleway_instance_private_nic" "server" {
  server_id          = scaleway_instance_server.server.id
  private_network_id = var.private_network_id
  ipam_ip_ids        = [scaleway_ipam_ip.server.id]
  zone               = var.zone
}

# Clés des opérateurs sur tet-ops. Le serveur ignore les changements de
# user_data : c'est cette ressource qui applique la liste, à la création du
# serveur puis à chaque changement. Le fichier est réécrit en entier : retirer
# une clé la révoque.
#
# Connexion root à l'IP publique, clé d'hôte vérifiée : l'opérateur qui
# applique doit être sur le VPN, comme pour terraform_data.ghcr_docker_login
# (infra/coolify).
# Avant les clés : permitopen ne borne que -L en TCP, et tet-ops est dans le
# groupe docker. Sans ça, une clé limitée au tunnel joindrait docker.sock par
# -L, ou ouvrirait des ports par -R. Personne ne s'en sert (Coolify : commandes
# en root, tunnels de preview : -L en TCP).
locals {
  sshd_forwarding_conf = "AllowStreamLocalForwarding no\nAllowTcpForwarding local\n"
}

resource "terraform_data" "tet_ops_authorized_keys" {
  triggers_replace = [
    var.ssh_authorized_keys,
    # Serveur recréé ⇒ rejouer.
    scaleway_instance_server.server.id,
    # Restriction sshd modifiée ⇒ rejouer : sinon un serveur dont les clés
    # ne changent pas ne la reçoit jamais.
    local.sshd_forwarding_conf,
  ]

  # Port 22 ouvert à la passerelle VPN.
  depends_on = [scaleway_instance_security_group_rules.server]

  connection {
    type        = "ssh"
    user        = "root"
    host        = scaleway_instance_ip.server.address
    private_key = tls_private_key.server.private_key_openssh
    host_key    = trimspace(tls_private_key.sshd_host.public_key_openssh)
    # Serveur neuf : sshd n'accepte la clé root qu'une fois redémarré en fin de
    # cloud-init, après les mises à jour de paquets. tet-ops existe déjà.
    timeout = "15m"
  }

  provisioner "file" {
    content     = local.sshd_forwarding_conf
    destination = "/etc/ssh/sshd_config.d/40-forwarding.conf"
  }

  provisioner "remote-exec" {
    inline = [
      "set -eu",
      "rm -f /etc/ssh/sshd_config.d/40-no-streamlocal.conf",
      "sshd -t",
      "systemctl try-reload-or-restart ssh",
    ]
  }

  provisioner "file" {
    content     = join("", [for key in var.ssh_authorized_keys : "${key}\n"])
    destination = "/root/tet-ops-authorized-keys.tmp"
  }

  provisioner "remote-exec" {
    inline = [
      "set -eu",
      "install -d -o tet-ops -g tet-ops -m 700 /home/tet-ops/.ssh",
      "install -o tet-ops -g tet-ops -m 600 /root/tet-ops-authorized-keys.tmp /home/tet-ops/.ssh/authorized_keys.new",
      "mv -f /home/tet-ops/.ssh/authorized_keys.new /home/tet-ops/.ssh/authorized_keys",
      "rm -f /root/tet-ops-authorized-keys.tmp",
    ]
  }
}
