# Cahiers de recette avec Ronde — plan

**But :** à la fin d'une fournée, le développeur écrit un cahier de recette dans sa pull request ; un testeur le déroule dans Ronde (`ronde.mingacommons.com`), sur une preview que Ronde lance lui-même pour la branche choisie.

**Principe :** Ronde ne déploie rien et ne détient aucun jeton Coolify. Il lance un workflow GitHub du dépôt, qui fait ce que fait aujourd'hui le label de preview, puis lit le statut de commit « Preview » que ce workflow pose déjà.

**Plan côté Ronde :** `docs/superpowers/plans/2026-12-16-ronde-cahiers-github.md` dans le dépôt de Ronde (adaptateur GitHub, cahiers, environnement par workflow).

## Décisions prises

- **Pas de label piloté par Ronde.** Le déclenchement passe par un workflow à lancement manuel (`workflow_dispatch`), avec la PR, le commit et la base en entrées.
- **Le jeton Coolify reste dans GitHub** (environnement `preview-scaleway`). Ronde pilotant Coolify directement a été écarté : un jeton Coolify vaut pour toute l'équipe, donc aussi pour la preprod et la prod.
- **Accès GitHub de Ronde par jeton personnel (PAT) ou GitHub App**, au choix. Le PAT évite de dépendre d'un admin de l'organisation `incubateur-ademe`.
- **Le chemin par label continue de marcher.** Les deux chemins partagent la même preview par PR et le même code de build et de déploiement.
- **Une preview exige une PR** : Coolify range les previews par numéro de PR. Une branche sans PR n'a pas de preview. Pour une fournée déjà fusionnée, la recette se fait sur la preprod.

## Ce que fait le label aujourd'hui

1. `preview-build.yml` construit `tet-{app,backend,site}:<sha>` sur GHCR, sans token de déploiement (il exécute le code de la PR).
2. `preview-deploy.yml`, depuis main, copie la base voulue sous `rg.fr-par.scw.cloud/tet-preview-db/db:<sha>`, appelle `infra/scripts/coolify-deploy.sh` (`PR_ID`, `COMMIT`, `RESET_PREVIEW`), puis pose le statut de commit `Preview` avec l'URL `https://<n°>-app.preview.territoiresentransitions.fr`.

Le nouveau workflow enchaîne ces deux temps pour une PR donnée en entrée.

## Lot 0 — décrire TeT pour Ronde (fait)

- [x] `recette/ronde.yaml` : les domaines `users`, `collectivites`, `referentiels`, `indicateurs`, `plans` et `demarches` avec leurs chemins, et six comptes du seed, sans mot de passe.
- [x] `recette/README.md` : comment recetter une fournée et écrire un cahier.
- Pas de `recette-sync.yml` : Ronde lit le dépôt lui-même par son accès GitHub.

## Lot 1 — le workflow de preview à lancement manuel (fait, à essayer une fois sur `main`)

- [x] `_preview-build.yml` (réutilisable) : build des trois images à un commit donné. Deux checkouts : les actions locales viennent de la ref du workflow, le commit à construire n'est que le contexte de build.
- [x] Action composite `preview/deploy` : base, déploiement Coolify, base retenue. Les statuts de commit restent dans les workflows.
- [x] `preview-build.yml` et `preview-deploy.yml` appellent ces deux briques, sans changement de comportement voulu pour les labels.
- [x] `preview-ronde.yml` (`workflow_dispatch`), entrées `pr`, `sha` (tête de la PR si vide), `db` (`seed` ou `prod-anon`) et `reset` (oui par défaut) :
  - `check` refuse un lancement hors de `main`, une PR fermée ou de fork, un commit étranger à la PR ; pose le statut `Preview` en cours ; saute le build si les images existent déjà. Un brouillon est accepté ;
  - `deploy` tourne dans l'environnement `preview-scaleway`, n'extrait que `main` et partage la concurrence `preview-deploy-<n°>` du chemin par label ;
  - `status` ferme toujours le statut, même après un build en échec ou une annulation.

**Vérification restante :** GitHub ne lance un `workflow_dispatch` que si le fichier est sur la branche par défaut. Après la fusion :

1. `gh workflow run preview-ronde.yml --ref main -f pr=<n°> -f db=seed` sur une PR sans label, attendre le statut `Preview` vert, ouvrir l'URL ;
2. poser un label de preview sur une autre PR et vérifier que le chemin habituel donne le même résultat.

## Lot 2 — déclarer l'environnement pour Ronde

- [x] `recette/environment.yaml` : le workflow à lancer, ses entrées, le statut attendu et les deux bases.
- [ ] Créer le jeton d'accès de Ronde au dépôt et l'enregistrer dans Ronde. Droits : lecture du contenu, des pull requests et des statuts de commit ; écriture sur Actions. Rien d'autre.
- [ ] Créer le produit « Territoires en Transitions » dans Ronde, choisir le fournisseur d'environnement « Workflow du dépôt », saisir les mots de passe des comptes de test.
- [ ] Jouer une ronde de bout en bout depuis un cahier.

## Lot 3 — premier cahier

- [ ] Ajouter `recette/notebooks/<fournée>.md` dans la PR d'une fournée réelle (modèle dans `recette/README.md`).
- [ ] Après le verdict, garder les scénarios utiles dans `recette/scenarios/<module>/` et retirer le cahier de la PR.

## Lot 4 — confort, optionnel

- [ ] « Se connecter en tant que » : route `GET /ronde/login-as` dans le backend, active seulement quand `ENV_NAME=preview`, signée par `RONDE_LOGIN_AS_SECRET` (variable « Preview Deployments » de Coolify). Sans elle, Ronde affiche les identifiants à copier.
- [ ] Envoi du rapport Playwright de la CI à `POST /ci/upload/:productId`.

## Points d'attention

- **Statut périmé :** le statut `Preview` est attaché à un SHA. Si la preview de ce SHA a déjà réussi, Ronde doit attendre un statut plus récent que son lancement, pas le premier succès venu. Traité côté Ronde.
- **Deux chemins, une preview :** un push sur une PR labellisée redéploie la preview pendant une ronde. Ronde fige le SHA de la ronde ; il n'empêche pas le redéploiement.
- **Copie anonymisée de la prod :** Ronde ne stocke que l'URL, mais les captures d'écran des constats partent sur son stockage. À valider avant d'ouvrir cette base aux rondes.
- **Jetons à portée fine :** l'organisation peut exiger une approbation. Repli : un jeton classique.
- **Suppression :** inchangée, à la fermeture de la PR, par le webhook de la GitHub App de Coolify.
