# 29. Signaler une authentification requise par tRPC

Date : 2026-12-23

## Statut

Accepté

## Contexte

Une page déjà ouverte peut perdre sa session entre deux appels. Sur une fiche,
la sauvegarde d'une note peut réussir puis la relecture échouer avec une 401.
L'utilisateur doit pouvoir se reconnecter sans confondre cet échec avec un refus
d'accès ou une erreur de l'application.

Le code interne `UNAUTHORIZED` des services qui suivent l'[ADR 0012](0012-pattern-result.md)
est normalement traduit en `FORBIDDEN` (403) par le [mapping commun](../../apps/backend/src/utils/trpc/common-errors.ts).
Certaines procédures renvoient néanmoins `UNAUTHORIZED` (401) à un utilisateur
connecté, par exemple pour un [dépôt sur un audit clos](../../apps/backend/src/referentiels/labellisations/add-audit-document/add-audit-document.errors.ts).
Se reconnecter ne rouvrira pas l'audit.

## Décision

Les [middlewares tRPC](../../apps/backend/src/utils/trpc/trpc.service.ts)
`authedProcedure` et `authedOrServiceRoleProcedure` signalent une session
absente ou non reconnue avec les deux valeurs suivantes dans l'erreur tRPC.

| Champ           | Valeur                    |
| --------------- | ------------------------- |
| `data.code`     | `UNAUTHORIZED`            |
| `data.errorKey` | `AUTHENTICATION_REQUIRED` |

La clé est réservée à ces contrôles, avant l'accès à la ressource. Un appel
réservé au rôle de service, un rôle incompatible et un refus métier ne la
produisent pas. Une nouvelle règle de permission renvoie `FORBIDDEN` quand
l'utilisateur connecté n'a pas le droit demandé.

La clé est fixe. Elle ne précise ni l'état du compte, ni le motif du rejet du
jeton, ni l'existence de la ressource. Elle ne prouve pas que la session a
expiré. Le backend reste responsable de tous les contrôles d'accès.

L'application vérifie les deux champs pour proposer une reconnexion depuis
les requêtes et mutations TanStack Query. Un écran qui traite déjà cette
situation garde la main. Un appel en arrière-plan ne doit ni interrompre une
saisie, ni déconnecter l'utilisateur, ni rejouer une écriture. L'utilisateur
choisit de se reconnecter. La destination de retour reste un chemin interne
validé, avec ses paramètres et son ancre.

## Options écartées

- Traiter toutes les 401 de la même façon proposerait une reconnexion pour
  certains refus métier. Reconnaître le texte de l'erreur lierait le client
  à une formulation susceptible de changer.
- Requalifier immédiatement toutes les 401 existantes changerait le contrat
  des clients actuels. La migration de ces réponses peut se faire séparément.

## Conséquences

Les codes HTTP, codes tRPC et messages existants sont conservés. Un ancien
client ignore la clé. Avec un ancien backend, le nouveau client conserve les
traitements locaux et ne déclenche pas la reconnexion globale.

Les tests HTTP vérifient la réponse sérialisée. Un appel direct avec
`createCaller` ne passe pas par le formatage de l'erreur envoyé au navigateur.

## Références

- [Codes d'erreur tRPC](https://trpc.io/docs/server/error-handling)
- [OWASP, messages d'erreur d'authentification](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html#authentication-responses)
