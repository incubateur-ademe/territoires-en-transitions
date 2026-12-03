---
title: "infra: Migration de Supabase Cloud + Koyeb vers Scaleway + Coolify"
type: infra
status: brainstorm
date: 2026-05-15
---

# Migration de Supabase Cloud + Koyeb vers Scaleway + Coolify

## Overview

Migration complète de l'infrastructure de TET pour atteindre un hébergement souverain français :

- **Couche données** : Supabase Cloud → Scaleway Managed PostgreSQL + GoTrue self-hosté + Storage API self-hostée + Scaleway Object Storage + Scaleway Managed Redis
- **Couche applicative** : Koyeb (5 services) → instance Coolify auto-hébergée sur VM Scaleway
- **Infrastructure as Code** : l'ensemble des ressources Scaleway et le bootstrap de Coolify sont décrits en Terraform, dans le monorepo, et permettent un re-provisioning complet en < 1h
- **Auth** : bascule de Supabase Auth managé vers GoTrue self-hosté avec préservation du `JWT_SECRET`, des hashes bcrypt et du schéma `auth.*` — zéro reset de mot de passe, zéro déconnexion utilisateur

La bascule de prod se fait en deux phases : les applications passent de Koyeb à Coolify sans maintenance, puis les données quittent Supabase Cloud en une fenêtre de maintenance planifiée, pas en shadow mode (cf. Stratégie de bascule).

---

## Problem Frame

L'objectif primaire est la **souveraineté** de l'hébergement : ramener l'ensemble des composants chez un fournisseur de cloud français (Scaleway, zone PAR). Cela répond à des attentes structurelles du contexte TET (ADEME, beta.gouv.fr, collectivités publiques) sans être déclenché par une exigence réglementaire datée à ce jour.

Cette migration porte également une réduction de la dépendance à des produits managés tiers (Supabase Cloud, Koyeb), au profit de briques open source que l'équipe contrôle directement (GoTrue, Storage API, Postgres, Redis, Coolify). Le compromis assumé est un transfert de responsabilité opérationnelle vers l'équipe — patching OS, supervision, sauvegardes — en échange d'un alignement avec la mission produit et d'un coût d'infrastructure significativement réduit.

### Pourquoi Coolify plutôt que Kapsule

Kapsule (Kubernetes managé) a été écarté au profit de **Coolify sur VM Scaleway** pour les raisons suivantes, propres à TET :

- **Charge faible et prévisible** : pas de pics, l'auto-scaling horizontal n'est pas un pré-requis
- **SLA cible < 99.95%** : un mono-VM Coolify avec procédure de restauration documentée suffit, la HA stricte n'est pas requise
- **Équipe restreinte** : Coolify est transmissible (Docker + UI), Kubernetes ne l'est pas sans investissement long
- **Coût** : 1 VM PRO2-S vs cluster 3 nœuds Kapsule, ratio 5-10× plus bas
- **Narratif souveraineté** : un système opéré directement par l'équipe est cohérent avec la motivation initiale, là où un produit managé ajouterait une couche de dépendance

### Pourquoi GoTrue self-hosté

GoTrue (renommé `supabase/auth`) est l'image Docker open source identique à celle utilisée par Supabase Cloud. Le self-hosting permet :

