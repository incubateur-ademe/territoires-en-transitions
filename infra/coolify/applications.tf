# --- Applications ---
#
# Les applications « image Docker » de chaque environnement : leur forme
# (image, domaines, port, healthcheck), pas leur version. Le tag d'image
# appartient à la CD (scripts/coolify-deploy.sh) ; Terraform ne le pose qu'à la
# création et l'ignore ensuite. Les variables d'environnement suivent leur
# propre chemin (cf.
# doc/plans/2026-09-25-001-infra-env-vars-secret-manager-vers-coolify-plan.md).
#
locals {
  # Ce qui ne dépend pas de l'environnement.
  #
  # health_path vide : pas de check HTTP Coolify, le HEALTHCHECK de l'image
  # suffit (apps/app, apps/backend et apps/tools en portent un sur /version,
  # apps/site sur / — leur image n'a pas curl, et le wget de busybox vise localhost, résolu
  # en ::1 alors que Next n'écoute qu'en IPv4).
  #
  # probe_path : chemin que sonde Alloy sur le premier domaine (services.tf).
  application_catalog = {
    app = {
      image       = "ghcr.io/incubateur-ademe/tet-app"
      port        = 3000
      health_path = ""
      probe_path  = ""
    }
    backend = {
      image       = "ghcr.io/incubateur-ademe/tet-backend"
      port        = 3000
      health_path = ""
      probe_path  = "/version"
    }
    site = {
      image       = "ghcr.io/incubateur-ademe/tet-site"
      port        = 3000
      health_path = ""
      probe_path  = ""
    }
    # Workers BullMQ (file webhook-notifications du backend) et tâches
    # planifiées. Exposée pour le rappel Crisp (/api/crisp/sessions/callback).
    tools = {
      image       = "ghcr.io/incubateur-ademe/tet-tools"
      port        = 3000
      health_path = ""
      probe_path  = "/version"
    }
  }

  # Ce qui en dépend : serveur (tier) et domaines servis. L'environnement
  # Coolify est celui du même nom dans le projet tet (main.tf).
  #
  # Le backend sert aussi app.…/api : les appels du navigateur passent par
  # l'origine de l'app (BACKEND_BROWSER_URL), chemin conservé tel quel
  # (is_stripprefix_enabled = false). Traefik classe
  # les routers par longueur de règle : Host && PathPrefix(/api) passe devant
  # le Host seul de l'app.
  #
  # Les noms de prod pointent encore vers Koyeb : déclarés en http:// tant que
  # leur DNS n'est pas basculé, sinon Traefik tenterait des certificats Let's
  # Encrypt voués à l'échec (cf. infra/README.md « Applications Git »). La
  # bascule en https:// se fait par hôte, pas par application, juste après la
  # bascule de son DNS : app.…/api (backend) passe en https avec l'app, dans le
  # même apply, et les deux applications sont redéployées. Sinon Traefik
  # demande un certificat pour un hôte encore sur Koyeb, ou https://app.…/api
  # tombe sur l'app (précondition plus bas). Le premier domaine est l'URL
  # publique (env-manifest.tf), toujours en https.
  application_environments_catalog = {
    preprod = {
      server = "nonprod"
      domains = {
        app     = ["https://app.preprod.territoiresentransitions.fr"]
        backend = ["https://api.preprod.territoiresentransitions.fr", "https://app.preprod.territoiresentransitions.fr/api"]
        site    = ["https://preprod.territoiresentransitions.fr"]
        tools   = ["https://tools.preprod.territoiresentransitions.fr"]
      }
    }
    prod = {
      server = "prod"
      domains = {
        app     = ["https://app.territoiresentransitions.fr"]
        backend = ["https://api.territoiresentransitions.fr", "https://app.territoiresentransitions.fr/api"]
        # www d'abord (URL publique) ; Traefik redirige l'apex vers www
        # (redirect = "www" plus bas), sans règle Cloudflare.
        site = ["https://www.territoiresentransitions.fr", "https://territoiresentransitions.fr"]
        # Nouveau nom, que Koyeb ne sert pas (tools y est sur un *.koyeb.app) :
        # https:// d'emblée, /queues demande la clé service role en basic auth.
        # Son enregistrement A doit exister avant le premier déploiement, sinon
        # Traefik échoue à obtenir le certificat.
        tools = ["https://tools.territoiresentransitions.fr"]
      }
    }
  }

  # Une entrée par couple environnement/application activé, clé « env/app » :
  # c'est aussi l'identifiant du marqueur (tet-app=env/app) dans Coolify.
  applications = merge([
    for env, e in local.application_environments_catalog : {
      for app, domains in e.domains : "${env}/${app}" => merge(local.application_catalog[app], {
        env     = env
        app     = app
        server  = e.server
        domains = domains
      })
    } if contains(var.application_environments, env)
  ]...)

  # Schémas déclarés par hôte, toutes applications confondues.
  application_host_schemes = {
    for d in flatten([for a in local.applications : a.domains]) :
    regex("^https?://([^/]+)", d)[0] => split("://", d)[0]...
  }
}

