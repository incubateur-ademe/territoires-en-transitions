---
title: "infra: Applications Coolify as code, de preprod à la prod"
type: infra
status: plan
date: 2026-10-06
---

# Applications Coolify as code

## Point de départ

L'infra est en place et Coolify (4.3.19) la voit entièrement :

| Objet | État |
|---|---|
| Serveurs `tet-nonprod-apps`, `tet-prod-apps`, `tet-preview-apps` | joignables, Traefik démarré, marqueur `[tet-server:<tier>]` |
| Projets `tet-preprod`, `tet-staging`, `tet-prod`, `tet-preview` | créés par `infra/coolify`, un environnement `production` chacun |
| Applications, services, bases | **aucun** |

Reste à mettre les applications dedans, avec le moins de clics possible. La règle de
partage retenue :

| Qui | Possède | Mécanisme |
|---|---|---|
| Terraform (`infra/coolify`) | la **forme** : image, domaines, port, healthcheck, serveur, projet | `applications.tf` → `coolify-upsert-application.sh` |
| Terraform + Secret Manager | la **configuration** : variables d'environnement | plan [`2026-09-25-001`](2026-09-25-001-infra-env-vars-secret-manager-vers-coolify-plan.md) |
| La CD (GitHub Actions) | la **version** : tag d'image | `coolify-deploy.sh` (PATCH du tag + `POST /deploy`) |

Terraform ne pose le tag qu'à la création : un `apply` ne peut jamais ramener une
application à une version antérieure. La CD retrouve l'application par son marqueur
`[tet-app:<env>/<app>]` : aucun UUID à recopier, ni dans `terraform.tfvars`, ni dans les
secrets GitHub. Ça règle au passage le piège 10 du plan des variables (« UUID posés à la
main »).

Le provider `sierrajc/coolify` 0.10.2 n'a pas de ressource `coolify_application` ni de base
Redis. On reste donc sur le pattern `terraform_data` + script d'API déjà utilisé pour les
serveurs (cf. la décision du 2026-10-02 de ne pas passer à `coolify-terraform/coolify`).

## Étape 0 — DNS (prérequis, manuel)

Aujourd'hui `app.preprod`, `api.preprod` et `supabase-api.preprod` pointent encore sur
l'ancienne VM preprod (`212.47.244.102`), et aucun nom `*.staging` / `*.preview` ne résout.
Tant que c'est le cas, Traefik ne peut pas obtenir de certificat Let's Encrypt (HTTP-01).

1. `scw domain external-domain register domain=territoiresentransitions.fr` (une fois).
2. `dns_enabled = true` dans `platform/terraform.tfvars`, apply, puis poser chez le
   registrar les NS donnés par `terraform -chdir=infra/platform output -json dns_zone_nameservers`.
3. `dns_enabled = true` dans `nonprod/` et `preview/`, apply : wildcard + apex vers l'IP
   publique du serveur du tier.

*Vérif* : `dig +short app.preprod.territoiresentransitions.fr` renvoie l'IP de
`tet-nonprod-apps` (`terraform -chdir=infra/nonprod output -raw server_public_ip`).

## Étape 1 — Déclarer les applications preprod (fait dans ce changement)

- `infra/coolify/applications.tf` : catalogue des applications (`app`, `backend`, `site`)
  × environnements (`preprod`, `staging`, `prod`), filtré par
  `var.application_environments` (défaut `["preprod"]`).
- `infra/scripts/coolify-upsert-application.sh` : `POST /applications/dockerimage` avec
  `instant_deploy: false`, ou `PATCH /applications/{uuid}`. Le tag n'est envoyé qu'à la
  création.

```sh
source infra/scripts/tf-env.sh && source infra/scripts/coolify-env.sh
cd infra/coolify
terraform plan -out=tfplan     # attendu : 3 to add (preprod/app, preprod/backend, preprod/site)
terraform apply tfplan
terraform plan                 # attendu : No changes
```

Rien ne démarre : sans variables, `apps/app` crash-loope au boot (`validateRuntimeEnv`), et
le backend aussi (`backendConfigurationSchema`). C'est voulu, le premier déploiement vient
à l'étape 3.

## Étape 2 — Variables d'environnement (fait pour preprod)

Mise en œuvre du plan [`2026-09-25-001`](2026-09-25-001-infra-env-vars-secret-manager-vers-coolify-plan.md),
avec ces écarts :

