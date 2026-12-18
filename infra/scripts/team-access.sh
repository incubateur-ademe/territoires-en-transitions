#!/usr/bin/env bash
# Donne aux utilisateurs personnels (pg_personal_users) lecture et écriture sur
# les données de preprod ou de prod, hors auth et storage : lance
# infra/modules/postgres/team-access.sql en tet_admin. Idempotent.
#
# Lancer via `make -C infra/nonprod team-access` ou
# `make -C infra/prod team-access`. La base n'a qu'une IP privée : VPN monté
# pour la preprod ; pour la prod, tunnel SSH par le serveur et PGHOST/PGPORT
# locaux (cf. infra/README.md, « Bases prod et preprod depuis un client SQL »).
#
# Variables :
#   TARGET          preprod | prod
#   PGHOST, PGPORT  (optionnels) extrémité locale du tunnel SSH
set -euo pipefail

case "$-" in *x*)
  echo "✗ Refus de tourner en mode trace (set -x) : les mots de passe apparaîtraient." >&2
  exit 1
  ;;
esac

case "${TARGET:-}" in
  preprod) _tf_dir=nonprod ;;
  prod) _tf_dir=prod ;;
  *)
    echo "✗ TARGET doit valoir preprod ou prod." >&2
    exit 1
    ;;
esac

for bin in psql terraform jq; do
  command -v "$bin" >/dev/null 2>&1 || {
    echo "✗ '$bin' requis mais introuvable." >&2
    exit 1
  }
done

_root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
_tf="$_root/infra/$_tf_dir"

umask 077
_work="$(mktemp -d)"
trap 'rm -rf "${_work:?}"' EXIT

# Connexion en tet_admin, comme restore-db.sh : paramètres libpq par
# l'environnement, TLS vérifié par la CA de la RDB (verify-ca : l'hôte est une
# IP privée ou le tunnel local, absents du certificat).
export PGHOST PGPORT PGDATABASE PGUSER PGPASSWORD
PGHOST="${PGHOST:-$(terraform -chdir="$_tf" output -raw pg_private_endpoint_ip)}"
PGPORT="${PGPORT:-$(terraform -chdir="$_tf" output -raw pg_private_endpoint_port)}"
PGDATABASE="$(terraform -chdir="$_tf" output -raw pg_database_name)"
PGUSER="$(terraform -chdir="$_tf" output -raw pg_admin_user)"
PGPASSWORD="$(terraform -chdir="$_tf" output -raw pg_admin_password)"
export PGSSLROOTCERT="$_work/rdb-ca.pem"
terraform -chdir="$_tf" output -raw pg_tls_ca >"$PGSSLROOTCERT"
export PGSSLMODE=verify-ca PGCONNECT_TIMEOUT=10 PGOPTIONS="-c client_min_messages=warning"

_membres="$(terraform -chdir="$_tf" output -json pg_personal_users | jq -r 'join(",")')"
echo "→ ${TARGET} (${PGHOST}:${PGPORT}) : droits de tet_team, membres : ${_membres:-aucun}"
psql -X -w -q -v membres="$_membres" -f "$_root/infra/modules/postgres/team-access.sql"

# Une table ouverte à tet_team, soumise à la RLS, sans sa politique : l'équipe
# n'y voit aucune ligne. auth, storage et les tables fermées ne sont pas
# ouverts : ils ne comptent pas.
_sans="$(psql -X -w -Atc "
  select count(*) from pg_class c
  where c.relkind in ('r', 'p') and c.relrowsecurity
    and c.relnamespace::regnamespace::text !~ '^(pg_|auth$|storage$)'
    and has_table_privilege('tet_team', c.oid, 'SELECT')
    and not exists (select 1 from pg_policy p where p.polrelid = c.oid and p.polname = 'tet_team')")"
if [ "$_sans" -ne 0 ]; then
  echo "⚠ ${_sans} table(s) soumise(s) à la RLS sans la politique tet_team." >&2
  exit 1
fi

# CONNECT et USAGE sur public viennent du privilège RDB de chaque utilisateur
# (scaleway_rdb_privilege.personal), pas de ce script.
_bloques="$(psql -X -w -At -v membres="$_membres" <<'SQL'
select coalesce(string_agg(m, ', '), '') from unnest(string_to_array(:'membres', ',')) m
where m <> '' and not (has_database_privilege(m, current_database(), 'CONNECT')
                       and has_schema_privilege(m, 'public', 'USAGE'))
SQL
)"
if [ -n "$_bloques" ]; then
  echo "⚠ Sans CONNECT ou USAGE sur public (privilège RDB) : ${_bloques}." >&2
  exit 1
fi
echo "✓ tet_team : droits et politiques à jour."