- Restauration **bit-à-bit** du schéma `auth.*` (users, identities, sessions, refresh_tokens) → toutes les FK existantes (`private_utilisateur_droit.user_id` et autres) restent intactes
- Préservation du **JWT_SECRET** → les tokens existants restent valides, aucune déconnexion utilisateur
- Préservation des **hashes bcrypt** → aucun reset de mot de passe forcé
- Réutilisation des **templates email** existants (`supabase/templates/*.html`) via les variables `GOTRUE_MAILER_TEMPLATES_*`
- Aucune migration OAuth à effectuer (la config TET n'utilise que magic link + password, aucun provider externe)

---

## Requirements Trace

### Infrastructure cible

- R1. L'ensemble des ressources Scaleway est défini en **Terraform**, dans un dossier `infra/` à la racine du monorepo, organisé par environnement (`infra/preprod/`, `infra/staging/`, `infra/prod/`).
- R2. Le **state Terraform** est distant, stocké dans un bucket Scaleway Object Storage dédié, avec verrouillage. Le state n'est jamais en local.
- R3. L'**authentification CI vers Scaleway** se fait via OIDC GitHub → IAM Scaleway. Aucune clé `SCW_ACCESS_KEY` longue durée n'est stockée dans les secrets GitHub.
- R4. Les **secrets applicatifs** (JWT_SECRET, SMTP, BREVO_API_KEY, etc.) sont stockés dans Scaleway Secret Manager et référencés par data sources Terraform. Ils ne figurent jamais en clair dans le repo ni dans le state.
- R5. Un **workflow CI dédié** (`ci-infra.yml`) déclenche `terraform plan` automatiquement sur PR (avec commentaire de plan), et `terraform apply` uniquement sur `main` avec approbation manuelle via GitHub Environments.
- R6. Le dossier `infra/` est protégé par **CODEOWNERS** : seules les personnes habilitées peuvent merger.
- R7. Le **lockfile** `.terraform.lock.hcl` est versionné. `terraform fmt` et `tflint` tournent en CI.

### Plateforme applicative

- R8. Une **VM Scaleway** (gamme PRO2 ou DEV3, taille à dimensionner sur preprod) héberge **Coolify**, exposée derrière Traefik (intégré à Coolify) avec certificats Let's Encrypt automatiques.
- R9. Le **dashboard Coolify** n'est jamais exposé en clair sur internet : accès via VPN (Tailscale ou Scaleway VPC bastion), MFA activé, IP allowlist côté Scaleway Security Group.
- R10. Le **bootstrap de Coolify** sur la VM (installation, configuration initiale, hardening OS) est automatisé via cloud-init ou Ansible, déclenché par Terraform. Idempotent et versionné dans le repo.
- R11. Chaque service applicatif (`app`, `auth`, `backend`, `site`, `panier`) est déployé dans Coolify à partir des **images Docker existantes** produites par Earthly et poussées sur GHCR. La chaîne de build Earthly n'est pas modifiée.
- R12. La **CD** existante (`cd-app.yml`, `cd-backend.yml`, etc.) est adaptée : l'étape `koyeb services update` est remplacée par un appel à l'API Coolify (webhook ou API REST) qui redéploie le service ciblé.

### Services managés Scaleway

- R13. La **base de données PostgreSQL** est hébergée sur **Scaleway Managed Database for PostgreSQL** en version 15, avec snapshots automatiques et Point-In-Time Recovery activés. Conformément à la version locale (`supabase/config.toml`, `major_version = 15`).
- R14. La **file Redis** est hébergée sur **Scaleway Managed Database for Redis**, remplaçant l'instance Redis externe actuelle (`QUEUE_REDIS_HOST_*`).
- R15. Le **stockage objet** est hébergé sur **Scaleway Object Storage** (compatible S3), avec un bucket dédié par environnement. Les buckets par collectivité existants restent une convention applicative (clés/prefixes), pas des buckets S3 distincts.

### Auth (GoTrue self-hosté)

- R16. **GoTrue self-hosté** tourne en conteneur Docker sous Coolify, image officielle `supabase/auth` à une **version compatible** avec le schéma `auth.*` actuel de Supabase Cloud (version à figer après audit de `auth.schema_migrations`).
- R17. Le `JWT_SECRET` actuel de Supabase Cloud est **conservé tel quel** et injecté dans GoTrue self-hosté. Tous les tokens et refresh tokens existants restent valides.
- R18. Le schéma `auth.*` est **dumpé puis restauré intégralement** dans la nouvelle base Scaleway (tables `users`, `identities`, `sessions`, `refresh_tokens`, `mfa_factors`, et toutes les tables système GoTrue). Aucune transformation, aucun re-hash de mot de passe.
- R19. Les **templates email** sont injectés dans GoTrue via `GOTRUE_MAILER_TEMPLATES_*` à partir des fichiers `supabase/templates/*.html`. Le SMTP utilisé est Brevo (déjà en place pour TET).
- R20. GoTrue est exposé sur un **sous-domaine dédié** (ex. `supabase-api.tet.example.fr`), distinct du sous-domaine actuel de `apps/auth` (UI de login). Cette séparation isole le blast radius et facilite le rollback.
- R21. Le client `@supabase/supabase-js` côté frontend est repointé via la configuration `supabaseUrl` vers le nouvel endpoint, sans changement de code applicatif autre que la valeur de variable d'environnement.

### Storage

- R22. **Storage API self-hostée** (image `supabase/storage-api`) tourne en conteneur Coolify, configurée pour pointer vers Scaleway Object Storage en backend S3. Cela permet de conserver l'API existante (`supabase.storage.from(bucket).download/upload`) inchangée côté code applicatif.
- R23. La **migration des objets** de Supabase Storage vers Scaleway Object Storage se fait via `rclone` ou équivalent, en mode synchronisation différentielle, avec une fenêtre finale courte pour rattraper le delta.
- R24. Storage API est exposée sur un **sous-domaine dédié** (ex. `storage-api.tet.example.fr`), suivant le même pattern que GoTrue.

### Domaines et DNS

- R25. **Tous les services exposés** ont un sous-domaine dédié, géré en Terraform via le provider DNS (Scaleway DNS ou registrar tiers). Pas de reverse proxy unique avec routing par path.
- R26. Les **certificats TLS** sont émis automatiquement par Let's Encrypt via Traefik (intégré à Coolify). Pas de gestion manuelle de certificats.

---

## Pré-requis bloquants

Avant tout démarrage de la migration infra, deux chantiers applicatifs doivent être terminés. Ces deux chantiers sont déjà en cours, indépendamment de cette migration.

### P1. Fin de la migration PostgREST → tRPC

L'usage de `supabase.from(...)` (PostgREST direct depuis le frontend) doit être entièrement remplacé par des appels tRPC vers le backend NestJS. Conséquence pour la migration infra : la **RLS Postgres n'a plus besoin d'être préservée** dans son fonctionnement actuel (basé sur `auth.uid()` / `auth.jwt()` alimentés par PostgREST), ce qui simplifie radicalement la bascule DB.

Sans P1 fini, il faudrait soit self-hoster PostgREST en plus de GoTrue, soit refactoriser toutes les RLS — deux complications majeures.

### P2. Portage des Edge Functions Supabase vers le backend NestJS

Les 9 Edge Functions Deno actuelles (`crm_sync`, `export_indicateur`, `import_indicateur_emt`, `import_statut_emt`, `send_user_pai_to_brevo`, `send_users_to_brevo`, `site_send_message`, `get_panier_data_from_directus`, plus `_shared/`) doivent être ré-implémentées en TypeScript dans `apps/backend` (NestJS).

Sans P2 fini, il faudrait soit déployer un runtime Deno dans Coolify, soit garder un pont vers Supabase Cloud spécifiquement pour ces fonctions — l'un comme l'autre annule le bénéfice de souveraineté.

### P3. Suppression de l'usage de `pg_net` dans le schéma DB

Audit réalisé : **`pg_net` est utilisé dans une vingtaine de fichiers SQL** sous `data_layer/sqitch/deploy/` pour faire des appels HTTP synchrones et asynchrones depuis Postgres. Cette extension est propriétaire Supabase et n'est pas disponible sur Scaleway Managed PostgreSQL. Les usages identifiés :

- `automatisation/crm*.sql` — synchronisation CRM via webhook
- `automatisation/newsletters*.sql` et `newsletters_pai.sql` — déclenchement d'envois d'email
- `labellisation/audit*.sql`, `comparaison_audit*.sql` — appels à `personnalisation_endpoint`
- `referentiel/verification_score.sql`, `score_snapshot*.sql` — appels au score service
- `evaluation/score_service*.sql` — idem

Stratégie de remplacement (à élaborer dans le plan d'implémentation, mais à terminer **avant** la bascule infra) :

1. **Déplacer les appels HTTP côté backend NestJS** : chaque mutation qui modifiait la DB et déclenchait `net.http_*` est ré-organisée pour que le backend fasse à la fois l'écriture DB et l'appel HTTP. Privilégier ce chemin pour les cas applicatifs (CRM, newsletters, score service).
2. **`pg_notify` + worker NestJS qui écoute via `LISTEN`** : pour les cas où le trigger DB doit rester maître (cohérence transactionnelle), Postgres notifie sur changement, le backend écoute et fait l'appel HTTP. Bonne option pour les triggers d'audit.
3. **`pg_cron` + cron applicatif** : pour les cas planifiés (`verification_scores`, etc.), remplacer `net.http_*` par un cron applicatif côté backend. `pg_cron` reste utile pour les tâches purement SQL (rafraîchissement de vues matérialisées notamment).

Les extensions `pg_jsonschema` et `http` sont également créées dans le schéma mais sans usage trouvé — à droper sans risque dans le même chantier.

Ce chantier est cohérent avec P2 (portage Edge Functions) et peut être conduit en parallèle ; il appartient logiquement à la même équipe.

---

## Stratégie de bascule

### Approche retenue : deux phases, une seule fenêtre de maintenance

La bascule de prod se fait en deux temps :

- **Phase 1, sans maintenance** : app, backend, site et tools passent de Koyeb à Coolify (serveur prod), en gardant Supabase Cloud comme base, auth et stockage. Seuls le DNS et l'hébergement des conteneurs changent.
- **Phase 2, en fenêtre de maintenance** : base, auth et fichiers passent de Supabase Cloud à Scaleway (RDB, GoTrue et Storage API self-hostés, Object Storage). Les applications restent où elles sont, seules leurs variables changent.

Pourquoi deux phases :

- On valide sous le vrai trafic tout le runtime (Coolify, Traefik, certificats, CD `cd-prod`, observabilité, SMTP, ClamAV) sans toucher aux données.
- Le retour arrière de la phase 1 se limite à repointer le DNS vers Koyeb, qui reste en place.
- La fenêtre de maintenance ne porte plus que sur les données, sans changement DNS applicatif : plus courte, moins de pièces en mouvement.
- Le backend prod obtient une IP de sortie fixe, prérequis pour lire `tet-stats-pg` et éteindre la base de stats Koyeb.

RTO cible de la phase 2 : **2-4 heures** (taille DB modeste, charge faible). L'option shadow mode (réplication logique parallèle, bascule progressive) a été évaluée et écartée : complexité opérationnelle disproportionnée par rapport au coût d'une fenêtre de maintenance acceptée par les utilisateurs.

### Phase 1 : applications vers Coolify, base sur Supabase Cloud

**Prérequis**

- **Latence mesurée** : la base est désormais jointe depuis Scaleway Paris au lieu de Koyeb. Mesurer, depuis le serveur prod, le temps d'aller-retour vers Supabase Cloud et le temps de réponse de quelques routes tRPC lourdes (backend prod sur Coolify, non exposé, pointé sur Supabase). Si l'écart avec Koyeb est inacceptable, raccourcir la phase 1 au strict minimum avant la phase 2.
- **Connexion à Supabase** : la connexion directe de Supabase n'est joignable qu'en IPv6. Utiliser la même URL que Koyeb (pooler Supavisor), ou vérifier l'IPv6 du serveur prod. Si les restrictions réseau Supabase ou les IP autorisées de la clé API Brevo sont actives, y ajouter l'IP publique du serveur prod.
- **Manifeste prod** dans `infra/coolify/env-manifest.tf` : variables d'app, backend, site et tools pour `prod`, puis `prod` ajouté à `application_environments`. Valeurs de phase 1 :
  - `SUPABASE_URL`, clés anon et service role, `SUPABASE_JWT_SECRET` : celles de Supabase Cloud.
  - `SUPABASE_DATABASE_URL` : Supabase Cloud, lue dans un secret posé à la main (`supabase-cloud-database-url`). Pas dans `supabase-database-url` : `infra/prod` y écrit l'URL de la RDB à chaque apply, et une valeur manuelle serait écrasée, ce qui ferait écrire le backend dans une RDB encore vide. La phase 2 rebranche la variable sur `supabase-database-url` dans le manifeste.
  - `SUPABASE_AUTH_COOKIE_NAME` : le nom actuel, `__Host-sb-<ref du projet Supabase>-auth-token` (valeur de `vars.SUPABASE_AUTH_COOKIE_NAME` de l'environnement GitHub `prod`). Le garder **identique** en phase 2 : changer le nom du cookie déconnecterait tout le monde, même avec le même `JWT_SECRET`.
  - `ANALYTICS_DATABASE_URL` : la base de stats Koyeb, tant que les calculs du data analyst ne tournent pas sur le tier data (`tet-stats-pg` est figée au 2026-11-27 d'ici là).
  - Redis de file : celui de Scaleway (secret dérivé `queue-redis-url`), pour le backend **et** tools.
- **tools sur Coolify** : application `tools` déclarée dans `infra/coolify` en preprod (`tools.preprod.territoiresentransitions.fr`) et en prod (`tools.territoiresentransitions.fr`, nouveau nom : Koyeb la sert sur un domaine `*.koyeb.app`), manifeste preprod et prod, image construite par `cd-preprod` et promue par `cd-prod`. Elle est déclarée en `https://` d'emblée (aucun service Koyeb sur ce nom, et `/queues` demande la clé service role en basic auth) : reste à déposer ses secrets (`tools-*`, cf. `env_manual_secrets`) et à créer l'enregistrement A `tools` vers le serveur prod **avant** son premier déploiement. tools partage le Redis du backend : elle traite la file `webhook-notifications` que le backend alimente, et ses tâches planifiées (`apps/tools/src/cron/cron.config.ts`, dont `send-notifications` chaque minute) appellent le backend via `TET_API_URL`. Elle doit donc changer de Redis en même temps que le backend. Variables reprises de `cd-tools` (Crisp, Notion, Airtable, `EXTERNAL_SYSTEM_SECRET_MAP`, `SUPABASE_DATABASE_URL` sur le même secret manuel que le backend, `TET_API_TOKEN` = clé service role). `ENABLE_CRON_JOBS` reste **absente** au premier déploiement : la variable passe par `z.coerce.boolean`, donc `false` vaut vrai. Mettre à jour l'URL de rappel Crisp (`/api/crisp/sessions/callback`), qui pointe vers le domaine Koyeb, en même temps que la bascule DNS du backend : le rappel appelle le backend en tRPC via `TET_API_URL`, tools et backend doivent être à la même version.
- **SMTP sortant** : ticket Scaleway pour débloquer les ports 25/465/587 sur le projet tet-prod, ou Brevo sur le port 2525 en attendant (cf. Risques opérationnels).
- **ClamAV** et toute dépendance du backend déployée sur Koyeb : présentes sur le serveur prod.
- **Déploiement** : `cd-prod` (promotion depuis la preprod, environnement `prod-scaleway`). Applications déployées et testées avec `curl --resolve` avant tout changement DNS. Domaines déclarés d'abord en `http://`, comme pour les applications Git (cf. `infra/README.md`), pour ne pas épuiser Let's Encrypt. Le backend est déployé **sans** `RUN_MIGRATIONS` : tant que Koyeb sert la prod, les migrations restent livrées comme aujourd'hui, sinon le premier déploiement Coolify appliquerait celles de `main` sous un backend Koyeb plus ancien. **Avant chaque lancement de `cd-prod`** tant que Koyeb sert la prod, vérifier que la base Supabase Cloud contient toutes les migrations de l'image promue (`sqitch status` depuis le commit déployé en preprod : rien à déployer) ; s'il en manque, les livrer comme aujourd'hui d'abord. `cd-preprod` déploie chaque commit de `main` et `cd-prod` promeut ce qui tourne en preprod au moment où il lit le tag : désactiver `cd-preprod` (`gh workflow disable cd-preprod.yml`) avant le contrôle et attendre la fin de ses exécutions en cours ou en file (`gh run list --workflow cd-preprod.yml --limit 100 --json status --jq '.[] | select(.status != "completed")'` ne doit rien afficher ; une seule liste, sinon une exécution peut passer de `queued` à `in_progress` entre deux appels : la désactivation ne les arrête pas, et annuler un déploiement en cours n'arrête pas Coolify), le réactiver une fois `cd-prod` terminé, et vérifier dans ses logs (« Promotion de … (commit …) ») que le commit promu est bien celui contrôlé. Un commit arrivé sur `main` pendant le gel ne relance pas `cd-preprod` à la réactivation : si la preprod ne sert pas la tête de `main`, relancer la Main CI sur celle-ci. Si cette tête ne touche que du Markdown (`paths-ignore` de la Main CI), une relance ne suffit pas, car `cd-preprod` refuse un commit qui n'est plus la tête de `main` : la preprod reste sur l'image déjà contrôlée jusqu'au prochain commit applicatif, ce qui ne retarde que sa fraîcheur. Le backend Coolify lit et écrit la base de prod dès son démarrage, pas seulement après la bascule DNS (`GenerateImportDraftService.onApplicationBootstrap` expire les questions d'import et purge les checkpoints), et l'ADR 0025 ne garantit pas qu'un code récent fonctionne sur un schéma plus ancien. `cd-prod` se lance avec `publish-release` décoché jusqu'à la bascule des trois applications : une release GitHub annonce une mise en production, pas un déploiement que personne ne voit.

**Séquence**

1. **J-1** : baisser le TTL DNS des domaines du backend, de l'app et du site.
2. **Backend et tools** :
   1. tools tourne déjà sur Coolify, sans tâches planifiées : elle traite dès le départ les webhooks du backend Coolify. Avant de basculer, recontrôler que la base Supabase Cloud contient toutes les migrations de l'image promue (`sqitch status` depuis le commit promu : rien à déployer), comme avant chaque `cd-prod` (cf. Prérequis).
   2. Passer le DNS du backend vers le serveur prod (A, DNS only), puis enchaîner sans attendre : déclarer `https://` pour cet hôte seulement (`app.…/api`, servi par le backend, reste en `http://` jusqu'à la bascule de l'app), appliquer, redéployer, et contrôler avec `curl -sI https://<domaine>/`. Redéployer aussi Alloy pour la sonde HTTPS. Le certificat Let's Encrypt ne peut être émis qu'une fois le DNS basculé : un client qui résout déjà la nouvelle adresse n'a pas de HTTPS valide pendant quelques minutes. Cette coupure est inévitable avec le challenge HTTP ; sa durée est mesurée lors de la répétition en preprod. Autre fenêtre, assumée : la redirection HTTP vers HTTPS se règle par application, pas par hôte. Tant que `app.…/api` est en `http://`, `http://api.…` répond en clair sans rediriger (Koyeb redirigeait) : un client de l'API publique configuré en `http://` envoie son jeton en clair jusqu'à l'étape 3. Enchaîner donc la bascule de l'app dans la même session, dès l'étape 2.7 validée.
   3. Laisser tourner le backend Koyeb le temps de l'ancien TTL : les clients au cache DNS périmé l'appellent encore. Pas de traitement en double : chaque couple backend + tools consomme sa propre file Redis, et le backend n'a ni tâche planifiée ni écoute `pg_notify`. Les seules tâches planifiées sont celles de tools, actives uniquement sur Koyeb à ce stade.
   4. Couper les tâches planifiées de tools Koyeb (retirer `ENABLE_CRON_JOBS`, redéployer), sinon elle remplit l'ancienne file chaque minute. Attendre que l'ancien Redis soit vide (aucun job en attente, différé ou en cours, toutes files confondues), puis mettre en pause les services backend et tools Koyeb. Un job resté dans cette file ne serait jamais traité par Coolify.
   5. Recontrôler l'ancien Redis après la pause : une requête tardive a pu ajouter un job entre le contrôle et la pause. S'il n'est pas vide, relancer backend et tools Koyeb le temps de le vider (le DNS ne pointe plus vers eux, aucun nouveau job n'arrive), puis les remettre en pause. Mettre le backend en pause seul avant le contrôle ne suffirait pas : ses jobs à lui (archives de preuves, scan de fichiers…) sont traités par ses propres workers, pas par tools. Le backend Koyeb en pause, activer `RUN_MIGRATIONS=true` sur le backend Coolify (manifeste), après avoir vérifié que le pooler transmet `lock_timeout` : `PGOPTIONS='-c lock_timeout=5s' psql "$SUPABASE_DATABASE_URL" -c 'show lock_timeout'` doit afficher `5s`, sinon l'entrypoint refuse de migrer.
   6. Définir `ENABLE_CRON_JOBS=true` sur tools Coolify et redéployer. Les tâches planifiées ne tournent jamais sur les deux hébergements à la fois ; le trou de quelques minutes est rattrapé par le passage suivant de chaque tâche.
   7. Vérifier : login, upload et téléchargement d'une preuve, export d'un indicateur, Mon Compte ADEME, envoi d'un email, logs et métriques dans Cockpit.
3. **App**, puis **site** (le site lit les stats via le backend) : même séquence DNS, en passant `app.…/api` du backend en `https://` dans le même apply que l'app et en redéployant les deux ; mise en pause du service Koyeb correspondant une fois l'ancien TTL écoulé. Les trois applications basculées, `cd-prod` se lance désormais avec `publish-release` coché (passer son défaut à `true` dans le workflow).
4. **J+1 à J+7** : surveillance (latence, erreurs Sentry, files). Les services Koyeb restent en pause, prêts à repartir. **Limite du rollback** : `RUN_MIGRATIONS=true` est actif depuis l'étape 2.5, et l'ADR 0025 ne garantit que la compatibilité N-1. Le backend Koyeb en pause reste un rollback sûr tant que son commit est le prédécesseur direct de celui que Coolify sert **et** qu'aucune promotion plus récente n'a lancé de migration. Une promotion échouée suffit à perdre cette garantie : Sqitch applique les changes un par un, et ceux déjà passés restent en base alors que Coolify sert toujours l'ancien commit. Compter toutes les releases, pas seulement celles avec migration : une release sans migration peut cesser d'utiliser une colonne que la suivante supprime. Au-delà, vérifier explicitement que le commit Koyeb fonctionne sur le schéma actuel ; sinon, le rollback Koyeb est considéré comme perdu.
5. **Après validation** : suppression des services Koyeb app, backend et site, tools, et des workflows `cd-app`, `cd-backend`, `cd-site` et `cd-tools`.

**Rollback** (sûr tant que le commit Koyeb est le prédécesseur direct de celui servi par Coolify, ou que sa compatibilité avec le schéma actuel est vérifiée, cf. étape 4) : relancer les services Koyeb (tools sans tâches planifiées), repointer le DNS vers Koyeb, couper les tâches planifiées de tools Coolify, puis, une fois le TTL écoulé et la file du Redis Scaleway vide, mettre en pause les applications Coolify et réactiver les tâches planifiées de tools Koyeb. Même raison que pour l'aller : Koyeb ne lit pas cette file. Recontrôler ensuite la file du Redis Scaleway : si une requête tardive y a ajouté un job entre le contrôle et la pause, relancer les applications Coolify le temps de la vider, puis les remettre en pause. Pas de donnée à reprendre : la base n'a pas bougé.

### Phase 2 : données vers Scaleway (fenêtre de maintenance)

Procédure détaillée : `infra/RUNBOOKS.md`, « Bascule de production ».

**Prérequis**

- Phase 1 terminée et stable.
- **GoTrue** : version de l'image figée d'après `auth.schema_migrations` de la prod Supabase.
- **supabase-api prod** (GoTrue + Storage API) déployé sur le serveur prod, pointé sur la RDB, non utilisé par les applications.
- **Répétition** de `restore-prod-db` sur la RDB prod, durée notée (RTO réel).
- Valeurs de phase 2 préparées dans le manifeste, sans être poussées : `SUPABASE_URL` vers `supabase-api.territoiresentransitions.fr`, `SUPABASE_DATABASE_URL` du backend et de tools rebranchée sur le secret dérivé `supabase-database-url`, même `SUPABASE_JWT_SECRET`, même `SUPABASE_AUTH_COOKIE_NAME`.

**Séquence**

1. **J-7** : annonce de la maintenance aux collectivités, bannière in-app.
2. **J-3 à J-1** : passe 1 des fichiers Supabase Storage → Object Storage (environ 3 h), application en ligne. Noter l'instant `T` au moment du `select` qui liste les objets, **avant** la copie : un fichier modifié pendant la passe 1 sera ainsi repris par la passe 2. La passe 2 part de `T` moins une heure : `updated_at` vaut `now()`, soit le début de la transaction, et un objet dont la transaction a commencé avant `T` mais a été validée après le `select` échapperait sinon aux deux passes. Les objets déjà copiés sont sautés par `copyto`, la marge ne coûte presque rien.
3. **J-0 H+0** : début de maintenance, dans cet ordre :
   1. Page de maintenance sur l'app.
   2. Retirer `ENABLE_CRON_JOBS` de tools et la redéployer : ses tâches planifiées appellent le backend chaque minute et écriraient dans la base.
   3. Attendre qu'aucun job ne soit en cours dans le Redis Scaleway (toutes files), puis arrêter les applications backend et tools dans Coolify. Leurs workers ne prennent ainsi plus aucun job. Les jobs en attente ou différés restent dans ce Redis, qui ne change pas en phase 2, et sont traités au redémarrage, sur la nouvelle base, qui contient tout ce qu'ils référencent puisque le dump est pris après l'arrêt.
   4. Arrêt des écritures restantes sur Supabase Cloud (client Supabase de l'app, Storage API) : `alter database postgres set default_transaction_read_only = on`, puis fin des sessions ouvertes (`pg_terminate_backend`).
4. **H+0:15** : contrôle de l'arrêt, puis dump frais de Supabase Cloud (`data_layer/backup/backup.sh`). Contrôle : backend et tools arrêtés dans Coolify, une écriture de test est refusée et `pg_stat_activity` ne montre plus de session applicative. Sinon, pas de dump.
5. **H+0:45** : `restore-prod-db`, puis passe 2 des fichiers (objets modifiés depuis `T`) et contrôle des comptages. Les suppressions faites après la passe 1 ne sont pas répercutées : les objets restent orphelins dans le bucket, sans conséquence, et le contrôle accepte donc **au moins** autant d'objets dans la cible que dans la source (cf. `infra/RUNBOOKS.md`).
6. **H+1:15** : poussée des variables de phase 2 dans Coolify, redéploiement de backend, app, site et tools (`ENABLE_CRON_JOBS` toujours absente). Les jobs restés en attente dans le Redis Scaleway reprennent à ce moment. Aucun changement DNS applicatif.
7. **H+1:30** : tests de bout en bout : login OTP, login mot de passe, inscription, réinitialisation, magic link, refresh token et session existante conservée, upload de preuve, export d'indicateur.
8. **H+2:30** : réouverture, puis `ENABLE_CRON_JOBS=true` sur tools et redéploiement.
9. **J+1 à J+14** : surveillance renforcée. Supabase Cloud reste actif en lecture seule pour un retour arrière d'urgence.
10. **J+14** : décommissionnement de Supabase Cloud et de la base de stats Koyeb (après autorisation de `prod` dans `pg_public_reader_tiers`, si les calculs du data analyst ont migré).

**Rollback** : rétablir les écritures sur Supabase Cloud (`alter database postgres reset default_transaction_read_only`, puis `pg_terminate_backend` des sessions ouvertes : le réglage ne s'applique qu'aux nouvelles sessions, et celles des services Supabase restent sinon en lecture seule). Remettre ensuite les variables de phase 1 (Supabase Cloud) dans Coolify et redéployer, ce qui renouvelle aussi les connexions des applications. Contrôler qu'une écriture de test passe avant la réouverture. Pas de DNS à toucher. Possible tant que Supabase Cloud n'est pas décommissionné. Les jobs restés en file reprennent dès le redéploiement de H+1:15 et peuvent écrire sur la RDB avant les tests : en cas de retour arrière, ces écritures sont perdues et les jobs ne sont pas rejoués (ils ont quitté la file). Les workers tournent dans le process du backend, qu'il faut démarrer pour les tests : on accepte cette perte, limitée aux quelques jobs en file à H+0. Les relever avant l'arrêt de H+0 (nom et données dans le Redis Scaleway) permet de les relancer à la main si le retour arrière a lieu. De même, les écritures faites sur la RDB après la réouverture sont perdues au retour arrière : au-delà de quelques heures, préférer corriger en avant.

### Test exhaustif en preprod

L'intégralité de la séquence est exécutée d'abord en preprod, avec :
- Tests e2e Playwright complets contre la nouvelle infra
- Validation que les sessions et refresh tokens existants restent valides
- Mesure du RTO réel
- Test du rollback de bout en bout

Aucun apply en production sans une exécution preprod réussie et reproductible.

---

## Scope Boundaries

### Inclus dans cette migration

- Bascule du data layer (DB, auth, storage, redis) de Supabase Cloud / hébergeurs actuels vers Scaleway
- Bascule de la couche applicative de Koyeb vers Coolify sur Scaleway
- Infrastructure as Code Terraform pour l'ensemble des ressources Scaleway et le bootstrap Coolify
- Adaptation des workflows CD existants pour cibler Coolify
- Procédure de restauration complète testée et documentée

### Non inclus

- **Refonte de la stack applicative** : aucun changement de code applicatif autre que les valeurs d'env vars (`SUPABASE_URL`, `SUPABASE_DATABASE_URL`, etc.)
- **Migration des données Strapi** (CMS du site public) : le périmètre actuel de Strapi est hors scope, à traiter séparément si applicable
- **Migration de tooling** Cypress/Playwright/Bryntum : aucun changement, ces outils continuent d'utiliser leurs services tiers actuels
- **Refonte de la RLS** : la RLS reste en place dans le schéma DB, mais sa fonctionnalité via `auth.uid()` ne sera plus exploitée applicativement (P1 acquis)
- **Certification HDS ou SecNumCloud** : Scaleway est qualifié HDS sur certaines briques, SecNumCloud en cours ; aucune démarche de certification n'est entreprise dans cette migration. À traiter séparément si un financeur l'exige.
- **Migration des Edge Functions Deno** : traitée par P2 en pré-requis, hors scope de la migration infra elle-même
- **Migration de PostgREST** : traitée par P1 en pré-requis, hors scope

### Reporté à une itération ultérieure

- **HA Coolify multi-nœuds (Swarm mode)** : si le SLA cible évolue au-delà de 99.95%, on passera à une topologie Swarm ou Kapsule à ce moment-là. Pas avant.
- **Provider Terraform Coolify** : le bootstrap de la config interne de Coolify (services, env vars) reste manuel ou via webhook au démarrage. La gestion en Terraform via un provider Coolify communautaire est différée jusqu'à maturité du provider.
- **WAF/rate-limiting avancé sur les endpoints auth** : Traefik fournit du basique ; une politique fine (rate-limit par IP, fail2ban, etc.) est différée à un second temps si nécessaire.

---

## Architecture cible (vue d'ensemble)

```
                        Internet
                            │
                ┌───────────┼───────────────────────────┐
                │           │                           │
       DNS Scaleway (Terraform)                  Scaleway Object Storage
       │ app.tet.fr                              (S3 backend pour Storage API)
       │ auth.tet.fr           (Frontend UI)
       │ supabase-api.tet.fr   (GoTrue & Storage API)
       │ backend.tet.fr        (NestJS tRPC)
       │ panier.tet.fr
       │ site.tet.fr
                            │
                    ┌───────┴────────┐
                    │  VM Scaleway   │
                    │   + Coolify    │
                    │   + Traefik    │
                    └───────┬────────┘
                            │
              Docker containers gérés par Coolify :
              ├── apps/app        (Next.js)
              ├── apps/auth       (Next.js, UI login)
              ├── apps/backend    (NestJS tRPC)
              ├── apps/site       (Next.js)
              ├── apps/panier     (Next.js)
              ├── gotrue          (supabase/auth)
              └── storage-api     (supabase/storage-api)
                            │
              ┌─────────────┼─────────────┐
              │             │             │
        Scaleway       Scaleway       Scaleway
        Managed PG     Managed        Object
        (PG 15)        Redis          Storage
```

---

## Risques et points d'attention

### Risques techniques

- **Extensions Postgres Supabase-spécifiques** : audit réalisé (cf. P3). Extensions utilisées par TET et leur disponibilité Scaleway PG 15 : `pg_net` ❌ (à supprimer via P3), `pg_jsonschema` ❌ (créée mais non utilisée → drop), `http` ❌ (créée mais non utilisée → drop), `pg_cron` ✅ supporté, `btree_gin`/`btree_gist`/`pg_trgm`/`unaccent`/`moddatetime` ✅ contrib standard. À reconfirmer sur la version exacte de Scaleway PG 15 au moment du provisioning.
- **Version GoTrue compatible** : la version self-hostée doit accepter le schéma `auth.*` produit par Supabase Cloud. Lire `auth.schema_migrations` avant la migration et figer la version Docker en conséquence. Tester en preprod la lecture des tables existantes par GoTrue self-hosté.
- **Délai de propagation DNS** : prévoir un abaissement de TTL 24-48h avant la bascule pour limiter le délai effectif de switch utilisateur.
- **Perte du dashboard Coolify** : si la VM Coolify devient inaccessible (mauvais déploiement, corruption), il faut pouvoir reconstruire rapidement. Procédure documentée et testée : `terraform apply` + bootstrap + restore Coolify config depuis backup.

### Risques opérationnels

- **Transfert de responsabilité ops** : patching OS, supervision, gestion des certificats, sauvegardes Coolify, sauvegardes data devient l'affaire de l'équipe. Documentation runbook obligatoire avant la bascule prod.
- **Backup de la config Coolify** : la base interne de Coolify contient la définition de tous les services, env vars, secrets. Doit être backupée séparément des données applicatives. Restauration testée.
- **Dépendance à Brevo pour SMTP** : déjà le cas aujourd'hui, mais devient critique chemin pour les emails de magic link. Tester en preprod.
- **Blocage SMTP sortant par Scaleway** : Scaleway bloque par défaut les ports SMTP sortants (25, 465, 587) sur ses Instances pour lutter contre les abus de spam. Constaté en preprod : depuis la VM Coolify, `nc -vz smtp-relay.brevo.com 587` timeout, `nc -vz smtp-relay.brevo.com 2525` répond. Deux conséquences :
  - **Workaround immédiat** : configurer tous les clients SMTP (Coolify notifications, GoTrue `GOTRUE_SMTP_PORT`, et tout autre conteneur émetteur d'email) sur `smtp-relay.brevo.com:2525` en STARTTLS. Brevo expose le même relais sur ce port non bloqué.
  - **Fix propre** : ouvrir un ticket support Scaleway pour débloquer le SMTP sortant (cas d'usage : envoi transactionnel via Brevo, domaine vérifié SPF/DKIM). Délai typique 24-72h. À faire en amont de la mise en place de l'auth en preprod pour éviter de retomber sur le sujet en prod.

### Risques de timing

- **Coordination avec les pré-requis P1 et P2** : la migration infra ne peut pas démarrer tant que ces chantiers ne sont pas finis. Définir des jalons clairs et une date de "go/no-go" infra.

---

## Open Questions (à résoudre avant le plan d'implémentation)

1. **Périmètre exact des Edge Functions à porter (P2)** : lister fonction par fonction, estimer effort, prioriser. Certaines peuvent-elles être supprimées au lieu d'être portées ?
2. **Audit des extensions Postgres** : ✅ Fait, intégré dans P3 et la section Risques.
3. **Dimensionnement de la VM Coolify** : tester en preprod différentes tailles (DEV3-L, PRO2-S, PRO2-M) pour identifier le sweet spot CPU/RAM pour 9 conteneurs + Traefik.
4. **Choix du registrar DNS** : conserver le registrar actuel et déléguer les sous-domaines à Scaleway DNS, ou tout migrer vers Scaleway ?
5. **VPN/Bastion pour accès Coolify** : Tailscale (SaaS US, attention à la cohérence du narratif souveraineté), bastion SSH self-hosté, ou Scaleway VPC + IAM ?
6. **Backups Coolify** : où sont-ils stockés ? Object Storage Scaleway avec versioning, ou bucket externe pour résilience ?
7. **Décision sur le décommissionnement Supabase Cloud** : J+14 ou plus long ? Coût du double-run pendant la période de garde.
8. **Communication ADEME/beta.gouv** : faut-il pré-notifier les financeurs de la migration ? Y a-t-il une attente d'attestation de souveraineté à produire après bascule ?

---

## Next Steps

1. **Lever les 8 open questions** ci-dessus, en particulier le périmètre P2 et l'audit des extensions Postgres
2. **Avancer les pré-requis P1 et P2** en parallèle, indépendamment de cette migration
3. Une fois P1 et P2 quasi-finalisés, **rédiger un plan d'implémentation détaillé** dérivé de ce document de brainstorm, avec :
   - Découpage en unités d'implémentation (`U1`, `U2`, …)
   - Modules Terraform spécifiques
   - Scripts de bascule (`migrate-auth.sh`, `migrate-storage.sh`, etc.)
   - Plan de test preprod détaillé
   - Runbook de bascule prod minute par minute
   - Runbook de rollback
4. **Exécution preprod** avant tout démarrage prod, avec un dry-run complet de la séquence de bascule