1. **Pas de variables partagées Coolify.** Une valeur commune à plusieurs applications
   vit dans un seul secret, lu pour chacune. Plus de question `{{project.X}}` /
   `{{environment.X}}` à trancher, ni de chaîne non interpolée au boot.
2. **Plus d'UUID dans les tfvars** : le push retrouve l'application par son marqueur.
3. **Le manifeste fait autorité** (`coolify_env_prune = true`) : l'API 4.3.19 ne permet
   pas de poser un `comment` sur une variable, donc pas de marqueur de propriété.
4. **Valeurs littérales reprises de Koyeb** (preprod), hôtes passés en `*.preprod`.
5. **Backend : `QUEUE_REDIS_URL` + `QUEUE_REDIS_TLS_CA`.** Le Redis managé exige
   utilisateur, mot de passe et TLS, que `QUEUE_REDIS_HOST`/`PORT` ne portaient pas.
   Correctif porté par la PR #5396, à déployer avant le backend preprod sur Coolify.
6. **Hôte GoTrue preprod : `supabase-api.preprod.territoiresentransitions.fr`.** Il
   suppose que le cookie de session est posé par sous-domaine d'environnement, et non
   plus sur `.territoiresentransitions.fr` : son nom (`sb-<premier label>-auth-token`)
   serait sinon le même en preprod, staging et prod. Changement porté par une PR à part.

Restent à faire : le contrôle manifeste ↔ code en CI (`scripts/check-env-manifest.mts`),
et les manifestes staging et prod.

## Étape 3 — Premier déploiement preprod, à la main (fait)

Choisir un SHA déjà publié sur GHCR par `cd-app.yml` / `cd-backend.yml` / `cd-site.yml`,
puis :

```sh
source infra/scripts/tf-env.sh && source infra/scripts/coolify-env.sh
for a in backend app site; do
  APP_ID=preprod/$a IMAGE_TAG=<sha> infra/scripts/coolify-deploy.sh
done
```

Le script échoue si le déploiement échoue ou dépasse 15 minutes. Vérifs : `/version` du
backend, `/api/version` de l'app (SHA attendu, pas une valeur figée), CSP de l'app qui
contient les URL Supabase et backend (étape 0 du plan des variables).

## Étape 4 — supabase-api en service Coolify (fait, à appliquer)

Mis en œuvre par `infra/coolify/services.tf` (`coolify_service`, compose réencodé par
`yamldecode`/`yamlencode` plutôt que `templatefile()`, qui buterait sur les `${VAR}` du
compose), l'entrée `supabase-api` du manifeste, et `RESOURCE=services` dans
`coolify-push-env.sh`. URL de base des templates : `{{ .SiteURL }}`. Les templates ne
passent pas par la clé `content:` du compose (Coolify l'extrait du compose stocké, et le
provider échoue en « inconsistent result after apply ») : ce sont des file storages créés par
l'API (`coolify-upsert-service-files.sh`). Ordre d'application :
`infra/nonprod` (URL Postgres de GoTrue et Storage), puis `infra/coolify`, dépôt des quatre
secrets manuels (`brevo-smtp-user`, `brevo-smtp-pass`, `supabase-storage-s3-access-key-id`,
`supabase-storage-s3-secret-access-key`), `apply` à nouveau, puis déploiement depuis l'UI.

Plan d'origine :

La stack `infra/nonprod/supabase-api/docker-compose.yml` est aujourd'hui « à coller dans
l'UI ». Pour la coder :

- `POST /services` (ou la ressource `coolify_service` du provider) avec
  `docker_compose_raw` rendu par `templatefile()` : `STACK_ENV` et `SUPABASE_API_HOST`
  deviennent des valeurs Terraform par environnement ;
- les templates d'email montés depuis `./templates/` n'existent pas sur le serveur : les
  embarquer via la clé `content:` des volumes, propre à Coolify, alimentée par `file()` ;
- marqueur `[tet-service:<env>/supabase-api]` et script d'upsert jumeau de celui des
  applications ;
- ses variables passent par le même manifeste (`/services/{uuid}/envs`).

Corriger avant : l'URL `http://localhost:3003` en dur dans `templates/confirmation.html`
(piège 14 du plan des variables).

## Étape 5 — Basculer la CD preprod de Koyeb vers Coolify

Dans `cd-app.yml`, `cd-backend.yml`, `cd-site.yml` (dont l'image reste construite par
environnement, taguée `<env>-<sha>`), remplacer pour `target == preprod`
l'étape `koyeb services update` par :

