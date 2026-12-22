# Importer l'audit CAE 2023 de Val de Garonne

[TET-6452](https://app.notion.com/p/2d86523d57d781429fa8cd624d2e080a) concerne uniquement la collectivité 4600 (SIREN 200030674). Le rapport COT du 02/05/2023 donne 137,58 points faits. Les six axes des pages 2 et 4 totalisent 437,5 points potentiels, soit 31,45 % de réalisation. C'est le total retenu malgré les 450,7 points de la page 1. Les points programmés du dossier déposé n'ont pas été audités.

Avant l'import, vérifier que le backend et le frontend de la [PR #6289](https://github.com/incubateur-ademe/territoires-en-transitions/pull/6289) sont déployés sur l'environnement cible. Cette version distingue les points non ventilés dans le graphe et préserve les valeurs auditées dans les exports.

L'import est manuel. Le script ajoute une sauvegarde en lecture seule `audit-externe-cae-2023-05-02` avec le jalon `audit_externe_partiel`. Il ne modifie ni le score courant, ni les statuts, ni la personnalisation, ni les labellisations.

## Préparer la connexion

Lancer les commandes depuis la racine du dépôt. Utiliser le [VPN et le compte PostgreSQL personnel](../../infra/README.md#bases-prod-et-preprod-depuis-un-client-sql) avec les droits de `tet_team`. Remplacer `prenom_nom` par son identifiant. Laisser psql demander le mot de passe.

Commencer par la préprod.

```sh
export PGUSER=prenom_nom PGDATABASE=tet PGSSLMODE=require
export PGHOST=10.0.1.2 PGPORT=5432
```

En préprod uniquement, les opérateurs autorisés peuvent aussi se connecter directement avec `PGUSER=tet_admin`, sans `SET ROLE`. Vérifier la cible et le compte avant chaque intervention.

```sh
psql -X -c "SELECT current_database(), session_user, current_user, inet_server_addr(), inet_server_port(), ssl FROM pg_stat_ssl WHERE pid = pg_backend_pid()"
```

Le script exige la base `tet`, SSL et l'adresse du serveur PostgreSQL documentée dans l'infra (`10.0.1.2:5432` en préprod, `10.0.3.2:5432` en prod). Si le serveur voit une autre adresse, arrêter et vérifier le routage avec l'équipe infra.

## Faire la recette en préprod

Chaque commande sans `apply` exécute l'opération puis annule la transaction. Vérifier la cible, la référence, les six axes et le total affichés avant de confirmer en répétant la cible dans `apply`.

```sh
psql -X -v target=preprod -v operation=import -f data_layer/scripts/audit-cae-2023.sql
psql -X -v target=preprod -v operation=import -v apply=preprod -f data_layer/scripts/audit-cae-2023.sql
```

1. Dans l'évolution des scores CAE de Val de Garonne, sélectionner "Audit externe du 02/05/2023 - données partielles". Le graphe affiche 31,45 % faits et 68,55 % de répartition inconnue (299,92 points).
2. Exporter l'audit seul en CSV et Excel. Contrôler le total et les six axes. Les colonnes "Programmé" et "Pas fait" restent vides. Le marqueur de version `external-unknown` et les zéros imposés par les colonnes SQL obligatoires restent internes.
3. Comparer à une sauvegarde complète dans les deux ordres. Vérifier que les détails restent du côté complet et que les points audités ne changent pas après recalcul du classeur.
4. Tester le rollback puis vérifier que seule cette sauvegarde a disparu.

```sh
psql -X -v target=preprod -v operation=rollback -f data_layer/scripts/audit-cae-2023.sql
psql -X -v target=preprod -v operation=rollback -v apply=preprod -f data_layer/scripts/audit-cae-2023.sql
```

## Passer en prod après la recette

Ouvrir le tunnel SSH dans un premier terminal et le garder ouvert.

```sh
ssh -N -o ExitOnForwardFailure=yes -L 127.0.0.1:15432:10.0.3.2:5432 tet-ops@78.232.33.4
```

Dans un second terminal, utiliser son compte personnel. Le script refuse `tet_admin` en prod. Contrôler la connexion, puis simuler l'import.

```sh
export PGUSER=prenom_nom PGDATABASE=tet PGSSLMODE=require
export PGHOST=127.0.0.1 PGPORT=15432
psql -X -c "SELECT current_database(), current_user, inet_server_addr(), inet_server_port(), ssl FROM pg_stat_ssl WHERE pid = pg_backend_pid()"
psql -X -v target=prod -v operation=import -f data_layer/scripts/audit-cae-2023.sql
```

Après vérification, confirmer l'import et refaire les contrôles du graphe et des exports.

```sh
psql -X -v target=prod -v operation=import -v apply=prod -f data_layer/scripts/audit-cae-2023.sql
```

En cas d'anomalie ou avant de revenir à une version de l'application sans ce jalon, annuler l'import avec la même version du script.

```sh
psql -X -v target=prod -v operation=rollback -f data_layer/scripts/audit-cae-2023.sql
psql -X -v target=prod -v operation=rollback -v apply=prod -f data_layer/scripts/audit-cae-2023.sql
```

Un import identique ou un rollback déjà effectué est sans effet. Si le contenu diffère, le script échoue sans écraser ni supprimer la ligne. Examiner la différence avant de relancer. Fermer le tunnel avec Ctrl-C après les contrôles.

## Tester en local

Sur la base locale contenant Val de Garonne, utiliser le socket Unix du conteneur. Ajouter `-v apply=local` pour conserver l'opération. Remplacer `import` par `rollback` pour l'annuler.

```sh
docker exec -i tet-db-1 psql -X -U postgres -d postgres -v target=local -v operation=import < data_layer/scripts/audit-cae-2023.sql
```