# Le marqueur (tet-app=env/app) de la description est la clé que
# coolify-push-env.sh et coolify-deploy.sh utilisent pour retrouver
# l'application : il ne bouge pas. Coolify ≥ 4.7 refuse « [ ] : » dans une
# description, d'où ce format pour tous les marqueurs (tet-<type>=<id>).
resource "coolify_application_docker_image" "app" {
  for_each = local.applications

  name             = each.value.app
  description      = "${each.value.app} ${each.value.env}. Géré par Terraform (infra/coolify/applications.tf). (tet-app=${each.key})"
  project_uuid     = coolify_project.tet.uuid
  server_uuid      = coolify_server.app[each.value.server].uuid
  environment_name = local.coolify_environment_names[each.value.env]

  docker_image = each.value.image
  # Posé à la création seulement : ensuite la CD le PATCH à chaque déploiement
  # et Terraform ne doit ni le voir en drift, ni le remettre.
  docker_registry_image_tag = var.application_initial_image_tag
  ports_exposes             = tostring(each.value.port)
  domains                   = join(",", each.value.domains)
  # "www" ajouterait www. devant tout hôte qui n'en a pas : prod/site seulement.
  redirect               = each.key == "prod/site" ? "www" : "both"
  is_force_https_enabled = alltrue([for d in each.value.domains : startswith(d, "https://")])
  # Chemin conservé tel quel pour app.…/api (cf. ci-dessus).
  is_stripprefix_enabled = false
  # Hors prod, X-Robots-Tag: noindex, nofollow sur tous les domaines : le site
  # se déclare indexable en dur (apps/site/app/layout.tsx).
  noindex_domains = each.value.env == "prod" ? [] : each.value.domains
  # health_path vide : pas de check HTTP Coolify, le HEALTHCHECK de l'image
  # suffit. Sinon un check HTTP conditionne la bascule de trafic au déploiement.
  health_check_enabled = each.value.health_path != ""
  health_check_path    = each.value.health_path != "" ? each.value.health_path : "/"
  # Rien n'est déployé à la création : les variables ne sont pas encore poussées.
  instant_deploy = false

  # L'environnement doit exister ; « production » vient avec le projet.
  depends_on = [coolify_environment.env]

  lifecycle {
    ignore_changes = [docker_registry_image_tag]
    precondition {
      condition     = alltrue([for schemes in local.application_host_schemes : length(distinct(schemes)) == 1])
      error_message = "Un même hôte est déclaré en http:// et en https:// (app.…/api du backend suit l'hôte de l'app) : passer tous ses domaines en https:// dans le même apply."
    }
  }
}

