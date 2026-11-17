# Nettoyage des arrondissements de Paris et Marseille

Procédure SQL manuelle pour [TET-6518](https://app.notion.com/p/2e76523d57d780d993bfe0921cd6da1b) :
centraliser l'usage dans les espaces Ville. Les fiches sont transférées à leur
Ville et le dossier PCAET importé dans Paris 4e est conservé dans Paris. Les autres
données des arrondissements sont archivées avant la suppression de leurs espaces.
Le script est absent du plan Sqitch, des seeds et des déploiements.

## Traitement

Les cibles sont les collectivités de type `commune` portant les codes `13201`
à `13216` (Marseille) et `75101` à `75120` (Paris). Leurs identifiants sont
résolus dans la base choisie. Un unique espace Ville de Marseille (`13055`)
et de Paris (`75056`) doit être présent.

| Données                                                                           | Traitement                                                                                                                                                                                                                        |
| --------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Fiches et sous-actions                                                            | Transfert à leur Ville avec leurs identifiants, contenu et parenté. Les liens au plan et aux tags du PCAET de Paris 4e sont conservés.                                                                                            |
| PCAET de Paris 4e                                                                 | Transfert du plan importé de Territoires & Climat, de ses axes, de sa démarche, de ses documents, annexes, tags et métadonnées de source. Les liens démarche-plan, pilotes et vulnérabilités sont conservés.                      |
| Valeurs `pcaet-collectivite` de Paris 4e                                          | Transfert à Paris avec résultats, objectifs, commentaires et source, sans agrégation ni écrasement des valeurs existantes.                                                                                                        |
| Autres valeurs d'indicateurs                                                      | Archivage intégral, notamment la population INSEE propre aux arrondissements.                                                                                                                                                     |
| Utilisateurs actifs sans droit Ville                                              | Création d'un seul droit `lecture` par utilisateur et Ville.                                                                                                                                                                      |
| Droits Ville existants                                                            | Inchangés. Un droit désactivé bloque le lot, sans réactivation automatique.                                                                                                                                                       |
| Droits d'arrondissement inactifs                                                  | Archivage sans création de droit Ville.                                                                                                                                                                                           |
| Audits, demandes, scores, membres, personnalisation, historiques et usages connus | Archivage puis retrait des tables actives.                                                                                                                                                                                        |
| Paniers et leurs actions/statuts                                                  | Archivage si l'arrondissement est propriétaire ou présélection d'un panier sans propriétaire. Un propriétaire hors périmètre bloque le lot.                                                                                       |
| `public.commune` et `migration.plan_action`                                       | Archivage des lignes des espaces retirés. Les tables géographiques `imports.*` restent intactes.                                                                                                                                  |
| Stockage                                                                          | Copie préalable des PDF du PCAET dans le bucket principal de Paris. Les originaux et leurs buckets sont conservés. Les liens des anciens espaces vers leurs buckets sont archivés puis retirés. Tout autre fichier bloque le lot. |

Le PCAET est identifié par le code de Paris 4e (`75104`), un unique plan racine
`reprise_tec` et une unique démarche `pcaet` liée à ce plan. Les valeurs transférées
doivent porter la source de cette démarche. Un dossier PCAET déjà présent dans
Paris, des valeurs PCAET de même indicateur/période ou des liens à des fiches hors
de Paris 4e bloquent le lot. Le script ne fusionne pas de dossiers ambigus.

Les comptes utilisateurs, Lyon et les données métier déjà présentes dans les
Villes restent conservés. Les contraintes et triggers restent actifs : ils
horodatent le transfert des axes et valeurs, et celui d'une annexe met à jour la
date et l'auteur de dernière modification de sa fiche. Les images initiales sont
archivées. Les annexes sont transférées après les fiches pour créer leur nouvel
historique directement dans la Ville. La liste exacte des tables, prédicats et
ordre de traitement se trouve dans
[les règles SQL](delete-arrondissements-paris-marseille.rules.sql).

Après déploiement du [correctif applicatif des espaces absents (PR #5881)](https://github.com/incubateur-ademe/territoires-en-transitions/pull/5881),
livré séparément du nettoyage SQL, les anciennes URL d'espaces supprimés affichent
la page 404 avec un lien vers l'accueil. Les fiches transférées se retrouvent
depuis l'espace de leur Ville.

Toute dépendance non prévue bloque le lot : FK directes ou indirectes,
`CASCADE` et `SET NULL` compris, et tables avec `collectivite_id` sans FK.
Une référence indirecte sans FK n'est connue que si elle figure explicitement
parmi les règles. Les références uniquement stockées dans du JSON, du texte
ou des services externes ne sont pas inventoriées.

## Connexion

Lancer les commandes depuis la racine du repo, avec `psql`, la version de Node
déclarée dans `package.json` et les dépendances du workspace installées. `ARRONDISSEMENTS_DATABASE_URL` est une
variable de terminal à renseigner explicitement, pas une variable chargée
par le projet. Elle doit contenir l'URL PostgreSQL de la base choisie.

- Stack locale par défaut : `postgresql://postgres:postgres@localhost:54322/postgres`.
- Cibles Koyeb `preprod` et `prod` : valeur du secret `SUPABASE_DATABASE_URL_preprod`
  ou `SUPABASE_DATABASE_URL_prod`, utilisé comme `SUPABASE_DATABASE_URL` du backend.
- Préprod Scaleway : output `pg_connection_uri` de `infra/nonprod`, accessible
  depuis les IP autorisées par `pg_allowed_ips`. L'URL privée utilisée dans
  les conteneurs n'est pas accessible directement depuis le poste opérateur.
- L'output du même nom dans `infra/prod` vise la base Scaleway. Vérifier que
  cette base sert effectivement la production avant de l'utiliser.

Le rôle doit pouvoir lire toutes les tables concernées. Pour appliquer, il doit
également pouvoir verrouiller et modifier les tables et créer/protéger l'archive
dans `private`. Le script échoue si les droits ou RLS empêchent un inventaire complet.

## Inventaire

Commencer sur une copie récente et isolée. La restauration
`make db-restore-local-from-prod-backup` charge uniquement les tables de
`data_layer/backup/restore-config.yml`. Comparer cet ensemble aux tables du dump :
les tables concernées manquantes, dont `migration.plan_action`, `client_scores`,
`personnalisation_consequence`, `pre_audit_scores`, `usage_backup` ou `visite_backup`,
doivent aussi être restaurées depuis la même archive avant de valider une suppression.

```sh
psql -X --dbname="${ARRONDISSEMENTS_DATABASE_URL:?URL PostgreSQL requise}" \
  -v apply=false \
  --file=apps/tools/src/migrations/delete-arrondissements-paris-marseille/delete-arrondissements-paris-marseille.sql
```

Les fonctions auxiliaires sont créées dans le schéma temporaire de la session.
L'inventaire s'exécute dans une transaction `REPEATABLE READ READ ONLY`, sans
créer d'archive persistante ni de droit Ville.

- `Espace ciblé` : identifiant, code et nom de chaque arrondissement.
- `TRAITEMENT` : table, opération prévue (`transfer` ou `archive`) et nombre de lignes.
- `DROIT` : utilisateur et Ville pour lesquels un droit lecture sera créé.
- `BLOCAGE` : dépendance hors traitement, Ville manquante/dupliquée ou droit Ville désactivé.
- `Stockage` : buckets liés et nombres d'objets ; seuls les PDF identifiés du PCAET
  peuvent être conservés, après copie dans le bucket principal de Paris.

`espaces_supprimes = 0` est normal en mode inventaire. Vérifier le message
`Blocage détecté : f` avant l'application SQL. Un blocage signalant les copies
PCAET manquantes est attendu avant l'étape suivante. L'inventaire ne réserve
pas les données ; tous les contrôles sont refaits pendant l'application.

## Copie préalable des PDF du PCAET

Le dump PostgreSQL contient les métadonnées Storage, pas les fichiers. Une recette
complète nécessite une préprod où les trois PDF sources sont effectivement
lisibles. Une préprod déjà nettoyée doit être restaurée avant cette recette : un
rejeu ne reconstruit pas le PCAET à partir des archives d'une ancienne exécution.

Inventorier les fichiers, sans accès à l'API Storage ni écriture :

```sh
node apps/tools/src/migrations/delete-arrondissements-paris-marseille/copy-paris-pcaet-files.mts
```

La copie utilise en plus `ARRONDISSEMENTS_SUPABASE_URL` et
`ARRONDISSEMENTS_SERVICE_ROLE_KEY`, l'URL de l'API Supabase et sa clé de service
**du même environnement que `ARRONDISSEMENTS_DATABASE_URL`**. Charger ces valeurs
dans le terminal depuis le gestionnaire de secrets, sans les committer.

Seuls les fichiers de la bibliothèque liés aux documents supplémentaires de la
démarche PCAET sont acceptés. Chaque fichier est copié sous le même nom dans le
bucket principal de Paris, celui utilisé par le téléchargement applicatif. La
commande relit source et destination et compare leurs SHA-256. Une destination
existante est vérifiée sans écrasement. Une erreur laisse les copies déjà créées
en place ; le même `--apply` peut être relancé après résolution du problème.

## Application manuelle

1. Relire les espaces, traitements et droits lecture prévus. Résoudre les blocages
   autres que les copies PCAET manquantes. Aucun mode de forçage n'est fourni.
2. Disposer d'une sauvegarde restaurable de la base et des fichiers et réussir
   la recette sur une copie complète. Fermer les écritures applicatives, imports
   et workers avant la copie des fichiers et jusqu'à la fin des vérifications.
   Les verrous SQL portent sur les tables entières, dont `storage.objects`.
3. Copier et vérifier les fichiers. Arrêter l'intervention si la commande échoue :

   ```sh
   node apps/tools/src/migrations/delete-arrondissements-paris-marseille/copy-paris-pcaet-files.mts --apply
   ```

4. Relancer l'inventaire SQL et vérifier `Blocage détecté : f`. SQL vérifie la
   présence et la taille des copies ; la vérification des octets est assurée par
   la commande précédente. Puis appliquer :

   ```sh
   psql -X --dbname="${ARRONDISSEMENTS_DATABASE_URL:?URL PostgreSQL requise}" \
     -v apply=true \
     --file=apps/tools/src/migrations/delete-arrondissements-paris-marseille/delete-arrondissements-paris-marseille.sql
   ```

5. Conserver le `run_id` et relancer l'inventaire : aucun espace ne doit rester
   ciblé. Dans Paris, ouvrir le plan PCAET, ses fiches, les valeurs et objectifs
   de sa source, sa démarche et **télécharger les trois PDF**. Vérifier la fiche
   transférée à Marseille et les accès lecture. Après déploiement de #5881,
   vérifier qu'un ancien lien de fiche et un ancien tableau de bord
   d'arrondissement affichent la page 404.

Une erreur SQL, une dépendance apparue pendant le traitement ou une écriture
incomplète annule le lot SQL, archive et nouveaux droits compris. La copie des
blobs est extérieure à cette transaction : elle n'est pas annulée par un rollback
SQL. Les sources sont toujours conservées. Le délai d'attente d'un verrou est de
5 secondes, celui de l'instruction de 5 minutes. Après succès, le rejeu SQL et la
commande de copie sont sans effet.

## Archive et récupération

`private.arrondissements_paris_marseille_cleanup` est réservée à l'administration.
RLS est activé et les droits de `PUBLIC`, `anon`, `authenticated` et `service_role`
sont révoqués. Chaque ligne contient le `run_id`, la table source, l'opération,
la ligne complète en JSONB et la date d'archivage :

- `archive`, phase `before` : image de chaque ligne à retirer, enfants connus
  compris, avant toute écriture du lot ;
- `archive`, phase `removed` : images supplémentaires des lignes modifiées ou
  créées par les triggers avant leur retrait, sans perdre l'état initial ;
- `transfer`, phase `before` : image initiale de chaque ligne transférée ;
- `grant`, phase `created` : image de chaque droit lecture créé.

Pour examiner un lot avec le rôle d'intervention :

```sql
SELECT source_table, operation, phase, count(*)
FROM private.arrondissements_paris_marseille_cleanup
WHERE run_id = '<run_id affiché>'::uuid
GROUP BY source_table, operation, phase
ORDER BY source_table, operation, phase;
```

Après commit, une récupération nécessite une procédure préparée à partir de la
sauvegarde et des images archivées. Aucun revert automatique n'est fourni : il
faut tenir compte des triggers, contraintes et éventuelles écritures postérieures.
Le format des archives et les anciens lots restent compatibles. Les buckets
sources restent disponibles pour récupération ; leur suppression éventuelle
relève d'une intervention distincte via l'API Storage.

Les seeds de développement et la création administrative peuvent recréer ces
espaces. Ce script ne pose pas de contrainte permanente sur les codes commune.

## Validation

Les tests exercent PostgreSQL avec pgTAP et des données synthétiques, sans
serveur applicatif ni appel externe. Chaque suite nécessite une base jetable
vide hors extension pgTAP. Les tests de permissions nécessitent un superutilisateur.

```sh
pg_prove --dbname="$ARRONDISSEMENTS_TEST_DATABASE_URL" --ext .psql --verbose \
  data_layer/tests/collectivite/delete-arrondissements-paris-marseille.assertions.psql

pg_prove --dbname="$ARRONDISSEMENTS_TEST_DATABASE_URL" --ext .psql --verbose \
  data_layer/tests/collectivite/delete-arrondissements-paris-marseille-pcaet.assertions.psql

pg_prove --dbname="$ARRONDISSEMENTS_CLI_TEST_DATABASE_URL" --ext .psql --verbose \
  data_layer/tests/collectivite/delete-arrondissements-paris-marseille-cli.assertions.psql
```

Les deux premières suites utilisent une transaction annulée à la fin. La dernière commit
ses fixtures pour tester les transactions réelles du CLI ; détruire sa base
jetable après le test. L'extension `.psql` exclut ces suites de `run_tests.sh`,
qui travaille sur une base applicative initialisée.

La copie des blobs est testée avec un Storage en mémoire, sans appel externe :

```sh
pnpm exec vitest run --config apps/tools/vitest.config.mts \
  apps/tools/src/migrations/delete-arrondissements-paris-marseille/copy-paris-pcaet-files.spec.ts
```
