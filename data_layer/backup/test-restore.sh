#!/bin/bash
# Prévalidation et restauration de préprod et des previews sur la même base jetable.
set -euo pipefail
shopt -s inherit_errexit
[[ ${DATABASE_URL:-} == postgresql://*@127.0.0.1:5432/postgres ]] || {
    echo "Ce test utilise uniquement le conteneur Supabase local de la CI." >&2
    exit 1
}
work=$(mktemp -d)
database="restore_${work##*.}"
trap 'rm -rf "$work"' EXIT
createdb --maintenance-db="$DATABASE_URL" "$database"
trap 'dropdb --maintenance-db="$DATABASE_URL" "$database"; rm -rf "$work"' EXIT
export TO_DB_URL="${DATABASE_URL%/*}/$database" CI=true PROD_ANON_DIR="$work"
# Les signes $ du hash de test doivent rester littéraux.
# shellcheck disable=SC2016
export RESTORE_ENCRYPTED_PASSWORD='$2a$10$00000000000000000000000000000000000000000000000000000'
data_layer=$(cd "$(dirname "$0")/.." && pwd)
cp -r "$data_layer/backup" "$work/backup"
cd "$work"

sql() { psql -X -qAt -v ON_ERROR_STOP=1 -d "$TO_DB_URL" "$@"; }
dump() { pg_dump -Fc -d "$TO_DB_URL" -f "$@"; }
export_data() { bash backup/anon-export.sh "$1"; }
restore() { bash backup/restore.sh "$1"; }
expect_refusal() {
    local reason="$1"
    shift
    if "$@" >refusal.log 2>&1; then
        echo "Refus attendu pour $*" >&2
        exit 1
    fi
    grep -F "$reason" refusal.log || { tail -30 refusal.log >&2; exit 1; }
    [[ "$(sql -c "SELECT count(*) = 1 AND bool_and(id = 1 AND value = 'preserved') FROM dcp")" == t ]]
}

# La prévalidation exige toutes les tables configurées. Seules celles lues
# par le nettoyage et les contrôles finaux ont besoin de colonnes réelles.
sql <<'SQL'
CREATE SCHEMA sqitch;
CREATE TABLE sqitch.changes (project text, change_id text, script_hash text);
INSERT INTO sqitch.changes VALUES ('test', repeat('a', 40), repeat('b', 40));
CREATE SCHEMA auth;
CREATE TABLE auth.users (phone text, raw_user_meta_data jsonb, encrypted_password text,
    confirmation_token text, recovery_token text, email_change_token_new text, email_change_token_current text,
    phone_change_token text, reauthentication_token text, email_change text, phone_change text, email_change_confirm_status int);
CREATE TABLE collectivite (id integer PRIMARY KEY);
INSERT INTO collectivite VALUES (41), (42);
SQL
sql -f "$data_layer/sqitch/deploy/plan_action/plan_programme_publication.sql"

yq -r '.groups[][]' backup/restore-config.yml | sort -u | while read -r table; do
    [[ "$table" == *.* ]] || table="public.$table"
    echo "CREATE SCHEMA IF NOT EXISTS ${table%%.*};"
    echo "CREATE TABLE IF NOT EXISTS $table AS SELECT 1 AS id, 'preserved'::text AS value;"
done | PGOPTIONS='-c client_min_messages=warning' sql
sql <<'SQL'
ALTER TABLE config.service_configurations ADD token text;
ALTER TABLE dcp ADD telephone text DEFAULT '000';
SQL

dump complete.dump
dump incomplete.dump --exclude-table-data=public.dcp
bash backup/check-restore-compatibility.sh complete.dump public.dcp
expect_refusal 'backup lacks TABLE DATA' bash backup/restore.sh incomplete.dump
sql -c "UPDATE sqitch.changes SET script_hash = repeat('c', 40)"
bash backup/check-restore-compatibility.sh complete.dump public.dcp
sql -c "UPDATE sqitch.changes SET change_id = repeat('c', 40)"
expect_refusal 'different Sqitch migrations' bash backup/restore.sh complete.dump

# Après la prévalidation, limiter les COPY à une table par groupe en plus
# des tables techniques et de celles des contrôles finaux.
yq -i '(.groups[] | select(key != "technical_group")) |=
    ([.[0]] + map(select(test("^(dcp|collectivite|indicateur_valeur|plan_programme_.*|action_statut|score_snapshot)$"))) | unique)' backup/restore-config.yml

# L'export commun doit conserver les versions publiées et leur sélection,
# sans embarquer l'identité de l'opérateur.
sql <<'SQL'
INSERT INTO plan_programme_catalogue(reference_programme, version, active, data, published_at, activated_at, published_by, activation_workflow_run)
SELECT 'electrification', version, version = 'v2', '{"axes":[],"sousAxes":[],"engagements":[],"fiches":{}}',
       now(), now(), 'operateur-prive', 'run-prive'
FROM (VALUES ('v1'), ('v2')) AS versions(version);
BEGIN;
INSERT INTO plan_programme_laureat VALUES
    ('electrification','liste-v1',41,'territoire-A',0),
    ('electrification','liste-v2',42,'territoire-B',0);
INSERT INTO plan_programme_liste_laureats(reference_programme, version, active, source, valid_from, published_at, activated_at, activated_by, workflow_run)
SELECT 'electrification', version, version = 'liste-v2', 'grist', '2026-01-01', now(), now(), 'operateur-prive', 'run-prive'
FROM (VALUES ('liste-v1'), ('liste-v2')) AS versions(version);
COMMIT;
SQL
dump prod.dump
export_data prod.dump
pg_restore --data-only -f export.sql prod-anon.dump
if grep -Eq 'operateur-prive|run-prive' export.sql; then exit 1; fi

# Un reset remplace aussi les publications locales sans relire Grist.
sql -c "UPDATE plan_programme_catalogue SET active = false; UPDATE plan_programme_liste_laureats SET active = false"
restore prod-anon.dump
sql <<'SQL'
DO $$
BEGIN
    ASSERT (SELECT count(*) FROM plan_programme_catalogue) = 2;
    ASSERT (SELECT version FROM plan_programme_catalogue WHERE active) = 'v2';
    ASSERT (SELECT count(*) FROM plan_programme_laureat) = 2;
    ASSERT (SELECT collectivite_id = 42 AND reference_externe = 'territoire-B'
            FROM plan_programme_liste_laureats JOIN plan_programme_laureat USING (reference_programme, version)
            WHERE active AND version = 'liste-v2' AND source = 'grist');
END $$;
SQL
echo "Prévalidation et restauration Électrification vérifiées."
