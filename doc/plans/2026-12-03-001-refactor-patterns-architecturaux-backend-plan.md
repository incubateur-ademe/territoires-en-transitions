---
title: "refactor: Améliorations de patterns architecturaux du backend"
type: refactor
status: brainstorm
date: 2026-12-03
branch: docs/plan-patterns-architecturaux-backend
---

# refactor: Améliorations de patterns architecturaux du backend

## Contexte

Quels patterns amélioreraient `apps/backend` en maintenance, performance, sécurité et typage ? Ce document liste les chantiers retenus après un audit en lecture seule du code, classés par rapport gain/coût.

Constat d'ensemble : rien d'exploitable n'a été confirmé, et les conventions sont bien suivies. Mais presque toute la sûreté repose sur des règles « à se rappeler » (autorisation, filtre IDOR, contrat de sortie, frontières de domaines). Le fil conducteur est de remplacer ces règles par des garanties mécaniques (compilateur, lint, middleware, test), en commençant par ce qui coûte le moins.

L'adoption éventuelle de la librairie Effect est un sujet séparé, hors de ce document.

Les chemins sont relatifs à `apps/backend/src` sauf mention contraire. Les mesures datent du 3 décembre 2026.

## Constats chiffrés

| Constat | Mesure |
|---|---|
| Requêtes SQL par appel `isAllowed`, sans mémoïsation | 3 |
| Procédures tRPC avec `.output()` | 43 sur 348 |
| Schémas `*.output.ts` écrits mais jamais branchés sur `.output()` | 17 |
| Routers avec mutation dont le contrôle d'accès vit ailleurs que dans le router | 91 sur 98 |
| Procédures tRPC protégées par un rate limit | 6 (le `ThrottlerGuard` global ne couvre que REST) |
| `forwardRef(` entre modules | 13 |
| Services > 300 lignes (seuil de notre propre convention) | 72, dont 11 > 600 |

Vérifié en lisant le code :

- `main.ts` : pas de `enableShutdownHooks()`. Au redéploiement, ni `pool.end()` ni la fermeture des workers BullMQ ne s'exécutent.
- `referentiels/compute-score/scores.controller.ts` : endpoint anonyme `GET referentiels/:id/scores` qui calcule les scores pour une liste `collectiviteIds` sans borne ni validation d'entier.
- `utils/database/database.service.ts:43-48` : l'URL de base, mot de passe inclus, est loggée hors production.
- File BullMQ `reports` (`plans/reports/reports.module.ts`) : aucun `attempts`, jobs jamais supprimés de Redis.
- `main.ts:63` : CORS `origin: true` avec `credentials: true` : le backend reflète n'importe quelle origine et accepte les identifiants. Le cookie de session en `SameSite=Lax` (`packages/api/src/utils/supabase/cookie-options.ts`) ne protège que des requêtes inter-site. Une origine de même site, c'est-à-dire tout autre sous-domaine du domaine racine, envoie le cookie et lit les réponses authentifiées. Le préfixe `__Host-` n'y change rien : il restreint l'hôte qui reçoit le cookie, pas l'origine qui émet la requête.
- Aucun middleware, règle de lint ou test ne détecte une mutation livrée sans contrôle d'autorisation. Sur l'échantillon lu, tous les contrôles existent, dans le service ou le router.
- Le backend se connecte avec un rôle qui contourne la RLS Postgres : les contrôles applicatifs sont la seule barrière.

Non vérifié : le nombre de réplicas déployés par rapport au `max_connections` Postgres, l'exécution inline des exports XLSX, l'autorisation par collectivité sur l'endpoint anonyme des scores.

## Lot 1 — corrections ponctuelles

Chaque point est une PR indépendante, petite et réversible.

1. **Arrêt propre.** Ajouter `app.enableShutdownHooks()` dans `main.ts`. Vérifier l'ordre avec le handler SIGTERM de `utils/telemetry-init.ts`, qui vide OTel puis re-tue le processus : il doit passer après la fermeture Nest.
2. **Borner l'endpoint anonyme des scores.** Dans `get-referentiel-multiple-scores.request.ts`, valider des entiers positifs et ajouter un `.max()`. La borne dépend de l'usage réel du « bac à sable du référentiel TE ».
3. **Ne plus logger l'URL de base.** Masquer le mot de passe dans `database.service.ts`.
4. **File `reports`.** Ajouter `removeOnComplete`, `removeOnFail` et `attempts`, alignés sur la file `preuves-archive`. Ajouter `removeOnFail` à la file `webhook`.
5. **Durée par procédure tRPC.** Un middleware dans `utils/trpc/trpc.service.ts` qui logge les procédures lentes (seuil 1 s) avec leur chemin. Le contexte (`collectiviteId`, `userId`) est déjà attaché aux logs. Ce point sert à décider du lot 3 sur des mesures : aujourd'hui les traces OTel sont échantillonnées à 10 % et il n'y a ni log de requête lente ni histogramme.

## Lot 2 — garde-fous mécaniques

