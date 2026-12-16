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
export_data() { bash backup/anon-export.sh "$1" --storage-files; }
restore() { bash backup/restore.sh "$1" --storage-files; }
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
CREATE SCHEMA storage;
CREATE TABLE storage.buckets (id text PRIMARY KEY, public boolean);
CREATE TABLE storage.objects (bucket_id text REFERENCES storage.buckets, name text, version text,
  metadata jsonb, owner uuid, owner_id text, user_metadata jsonb,
  path_tokens text[] GENERATED ALWAYS AS (string_to_array(name, '/')) STORED, UNIQUE (bucket_id, name));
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
ALTER TABLE indicateur_source_metadonnee ADD source_id text;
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
    ([.[0]] + map(select(test("^(dcp|collectivite|indicateur_valeur|indicateur_source_metadonnee|plan_programme_.*|action_statut|score_snapshot)$"))) | unique)' backup/restore-config.yml

openssl req -x509 -newkey rsa:2048 -noenc -subj /CN=test -keyout key -out cert 2>/dev/null
STORAGE_FILES_RECIPIENT_CERT=$(cat cert)
STORAGE_FILES_PRIVATE_KEY=$(cat key)
export STORAGE_FILES_RECIPIENT_CERT STORAGE_FILES_PRIVATE_KEY STORAGE_FILES_ACCESS_KEY_ID=test STORAGE_FILES_SECRET_ACCESS_KEY=test
aws() {
    local path="$PROD_ANON_DIR/$4/$6"
    case "$2" in
        get-object)
            [[ -f "$path" ]] || { echo '(NoSuchKey)' >&2; return 1; }
            cp "$path" "$7" || return 1
            if [[ "$4" == tet-prod-storage ]]; then cat "$path.etag"; fi ;;
        put-object)
            [[ "$4" == tet-preprod-storage && ! -e "$path" ]] || return 1
            mkdir -p "$(dirname "$path")"
            cp "$8" "$path" ;;
        *) return 1 ;;
    esac
}
export -f aws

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

# La release SNBC3 est réservée à la préprod. Le bucket contient aussi des
# fichiers techniques dont le transfert doit rester impossible.
snbc_prod=tet-prod-storage/tet-prod/trajectoires-snbc3
snbc_preprod=tet-preprod-storage/tet-preprod/trajectoires-snbc3
sql <<'SQL'
INSERT INTO storage.buckets VALUES ('trajectoires-snbc3', false);
UPDATE indicateur_source_metadonnee SET source_id='snbc3';
INSERT INTO storage.objects VALUES ('trajectoires-snbc3','last-import.json','rapport');
SQL
printf 'PK\0classeur' > standalone.xlsx
printf '%%PDF-méthodologie' > methodologie.pdf
cat > manifest.json <<JSON
{"version":"2.3","code":{"commit":"abc"},"fichiers":[
  {"nom":"standalone.xlsx","sha256":"$(sha256sum standalone.xlsx | cut -d' ' -f1)"},
  {"nom":"methodologie.pdf","sha256":"$(sha256sum methodologie.pdf | cut -d' ' -f1)"}]}
JSON
for name in standalone.xlsx methodologie.pdf manifest.json; do
    object=$(sql -c 'SELECT gen_random_uuid()')
    etag=$(md5sum "$name" | cut -d' ' -f1)
    if [[ "$name" == standalone.xlsx ]]; then
        # Simuler un upload multipart sans augmenter la taille du classeur.
        etag=0123456789abcdef0123456789abcdef-2
        bad_file="$snbc_preprod/$name/$object"
    fi
    mkdir -p "$snbc_prod/$name"
    cp "$name" "$snbc_prod/$name/$object"
    printf '"%s"\n' "$etag" > "$snbc_prod/$name/$object.etag"
    sql -v name="$name" -v object="$object" -v etag="$etag" <<'SQL'
INSERT INTO storage.objects VALUES ('trajectoires-snbc3', :'name', :'object',
    jsonb_build_object('eTag', :'etag'), null, null,
    jsonb_build_object('name', :'name', 'commit', 'abc', 'version', '2.3', 'operator', 'private-audit'));
SQL
done
dump prod.dump
sql -c "INSERT INTO storage.objects VALUES ('trajectoires-snbc3','pending-release.json','pending',null,null,null,'{\"importId\":\"nouveau\"}')"
dump pending.dump
expect_refusal 'Import SNBC3 inachevé' export_data pending.dump
# Les autres lecteurs peuvent toujours restaurer le dump sans les fichiers SNBC3.
pg_restore --data-only -f rejected.sql prod-anon.dump
grep -q 'liste-v1' rejected.sql
if grep -Eq 'standalone.xlsx|anon_export\.snbc3|private-audit' rejected.sql; then exit 1; fi
expect_refusal 'Pièce jointe Storage absente ou illisible (snbc3)' restore prod-anon.dump
[[ ! -e tet-preprod-storage ]]

export_data prod.dump
pg_restore --data-only -f export.sql prod-anon.dump
if grep -Eq 'operateur-prive|run-prive|last-import.json|private-audit' export.sql; then exit 1; fi

# Vérifier le refus avant activation, puis le rollback SQL des métadonnées.
sql -c 'CREATE SCHEMA anon_export; TRUNCATE storage.objects, storage.buckets'
pg_restore --data-only -n storage -d "$TO_DB_URL" --exit-on-error prod-anon.dump
pg_restore -n anon_export -d "$TO_DB_URL" --exit-on-error prod-anon.dump
sql -c 'UPDATE storage.buckets SET public = true'
dump public-bucket.dump
sql -c "UPDATE storage.buckets SET public = false; UPDATE storage.objects SET version = 'mismatch' WHERE name = 'standalone.xlsx'"
dump mismatch.dump
sql -c "UPDATE storage.objects SET version = 'local'"

# Un reset remplace aussi les publications locales sans relire Grist.
sql -c "UPDATE plan_programme_catalogue SET active = false; UPDATE plan_programme_liste_laureats SET active = false"
mkdir -p "$(dirname "$bad_file")"
echo wrong > "$bad_file"
expect_refusal 'Le fichier relu en préprod diffère' restore prod-anon.dump
rm "$bad_file"
expect_refusal 'Métadonnées incompatibles' restore mismatch.dump
expect_refusal 'Métadonnées incompatibles' restore public-bucket.dump
[[ "$(sql -c 'SELECT count(*) FROM plan_programme_catalogue WHERE active')" == 0 ]]
[[ "$(sql -c "SELECT count(*) FROM storage.objects WHERE version='local'")" == 3 ]]

restore prod-anon.dump
restore prod-anon.dump
for name in standalone.xlsx methodologie.pdf manifest.json; do
    object=$(sql -c "SELECT version FROM storage.objects WHERE bucket_id='trajectoires-snbc3' AND name='$name'")
    cmp "$snbc_prod/$name/$object" "$snbc_preprod/$name/$object"
done
[[ "$(find "$snbc_preprod" -type f | wc -l)" == 3 ]]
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
echo "Prévalidation et restauration Électrification et SNBC3 vérifiées."
