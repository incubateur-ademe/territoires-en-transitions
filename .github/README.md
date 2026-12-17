## GitHub workflows et actions

Le dossier `.github` contient les workflows de CI, de déploiement et de maintenance.

Nous utilisons les [workflows réutilisables](https://docs.github.com/en/actions/concepts/workflows-and-actions/reusable-workflows#about-reusable-workflows) et les [actions personnalisées](https://docs.github.com/en/actions/concepts/workflows-and-actions/custom-actions) afin de modulariser les différents workflows et de minimiser la duplication de code.

Ces workflows peuvent aussi être utilisés en local par le biais de [`act`](https://nektosact.com/) pour faciliter leur élaboration et initialiser les environnements de développememt.

La variable d'environnement `ACT` est ajoutée automatiquement ce qui permet de distinguer dans les workflows les exécutions locales de celles en CI.

Par exemple les images docker construites par les actions ne sont pas tirées ou poussées vers le registre de containers lorsque les workflows associés sont utilisés avec `act`.

### Organisation de la CI

| Workflow                                                          | Rôle                                                                                     |
| ----------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| [main-ci.yml](./workflows/main-ci.yml)                            | Point d'entrée pour les pushes sur `main` et les lancements manuels.                     |
| [pull-request-ci.yml](./workflows/pull-request-ci.yml)            | Point d'entrée pour les PR hors brouillon.                                               |
| [\_ci.yml](./workflows/_ci.yml)                                   | Calcul des scopes et orchestration des validations.                                      |
| [\_ci-validate.yml](./workflows/_ci-validate.yml)                 | Lint, build, typecheck et tests unitaires des projets affectés.                          |
| [\_ci-storybook.yml](./workflows/_ci-storybook.yml)               | Tests des Storybooks sélectionnés et publication UI sur Chromatic.                       |
| [\_ci-test-db.yml](./workflows/_ci-test-db.yml)                   | Tests des migrations, de la compatibilité des backups et des contraintes en base locale. |
| [\_ci-test-backend-api.yml](./workflows/_ci-test-backend-api.yml) | Tests d'intégration backend et API avec Supabase et Redis.                               |
| [\_ci-test-e2e.yml](./workflows/_ci-test-e2e.yml)                 | Shards Playwright et fusion des rapports E2E.                                            |
| [\_ci-infra.yml](./workflows/_ci-infra.yml)                       | Validations statiques de `infra/` : Terraform, scripts, règles d'alerte et config Alloy. |
| [\_prepare-test-db.yml](./workflows/_prepare-test-db.yml)         | Préparation de la base de test, partagée entre `_ci.yml` et `dev.yml`.                   |
| [preview-build.yml](./workflows/preview-build.yml)                | Images de la preview d'une PR labellisée, puis `preview-deploy.yml` la déploie.          |
| [preview-ronde.yml](./workflows/preview-ronde.yml)                | Preview d'une PR à la demande, lancée par Ronde pour une recette ou à la main.           |
| [\_preview-build.yml](./workflows/_preview-build.yml)             | Build des images de preview, partagé par les deux précédents.                            |

Les workflows internes portent le préfixe `_` et exposent seulement `workflow_call`. Les points d'entrée appellent `_ci.yml`, qui délègue chaque famille de validations à un sous-workflow `_ci-*.yml`. Ces sous-workflows séparent les responsabilités même lorsqu'ils n'ont qu'un seul appelant.

Chaque job publie son propre résultat dans les checks de la PR. Le retry automatique reste limité à une tentative pour les tests backend/API et les shards E2E, uniquement si tous les jobs en échec font partie de ces tests. Un échec de publication Storybook ou de fusion des rapports ne déclenche pas de retry automatique.

Les caches passent par les actions locales dédiées [à `node_modules`](./actions/cache/node-modules/action.yml) et [au build Next.js](./actions/cache/next-app-build/action.yml), qui utilisent `actions/cache`. Le login Docker passe par l'[action locale `docker/login`](./actions/docker/login/action.yml), qui utilise `docker/login-action`. `keep-alive-streamlit.yml` utilise une [action dédiée](./actions/providers/streamlit/keep-alive/action.yml) pour installer les dépendances et réveiller les applications Streamlit.

### Organisation des actions locales

Les actions sont classées par responsabilité sous `.github/actions/` :

| Dossier      | Responsabilité                                                                                  |
| ------------ | ----------------------------------------------------------------------------------------------- |
| `app/`       | Configuration, démarrage et métadonnées des applications.                                       |
| `cache/`     | Caches dédiés aux dépendances, builds et outils de test.                                        |
| `ci/`        | Calcul des projets affectés et sélection des validations.                                       |
| `database/`  | Commandes PostgreSQL, seed et migrations Sqitch ; services locaux dans `supabase/` et `redis/`. |
| `docker/`    | Login au registre, chemins, disponibilité, pull et build/push des images.                       |
| `node/`      | Préparation de pnpm et des dépendances natives Node.js.                                         |
| `preview/`   | Déploiement de la preview d'une PR sur Coolify.                                                 |
| `providers/` | Intégrations externes, séparées dans `aws/` et `streamlit/`.                                    |
| `runner/`    | Configuration du système du runner.                                                             |
| `utils/`     | Helpers partagés de troncature et d'attente HTTP.                                               |

Les workflows et actions composites utilisent un chemin depuis la racine du dépôt, par exemple `uses: ./.github/actions/docker/login`. Les scripts et Dockerfiles propres à une action restent dans son dossier.

### Cache des images de déploiement

L'action `docker-build-push` utilise un [cache BuildKit dans le registre](https://docs.docker.com/build/cache/backends/registry/), sous le tag `buildcache-<cache-scope>` du même package GHCR que l'image. Le cache est partagé entre les branches et les environnements et conserve les couches intermédiaires (`mode=max`), avec compression zstd niveau 1. Il utilise la connexion fournie par `docker-login` ; un échec d'export du cache ne fait pas échouer le déploiement.

Avec `reuse-image`, l'action réutilise l'image d'un commit déjà publié au lieu de la reconstruire (cf. `cd-preprod.yml`) ; elle est désactivée par défaut.

Les caches de travail Next.js et Nx de l'app restent dans des mounts locaux au builder et ne sont pas exportés dans les couches Docker. Sur un runner éphémère, le build Next.js reste donc un build à froid lorsque le commit change. Le premier build après ce changement de backend de cache doit également alimenter le cache GHCR.

### Structure des dossiers

- **`.actrc`** : configuration de `act`
- **`.github/config/`** : configuration de l'environnement pour l'exécution en local des workflows
  - **`.act.vars(.default)`** : variables (équivalent du contexte `vars` GitHub)
  - **`.act.secrets(.default)`** : secrets (équivalent du contexte `secrets` GitHub)
- **`.github/actions/`** : actions locales réutilisées dans les workflows
- **`.github/workflows/`** : workflows

### Prérequis

- Docker démarré
- `act` installé : `brew install act` (macOS)

### Mise en place (une fois)

```sh
cp .github/config/.act.vars.default .github/config/.act.vars
cp .github/config/.act.secrets.default .github/config/.act.secrets
# Éditez et complétez les valeurs nécessaires (IDs de spreadsheets, clés API…)
```

### Exécuter un workflow avec Act

Les exemples donnés ici utilise le workflow `dev` ([`.github/workflows/dev.yml`](./workflows/dev.yml)).

Ce workflow fourni des jobs utiles en développement. Voir les commentaires dans le fichier lui-même pour plus d'information.

Cependant n'importe quel autre workflow/job peut être lancé avec Act afin de tester et déboguer ce qui se passe en CI.

- Lister les jobs disponibles :

```sh
act -W .github/workflows/dev.yml -l
```

- Lancer un job :

```sh
act -W .github/workflows/dev.yml -j prepare-dev-db
```

Lorsque le nom du job est unique, il n'est pas nécessaire de spécifier le workflow.

```sh
act -j prepare-dev-db
```

- Voir un graphe d'un workflow :

```sh
act -W .github/workflows/main-ci.yml -g
```

## Troubleshooting

Lorsqu'une commande tel que `act -j db-save` résulte en un message d'erreur "docker daemon is not running" dans un job qui appelle la CLI de Docker, il est probable que le chemin de la socket par défaut de `act` ne soit pas la bonne.

Il est alors possible d'éditer son fichier `~/.actrc` pour le définir en dur :

```
--container-daemon-socket unix:///Users/yolododo/.docker/run/docker.sock
```