6. **Mémoïser les permissions par requête.** `GetUserRolesAndPermissionsService` relit 3 tables à chaque `isAllowed`, appelé par fiche dans plusieurs boucles. Mémoïser par `userId` dans le contexte AsyncLocalStorage existant (`utils/context/context.service.ts`). Ne pas utiliser le cache quand un `tx` est passé, pour ne pas lire des rôles périmés dans une transaction qui les modifie. C'est le gain de performance le plus large pour le moins de code.
7. **Contrats de sortie tRPC, par cliquet.** Sans `.output()`, le client reçoit ce que renvoie le service, souvent une ligne Drizzle brute (108 `.select()` sans liste de colonnes). Brancher d'abord les 17 schémas existants. Puis un test qui parcourt les procédures de l'`appRouter` et échoue si une procédure sans `.output()` n'est pas dans une liste de référence figée, qui ne peut que diminuer.
8. **Rate limit tRPC par défaut.** Appliquer `trpc.rateLimit` par défaut à `publicProcedure` et `anonProcedure` (13 procédures publiques, dont `invitations.getEmail` sans limite). Dériver la clé IP du proxy de confiance plutôt que du `x-forwarded-for` brut, qu'un client peut forger.
9. **Frontières entre domaines.** La règle `@nx/enforce-module-boundaries` de `apps/backend/eslint.config.mjs` autorise tout (`sourceTag: '*'`). `eslint-plugin-import` est déjà installé : ajouter `import/no-restricted-paths` en `warn`, puis casser le cycle principal (Collectivites → `analysis.module.ts` → Fiches) en sortant `analysis` du module collectivités.
10. **Options du compilateur.** Activer `noFallthroughCasesInSwitch`, `noImplicitOverride` et `noImplicitReturns` dans `tsconfig.base.json` (commentées depuis l'échafaudage initial, sans raison documentée). Pour `noUncheckedIndexedAccess`, compter d'abord les erreurs avant de décider. Passer `no-explicit-any` de `warn` à `error` avec les 91 cas existants en exception.
11. **CORS par liste d'origines.** Remplacer `origin: true` par une liste explicite lue via `ConfigurationService`, en gardant `credentials: true`. Pas une priorité basse : `SameSite=Lax` ne couvre pas les sous-domaines du domaine racine. Le correctif est aussi petit qu'un point du lot 1 et peut partir dès que la liste d'origines est arrêtée.

## Lot 3 — performance, sur mesures

À lancer une fois le point 5 en production depuis une à deux semaines.

12. **N+1 de `list-plans`.** `plans/plans/list-plans/list-plans.service.ts` fait environ 9 requêtes par plan. `listFichesBelongingToPlans` accepte déjà un tableau de `planIds`.
13. **N+1 de `get-plan-references`.** `plans/plans/get-plan-references/get-plan-references.service.ts` vérifie la lecture fiche par fiche. Charger les permissions une fois et appliquer le `hasPermission` pur de `@tet/domain/users`.
14. **Recalcul de score inline.** Chaque changement de statut recalcule score et snapshot dans la requête (`referentiels/update-action-statut/update-action-statut.service.ts`). Ne rien changer sans mesure : le front attend probablement le score à jour dans la réponse.
15. **Cache des définitions de référentiel.** `getReferentielTree` est relu à chaque calcul de score. Cache mémoire invalidé à l'import du référentiel, si la mesure le justifie.

## Écartés volontairement

- **Jeton d'autorisation obligatoire pour toute écriture** (généraliser `FicheCreateAuthorization`). C'est la vraie réponse structurelle aux sujets autorisation et IDOR, mais elle touche toutes les signatures de repository. À réserver au nouveau code, pas de migration.
- **Ids typés par marque (`collectiviteId`, `ficheId`).** Le changement se propage au front via `packages/domain`. Préférer des paramètres objets pour les fonctions à deux ids ou plus, comme `canLinkFicheToCollectivite(ficheId, collectiviteId, …)` qui compile avec les arguments inversés.
- **Convertir les 45 services qui `throw` vers `Result`.** À faire au fil des modifications, pas en chantier.
- **RLS Postgres.** Y revenir serait une refonte.
- **Validation Zod des ~19 colonnes `jsonb` non typées.** Au cas par cas quand on touche la colonne.

## Vérification

- Lot 1 : `nx test backend '<spec touchée>'` pour chaque point. Pour l'arrêt propre, démarrer le backend en local, envoyer SIGTERM et vérifier dans les logs la fermeture du pool et des workers.
- Point 2 : ajouter un cas e2e qui envoie une liste trop longue et attend un 400.
- Points 6, 12 et 13 : compter les requêtes SQL avant et après sur un cas e2e existant, via le logger Drizzle activé le temps du test.
- Aucun test ne doit atteindre un vrai fournisseur LLM.

## Décisions attendues

- Borne de `collectiviteIds` pour le point 2.
- Liste des origines légitimes pour le point 11, déploiements de prévisualisation compris.
- Seuil d'erreurs acceptable pour activer `noUncheckedIndexedAccess` (point 10).