```yaml
- name: Déploie sur Coolify
  env:
    COOLIFY_ENDPOINT: ${{ vars.COOLIFY_ENDPOINT }}
    COOLIFY_TOKEN: ${{ secrets.COOLIFY_DEPLOY_TOKEN }}
    APP_ID: ${{ github.event.inputs.target }}/app
    IMAGE_TAG: ${{ steps.meta.outputs.git-short-hash }}
  run: infra/scripts/coolify-deploy.sh
```

- Token Coolify **dédié à la CI**, permissions `write` + `deploy` (le PATCH du tag exige
  `write`), jamais `root`. Un par environnement GitHub, rangé dans `COOLIFY_DEPLOY_TOKEN`.
- Les `--env` passés à Koyeb disparaissent : la configuration vit dans Coolify (étape 2).
  `DEPLOYMENT_TIMESTAMP` est le seul cas à part : il change à chaque déploiement, il ne
  peut pas vivre dans le manifeste. À poser par la CD juste avant le deploy, ou à
  abandonner au profit de la date de création du conteneur.
- Garder Koyeb pour `staging` et `prod` tant que leurs étapes ne sont pas faites.

## Étape 6 — Staging

Staging tourne sur `tet-nonprod-apps` avec Postgres et Redis **conteneurisés**.

1. Bases : `POST /databases/postgresql` et `POST /databases/redis` dans `tet-staging`,
   par un script d'upsert à marqueur `[tet-db:staging/postgres]`. Mot de passe généré par
   `random_password`, rangé dans Secret Manager, passé au script par nom de secret (pas
   par valeur). Pas de port public : les applications du même serveur les joignent par le
   réseau Docker de Coolify.
2. Backup planifié vers le S3 storage `tet-scaleway-s3` (`POST /databases/{uuid}/backups`).
3. `application_environments = ["preprod", "staging"]`, apply, variables staging, puis
   bascule de la CD staging.

## Étape 7 — Previews

Les applications « image Docker » acceptent les déploiements de preview :
`POST /deploy?uuid=…&pull_request_id=<n>&docker_tag=<sha>`, servis selon
`preview_url_template` (ex. `{{pr_id}}.preview.territoiresentransitions.fr`, couvert par
le wildcard de `infra/preview`). Ça remplacerait `deploy-test-app` (Koyeb) et
`cd-test-app-destroy.yml` (`DELETE /applications/{uuid}/previews/{pr}`).

À trancher avant : une preview a besoin d'une base. Soit une base partagée par toutes les
previews (simple, mais les migrations d'une PR cassent les autres), soit une base par PR
(isolée, mais il faut l'amorcer avec `prepare-test-db`). Proposition : base partagée
d'abord, réinitialisée chaque nuit.

## Étape 8 — Production, en phase 1 de la bascule

`application_environments` reçoit `prod` **avant** la bascule DNS : les applications sont
déployées par `cd-prod` et testées avec `curl --resolve` pendant que Koyeb sert encore la
prod. Leurs domaines sont déclarés en `http://` tant que le nom pointe vers Koyeb, pour que
Traefik ne tente pas de certificat, puis passés en `https://` hôte par hôte juste après
chaque bascule DNS. `supabase_api_environments` ne reçoit `prod` qu'en phase 2. Le reste
suit la procédure de bascule du brainstorm (`2026-05-15-001`, « Phase 1 »).

## Ce qui reste hors Terraform, volontairement

- **Le tag d'image** : possédé par la CD.
- **La suppression d'une application** : retirer une entrée du catalogue ne la supprime
  pas de Coolify. La suppression reste un geste explicite dans l'UI, à faire après avoir
  vérifié qu'elle ne sert plus. Si ça devient fréquent, ajouter un `terraform_data` de
  présence à provisioner de destruction, sur le modèle de `server_registration`.
- **`apps/tools`** : ni domaine ni inventaire des variables. À ajouter au catalogue une
  fois ces deux points connus.

## Fichiers

```
infra/coolify/applications.tf                 catalogue env × app, upsert
infra/coolify/variables.tf                    application_environments, application_initial_image_tag
infra/coolify/outputs.tf                      application_ids
infra/scripts/coolify-upsert-application.sh   POST/PATCH /applications, marqueur [tet-app:…]
infra/scripts/coolify-deploy.sh               PATCH du tag + POST /deploy + attente
```
