#!/bin/bash
# Export anonymisé de la prod (prod-anon.dump), la seule copie de la prod que
# lisent le schéma prod_anon de la base de stats
# (infra/data/db-restore/tet-db.sh) et la base des previews
# (.github/workflows/preview-db-prod.yml).
#
# Aussi la source de la preprod. Le dump est restauré par
# restore.sh, avec restore-config.yml et clean_data.sql, dans une base jetable
# démarrée ici, puis exporté. Aux tables de restore-config.yml (listées dans
# anon_export.tables) et à sqitch.changes s'ajoutent les fichiers chiffrés
# pour la préprod. Aucun hash d'origine ni jeton.
#
#   anon-export.sh backup-AAAA-MM-JJ.dump [--storage-files]
#   --storage-files joint les données autorisées pour chaque cible.
#
# Lancé par la tâche de la prod (infra/db-tasks/tet-db.sh backup-and-export-prod-anon), sur
# le dump qu'elle vient de faire.
#
# Variables :
#   RESTORE_ENCRYPTED_PASSWORD   comme pour la preprod (clean_data.sql)
#   PROD_ANON_BUCKET, PROD_ANON_AWS_ACCESS_KEY_ID,
#   PROD_ANON_AWS_SECRET_ACCESS_KEY, PROD_ANON_REGION,
#   PROD_ANON_ENDPOINT_URL
#   PROD_ANON_DIR         (optionnel) écrit l'export dans ce dossier au lieu du bucket
set -euo pipefail