# --- Analyse nocturne des fiches (prod) ---
#
# La RDB de prod n'a pas d'endpoint public : le passage quotidien tourne dans
# le conteneur du backend, avec ses variables (dont MISTRAL_API_KEY), et non
# plus sur un runner GitHub. Heure en UTC, comme db-tasks.tf. Un redéploiement
# du backend interrompt le passage en cours. Passage ponctuel :
# infra/README.md, « Analyse des fiches ».
#
# Suspendre la tâche : `enabled = false` ici. Désactivée dans l'UI, le prochain
# apply la réactive.
resource "coolify_scheduled_task" "analyze_fiches" {
  for_each = { for k, a in local.applications : k => a if k == "prod/backend" }

  application_uuid = coolify_application_docker_image.app[each.key].uuid
  name             = "analyze-fiches"
  command          = "node dist/collectivites/analysis/analyze-fiches/analyze-fiches.script.js"
  frequency        = "0 23 * * *"
  timeout          = 21600
}

# --- Outils internes ---
#
# Images publiques, configurées par variables (manifeste) : pas de build ni de
# CD, la version se monte ici. Rien ne redéploie un outil : après la création,
# un changement de tag ou de variables, lancer
# `APP_ID=<env>/<outil> infra/scripts/coolify-deploy.sh`. Un outil par
# serveur, partagé par ses environnements, rattaché à l'environnement Coolify
# listé dans `envs` (preprod pour tet-nonprod-apps). Leur HEALTHCHECK d'image
# suffit.
#
# mailpit : boîte de réception des emails hors prod (backend, GoTrue). SMTP
# publié sur le port 1025 de l'hôte, toutes interfaces, joint par l'IP privée
# du serveur : GoTrue n'est pas sur le réseau coolify. Le SMTP est sans mot de
# passe : seul le security group, qui ne laisse entrer que 22/80/443 en
# public, le garde hors d'Internet. Interface web derrière MP_UI_AUTH. Les
# previews ont leur propre Mailpit (infra/preview/docker-compose.yml).
#
# clamav : analyse antivirus des fichiers déposés, sur chaque serveur qui
# porte un backend. Aucun domaine, clamd n'a pas d'authentification :
# joignable sur le seul réseau Docker coolify, alias « clamav » (CLAMAV_HOST
# du backend). Voir .docker/clamav/README.md.
locals {
  tool_catalog = {
    mailpit = {
      envs    = ["preprod"]
      image   = "axllent/mailpit"
      tag     = "v1.33.1"
      port    = 8025
      alias   = "mailpit"
      ports   = "1025:1025"
      domains = { preprod = ["https://mailpit.preprod.territoiresentransitions.fr"] }
    }
    clamav = {
      envs    = ["preprod", "prod"]
      image   = "clamav/clamav"
      tag     = "1.5.4"
      port    = 3310
      alias   = "clamav"
      ports   = null
      domains = {}
    }
  }

  tool_applications = merge([
    for env in var.application_environments : {
      for tool, t in local.tool_catalog : "${env}/${tool}" => merge(t, {
        env     = env
        app     = tool
        server  = local.application_environments_catalog[env].server
        domains = lookup(t.domains, env, [])
      }) if contains(t.envs, env)
    }
  ]...)
}

resource "coolify_application_docker_image" "tool" {
  for_each = local.tool_applications

  name             = each.value.app
  description      = "${each.value.app} du serveur ${each.value.server}. Géré par Terraform (infra/coolify/applications.tf). (tet-app=${each.key})"
  project_uuid     = coolify_project.tet.uuid
  server_uuid      = coolify_server.app[each.value.server].uuid
  environment_name = local.coolify_environment_names[each.value.env]

  docker_image              = each.value.image
  docker_registry_image_tag = each.value.tag
  ports_exposes             = tostring(each.value.port)
  ports_mappings            = each.value.ports
  custom_network_aliases    = each.value.alias
  autogenerate_domain       = false
  domains                   = length(each.value.domains) > 0 ? join(",", each.value.domains) : null
  is_force_https_enabled    = length(each.value.domains) > 0
  noindex_domains           = each.value.domains
  health_check_enabled      = false
  instant_deploy            = false

  depends_on = [coolify_environment.env]
}
