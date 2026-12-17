# Règles du WAF de Territoires en Transitions

Ce dossier décrit le WAF Caddy + Coraza de l'incubateur qui protège Territoires en Transitions : la préprod (`tet-preprod`) et la prod (`tet`). Coolify le construit à chaque merge sur `main` qui le touche, à partir de l'image `ghcr.io/incubateur-ademe/waf-base`, qui vérifie les règles avant de les servir. Il n'a aucune interaction avec le reste du dépôt, ni avec la CI ou la CD.

## Montage

```text
visiteur → DNS → répartiteur de l'incubateur → VM WAF → Traefik de la VM TeT → app
```

| Environnement | Hosts protégés | Origine appelée par le WAF |
| --- | --- | --- |
| préprod | `preprod.territoiresentransitions.fr`, `app.preprod.territoiresentransitions.fr` | `origine.preprod.territoiresentransitions.fr`, A vers `tet-nonprod-apps` |
| prod | `www.territoiresentransitions.fr`, `territoiresentransitions.fr`, `app.territoiresentransitions.fr`, `rencontres.territoiresentransitions.fr` | `origine.territoiresentransitions.fr`, A vers `tet-prod-apps` |

- Le WAF appelle le Traefik de la VM sous le nom `origine.*`, dont il vérifie le certificat, et lui transmet le `Host` du visiteur : Traefik route vers la bonne app comme aujourd'hui.
- Les enregistrements `origine.*` sont en DNS seul, sans proxy Cloudflare. Ils sont déclarés sur une app Coolify de chaque VM pour que Traefik émette leur certificat. Si une VM est recréée, sa nouvelle IP va dans `origine.*` comme dans les autres enregistrements de la VM.
- `api`, `tools`, `supabase-api`, `aldo` et `mailpit` restent servis en direct par les VM, hors du WAF.
- L'IP des VM est publique (`origine.*`, `api`…) et Traefik y sert tous les hosts : sans restriction, une requête envoyée à cette IP avec `Host: app.…` contourne le WAF. Après la bascule d'un host, limiter son routeur Traefik aux IP des VM WAF avec un middleware `ipallowlist`, sur l'IP source TCP et non sur `X-Forwarded-For` (exemple dans `infra/data/windmill/docker-compose.yml`). La restriction se pose par host : `app.…/api` y passe, `api.…` non, alors qu'ils sont servis par le même backend.
- Après la bascule, Traefik ne peut plus renouveler les certificats des hosts protégés, dont la validation arrive au WAF : c'est attendu, le WAF ne passe que par `origine.*`.

### IP du visiteur

Le WAF pose l'IP du visiteur dans `X-Forwarded-For`. Le Traefik de chaque VM TeT doit faire confiance aux VM WAF, sinon il remplace cet en-tête par l'IP du WAF, et GoTrue, le backend et les logs voient tous les visiteurs avec la même IP. Dans Coolify, Servers, `tet-prod-apps` puis `tet-nonprod-apps`, Proxy, ajouter à `command` puis redémarrer le proxy :

```yaml
- '--entrypoints.https.forwardedheaders.trustedips=78.232.54.148/32,212.47.241.130/32'
```

Comme les flags de métriques de `infra/README.md`, une mise à jour du proxy par Coolify peut le retirer : le revérifier ensuite.

## Fichiers