DUMP="${1:?Usage : anon-export.sh backup-AAAA-MM-JJ.dump}"
[[ $# == 1 || ( $# == 2 && $2 == --storage-files ) ]] || exit 2
[ -s "$DUMP" ] || { echo "Dump introuvable ou vide : $DUMP" >&2; exit 1; }
# Sans lui, clean_data.sql garde les vrais hash de mots de passe (usage local) :
# jamais dans un export qui quitte le réseau de la prod.
: "${RESTORE_ENCRYPTED_PASSWORD:?RESTORE_ENCRYPTED_PASSWORD requis : aucun export sans anonymisation des mots de passe}"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
EXPORT_FILE="prod-anon.dump"

if [ -z "${PROD_ANON_DIR:-}" ]; then
  missing_vars=()
  for var in PROD_ANON_BUCKET PROD_ANON_AWS_ACCESS_KEY_ID PROD_ANON_AWS_SECRET_ACCESS_KEY \
    PROD_ANON_REGION PROD_ANON_ENDPOINT_URL; do
    [ -n "${!var:-}" ] || missing_vars+=("$var")
  done
  if [ ${#missing_vars[@]} -gt 0 ]; then
    echo "Missing environment variables: ${missing_vars[*]}" >&2
    exit 1
  fi
fi

# --- Base jetable, sur un socket local, sans durabilité ---
WORK="$(mktemp -d)"
mkdir -p "$WORK/pgdata" "$WORK/socket"
# initdb refuse root : le conteneur db-backup tourne en root, l'image postgres
# fournit l'utilisateur postgres et gosu.
as_postgres() { if [ "$(id -u)" = 0 ]; then gosu postgres "$@"; else "$@"; fi; }
[ "$(id -u)" = 0 ] && chown -R postgres "$WORK"
stop() {
  as_postgres pg_ctl -D "$WORK/pgdata" -m immediate stop > /dev/null 2>&1 || true
  rm -rf "$WORK"
}
trap stop EXIT

as_postgres initdb -D "$WORK/pgdata" -U postgres --auth=trust --encoding=UTF8 --locale=C > /dev/null
as_postgres pg_ctl -D "$WORK/pgdata" -l "$WORK/postgres.log" -w start \
  -o "-c listen_addresses='' -k $WORK/socket -c fsync=off -c full_page_writes=off -c synchronous_commit=off -c max_wal_size=4GB" > /dev/null
DB_URL="postgresql://postgres@localhost/postgres?host=$WORK/socket"
PSQL=(psql -X -q -v ON_ERROR_STOP=1 -d "$DB_URL")

# --- Schéma de la prod, puis registre Sqitch ---
# Les extensions propres à Supabase manquent ici : leurs erreurs sont tolérées.
# Une table de restore-config.yml qui en dépendrait manquerait, et restore.sh
# s'arrêterait avant de restaurer quoi que ce soit.
echo "→ Schéma de la prod dans une base jetable…"
LC_ALL=C pg_restore --no-owner --no-acl --section=pre-data -d "$DB_URL" "$DUMP" > "$WORK/schema.log" 2>&1 || true
echo "  $(grep -c '^pg_restore: error:' "$WORK/schema.log" || true) erreur(s) tolérée(s) sur les définitions"
pg_restore --no-owner --no-acl --data-only --exit-on-error -n sqitch -t changes -d "$DB_URL" "$DUMP"

# --- Restauration et anonymisation, comme la preprod ---
echo "→ restore.sh (restore-config.yml, clean_data.sql)…"
CI=true TO_DB_URL="$DB_URL" bash "$SCRIPT_DIR/restore.sh" "$DUMP"

# --- Liste des tables restaurées, pour le miroir ---
# Les autres tables existent mais restent vides (définitions seules). Pas de
# DROP : une table parente emporterait ses tables filles restaurées.
tables=$(yq -r '.groups[][]' "$SCRIPT_DIR/restore-config.yml" \
  | awk '{ print (index($0, ".") ? $0 : "public." $0) }' | sort -u | paste -sd, -)
"${PSQL[@]}" -v tables="$tables" <<'SQL'
CREATE SCHEMA anon_export;
CREATE TABLE anon_export.tables AS
  SELECT unnest(string_to_array(:'tables', ',')) AS name;
SQL

storage_status=0
if [[ ${2:-} == --storage-files ]]; then
  # Ne jamais reprendre la sélection courante de la base vivante : une
  # publication a pu intervenir après le pg_dump.
  source "$SCRIPT_DIR/storage-files/transfer.sh"
  # Ne pas mettre la fonction dans un "if" : Bash y désactive errexit, y
  # compris dans le sous-shell. Les autres lecteurs restent indépendants.
  for scope in "${STORAGE_SCOPES[@]}"; do
    set +e
    export_storage_scope "$scope" "$WORK"
    status=$?
    set -e
    if (( status != 0 )); then
      echo "Export sans les données de $scope, restauration de préprod impossible." >&2
      discard_storage_scope "$scope"
      storage_status=$status
    fi
  done
fi

echo "→ Export…"
pg_dump --format=custom --no-owner --no-acl -d "$DB_URL" -f "$WORK/$EXPORT_FILE"
pg_restore --list "$WORK/$EXPORT_FILE" > /dev/null

if [ -n "${PROD_ANON_DIR:-}" ]; then
  cp "$WORK/$EXPORT_FILE" "$PROD_ANON_DIR/$EXPORT_FILE"
  echo "Anonymized export written to $PROD_ANON_DIR/$EXPORT_FILE"
  exit "$storage_status"
fi

# Même isolation de la CLI AWS que backup.sh (cf. aws-config).
export AWS_CONFIG_FILE="$SCRIPT_DIR/aws-config"
unset AWS_PROFILE AWS_DEFAULT_PROFILE
AWS_ACCESS_KEY_ID="$PROD_ANON_AWS_ACCESS_KEY_ID" \
AWS_SECRET_ACCESS_KEY="$PROD_ANON_AWS_SECRET_ACCESS_KEY" \
aws s3 cp "$WORK/$EXPORT_FILE" "s3://$PROD_ANON_BUCKET/$EXPORT_FILE" \
  --endpoint-url "$PROD_ANON_ENDPOINT_URL" \
  --region "$PROD_ANON_REGION" --only-show-errors
echo "Anonymized export uploaded to s3://$PROD_ANON_BUCKET/$EXPORT_FILE"
exit "$storage_status"
