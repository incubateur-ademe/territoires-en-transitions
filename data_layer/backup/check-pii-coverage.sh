#!/bin/bash
# Vérifie que chaque table de la base est restaurée ou exclue exprès
# (restore-config.yml), puis que chaque colonne d'apparence personnelle ou secrète des tables que
# restore.sh restaure est classée dans pii-columns.txt. Sans ce contrôle, une colonne ajoutée
# par une migration arriverait en preprod sans que personne ait décidé de son sort.
#
#   DATABASE_URL=postgres://… bash data_layer/backup/check-pii-coverage.sh
#
# DATABASE_URL : une base au schéma déployé (celle de la CI).
set -euo pipefail
: "${DATABASE_URL:?DATABASE_URL requis : une base au schéma déployé}"
cd "$(dirname "${BASH_SOURCE[0]}")"
export LC_ALL=C

# Noms de colonnes qui évoquent une personne ou un secret. Large exprès : un faux
# positif coûte une ligne dans pii-columns.txt, un oubli une fuite.
pattern='(mail|nom|prenom|telephone|phone|password|token|secret|signataire|referent|adresse|contact)'

tables=$(yq -r '.groups[][]' restore-config.yml \
  | awk '{ print (index($0, ".") ? $0 : "public." $0) }' | sort -u | paste -sd, -)

found=$(psql -X -At -v ON_ERROR_STOP=1 -d "$DATABASE_URL" \
  -v tables="$tables" -v pattern="$pattern" <<'SQL'
select table_schema || '.' || table_name || '.' || column_name
from information_schema.columns
where table_schema || '.' || table_name = any (string_to_array(:'tables', ','))
  and column_name ~* :'pattern'
  and column_name !~* 'referentiel'
order by 1;
SQL
)

listed=$(grep -Ev '^\s*(#|$)' pii-columns.txt)
errors=0
fail() { echo "✗ $*" >&2; errors=$((errors + 1)); }

qualify() { awk '{ print (index($0, ".") ? $0 : "public." $0) }'; }
excluded=$(yq -r '.excluded_tables[]' restore-config.yml | qualify | sort -u)
unclassified=$(psql -X -At -v ON_ERROR_STOP=1 -d "$DATABASE_URL" \
  -v classified="$(printf '%s\n%s' "${tables//,/$'\n'}" "$excluded" | paste -sd, -)" \
  -v schemas="$(yq -r '.excluded_schemas[]' restore-config.yml | paste -sd, -)" <<'SQL'
select n.nspname || '.' || c.relname
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where c.relkind in ('r', 'p') and not c.relispartition
  and n.nspname !~ '^pg_' and n.nspname <> 'information_schema'
  and n.nspname <> all (string_to_array(:'schemas', ','))
  and n.nspname || '.' || c.relname <> all (string_to_array(:'classified', ','))
order by 1;
SQL
)
while read -r table; do
  [ -z "$table" ] || fail "$table : ni restaurée ni exclue. L'ajouter à un groupe de restore-config.yml (après les tables qu'elle référence), ou à excluded_tables avec sa raison."
done <<<"$unclassified"
# restore.sh restaure les tables dans l'ordre de GROUP_ORDER puis de chaque groupe, clés
# étrangères actives : une table restaurée avant celle qu'elle référence fait échouer la
# restauration dès que sa colonne est remplie en prod.
ordered=$(for group in $(sed -n '/^GROUP_ORDER=(/,/^)/p' restore.sh | grep -Eo '[a-z_]+_group'); do
  yq -r ".groups.${group}[]" restore-config.yml
done | qualify | paste -sd, -)
misordered=$(psql -X -At -v ON_ERROR_STOP=1 -d "$DATABASE_URL" -v ordered="$ordered" <<'SQL'
with t as (select name, min(ord) as ord
           from unnest(string_to_array(:'ordered', ',')) with ordinality as u(name, ord)
           group by name)
select s.name || ' référence ' || d.name
from pg_constraint k
join pg_class sc on sc.oid = k.conrelid join pg_namespace sn on sn.oid = sc.relnamespace
join pg_class dc on dc.oid = k.confrelid join pg_namespace dn on dn.oid = dc.relnamespace
join t s on s.name = sn.nspname || '.' || sc.relname
join t d on d.name = dn.nspname || '.' || dc.relname
where k.contype = 'f' and d.ord > s.ord
order by 1;
SQL
)
while read -r pair; do
  [ -z "$pair" ] || fail "$pair, restaurée après elle. La déplacer après celle-ci dans restore-config.yml."
done <<<"$misordered"

while read -r table; do
  [ "$(psql -X -At -d "$DATABASE_URL" -v t="$table" <<<"select to_regclass(:'t') is not null")" = t ] \
    || fail "$table : dans excluded_tables mais absente de la base. Retirer la ligne."
done <<<"$excluded"

while read -r column; do
  grep -Eq "^${column//./\\.}\s" <<<"$listed" \
    || fail "$column : absente de pii-columns.txt. La classer (scrubbed ou kept <raison>), et la traiter dans clean_data.sql si scrubbed."
done <<<"$found"

while read -r column status reason; do
  grep -Fxq "$column" <<<"$found" \
    || fail "$column : classée dans pii-columns.txt mais absente des tables restaurées. Retirer la ligne."
  # Que clean_data.sql vide bien une colonne scrubbed, ses propres assertions le
  # vérifient à chaque restauration ; ce script ne vérifie que la classification.
  case "$status" in
  scrubbed) ;;
  kept)
    [ -n "$reason" ] || fail "$column : kept sans raison."
    ;;
  *) fail "$column : statut « $status » inconnu (scrubbed ou kept)." ;;
  esac
done <<<"$listed"

if [ "$errors" -gt 0 ]; then
  echo "$errors erreur(s) dans la classification des données personnelles (data_layer/backup/pii-columns.txt)." >&2
  exit 1
fi
echo "Tables : toutes classées, dans l'ordre de leurs clés étrangères. Données personnelles : $(wc -l <<<"$found" | tr -d ' ') colonnes classées."