| Fichier | Rôle |
| --- | --- |
| `Dockerfile` | deux lignes identiques dans chaque dépôt, à ne pas modifier |
| `waf.yaml` | limites de débit par IP |
| `coraza/config.conf` | niveau de paranoïa, seuil de blocage, méthodes admises |
| `coraza/before.conf` | exclusions conditionnées par un chemin ou un en-tête |
| `coraza/after.conf` | exclusions de cibles, chargées après la CRS |
| `infra/scripts/waf-test.sh` | contrôle du WAF depuis un poste, hors de ce dossier (le WAF n'y admet que les fichiers ci-dessus) |

Les règles s'écrivent en SecLang, la syntaxe de la doc CRS sur les exclusions, limitée à des formes en liste blanche. Chaque instruction est précédée d'un commentaire qui en donne la raison. Les formes admises et leurs bornes sont dans `policy/formes.yaml` de `incubateur-ademe/waf-base`.

Toute modification de ce dossier passe par une PR relue par l'équipe `secops` (`.github/CODEOWNERS`).

## Règles et leur raison

Sans trafic réel, seules les règles que le code justifie sont posées. Les autres viendront des 403 relevés sur la préprod, avant la bascule de la prod.

| Règle | Où | Raison | Ce qui la justifie dans le code |
| --- | --- | --- | --- |
| paranoïa 1, seuil 5 | `config.conf`, 30001 | valeurs par défaut de la CRS, écrites pour être explicites | aucune |
| `text/plain` admis avec l'en-tête `Next-Action` | `before.conf`, 31001 | les Server Actions appelées en JavaScript envoient leurs arguments en `text/plain`, que la règle 920420 refuse. Sans elle, la connexion échoue | `deleteOldAuthCookie` (`apps/app`, page de connexion), `getData` (`apps/site`, liste des actus) |
| cookies PostHog (`ph_phc_*`) exclus de la CRS | `after.conf` | le cookie contient `$initial_person_info`, où 942290 voit l'opérateur MongoDB `$in` et bloque toute requête du visiteur | posé après consentement (`persistence: localStorage+cookie`), lu par PostHog seul |
| cookie de session Supabase exclu de la CRS | `after.conf` | jeton en base64 pris pour une attaque : 403 sur toutes les pages pour un utilisateur connecté (préprod, 17/12/2026) | `SUPABASE_AUTH_COOKIE_NAME` de préprod et de prod (`infra/coolify/env-manifest.tf`), ancien nom de prod migré par `proxy-client.ts` |
| cookies Axeptio (`axeptio_*`) exclus de la CRS | `after.conf` | JSON des choix de consentement pris pour une attaque : 403 sur toutes les pages (préprod, 17/12/2026) | bandeau de consentement (`Consent.tsx`), lu par le script Axeptio seul |
| 1000 requêtes par IP sur 10 s, chunks Next.js comptés à part | `waf.yaml` | rafales d'un chargement de page à froid, IP partagée d'une collectivité | — |

Méthodes : celles de la CRS (`GET`, `HEAD`, `POST`, `OPTIONS`). Le connecteur MCP, seule route en `DELETE`, est appelé sur `api.territoiresentransitions.fr`, hors du WAF.

## Points du socle qui touchent Territoires en Transitions

- **Corps de requête de plus de 12,5 Mio : 413.** L'import de plan par IA accepte jusqu'à 25 Mio (`POST /api/v1/collectivites/<id>/plans/import-ia`), et rencontres reçoit des fichiers (`/api/upload`, `/api/modules/*`). Un envoi plus gros demande une variable posée par `secops` (`UNINSPECTED_PATHS_TET`) : la demander avec la méthode, un chemin littéral (pas de `<id>`, 5 chemins au plus) et la taille maximale. Un chemin terminé par `/`, comme `/api/v1/collectivites/`, est un préfixe : le corps de toute requête de cette méthode sous ce chemin n'est plus inspecté, pas seulement celui de l'import.
- **Texte riche.** Les champs BlockNote de l'app (paragraphes, listes, couleurs, liens) et les éditeurs Quill de rencontres envoient du HTML. Un attribut `style`, une balise `<img>` ou un lien `javascript:` y déclenchent les règles XSS (941xxx). Les 403 relevés sur la préprod diront s'il faut une exclusion, limitée aux champs concernés.
- **JSON dans la query.** tRPC passe l'entrée de ses requêtes GET dans le paramètre `input`. Un texte libre (recherche, filtre) y est inspecté comme tout argument.
- Plus de 1000 arguments par source (query, formulaire, feuilles d'un JSON) : 400.
- Chemin qui contient un segment `.` ou `..`, en clair ou encodé : 403.
- Un host absent de l'inventaire de `waf-base` reçoit un 421. HSTS et `nosniff` sont posés quand l'app ne les pose pas.

## Ce que les développeurs doivent avoir en tête

- **Server Action de formulaire** (`useActionState`, `<form action={…}>`) : Next.js nomme des champs `1_$ACTION_…`, dont le `:` déclenche la règle 922130. Il faudra alors la règle 31002 du WAF de Nos Gestes Climat.
- **Types de contenu** : hors `application/x-www-form-urlencoded`, `multipart/form-data`, JSON, XML, et `text/plain` avec l'en-tête `Next-Action`, une requête avec corps prend un 403 (920420).
- **Méthodes** : `PUT`, `PATCH` ou `DELETE` vers un host protégé demanderaient `tx.allowed_methods` dans `config.conf`.
- **Paramètre qui porte une URL** (`redirect_to`, `next`…) : il peut déclencher les règles 931xxx et 934xxx. Le prévoir dans `before.conf`.
- **Nouveau domaine** servi par une VM : il passe par le WAF seulement s'il est ajouté à l'inventaire de `waf-base` (PR relue par `secops`) avant de faire pointer son DNS sur le répartiteur.

## Quand une requête est bloquée

1. Les 403 sont journalisés par le WAF en JSON, avec les règles et les variables en cause.
2. Écrire l'exclusion la plus étroite qui laisse passer la requête légitime, précédée de sa raison et de la date du constat : `before.conf` pour une condition de chemin ou d'en-tête, `after.conf` pour retirer une cible (cookie, argument) d'une règle.
3. Un 429 signale un dépassement de la limite par IP : ajuster `waf.yaml`, sous le plafond de l'inventaire.

## Tester

Contrôles par host : le WAF répond, la page d'accueil passe, une attaque XSS évidente est bloquée, un `X-Forwarded-For` forgé est ignoré (le WAF doit voir l'IP publique du poste), le cookie PostHog et une Server Action en `text/plain` passent.

```sh
# Après la bascule DNS
infra/scripts/waf-test.sh preprod
# Avant la bascule, par l'IP du répartiteur, sans vérifier le certificat que le WAF n'a pas encore
INSECURE=1 infra/scripts/waf-test.sh preprod 78.232.40.107
```

Le code de sortie est le nombre de contrôles en échec.

## Vérifier les règles en local

L'image de base étant privée, on la reconstruit depuis son dépôt public :

```sh
docker build -t waf-base:local https://github.com/incubateur-ademe/waf-base.git#main
docker build --build-arg WAF_BASE=waf-base:local waf/
```

Le second build lance `wafgen check` : formes admises, rendu de la configuration, `caddy validate` et une attaque de test qui doit être bloquée.
