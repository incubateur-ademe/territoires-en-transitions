#!/usr/bin/env bash
# Reconstruit le schéma prod_anon de la base de stats : les données de
# prod anonymisées, les mêmes que la preprod, du backup de 22:00 UTC. Source : l'export déposé
# chaque nuit par la tâche de la prod (data_layer/backup/anon-export.sh, restore.sh
# et clean_data.sql dans une base jetable). Tourne sur le serveur data : aucune
# connexion vers la prod, seulement vers le bucket d'export et la RDB stats.
#
#   1. télécharge l'export (prod-anon.dump) ;
#   2. le restaure dans une base de travail jetable de la même instance, pour
#      que le schéma public de la prod ne rencontre jamais celui des stats.
#      Tout ce qui lit l'export tourne sous un rôle sans droit, propriétaire de
#      cette seule base et recréé à chaque exécution : une archive pg_dump
#      exécute le SQL qu'elle contient, et le miroir ne doit pas dépendre de
#      l'intégrité du bucket d'export (défense en profondeur) ;
#   3. y construit `prod_next` : une table par table restaurée (liste de
#      l'export, anon_export.tables), nommée <schéma>_<table>
#      (public_fiche_action, auth_users…), sans contrainte ni valeur par
#      défaut, les types propres à la prod (enums, types d'extension) ramenés à
#      text ;
#   4. recrée les tables de `prod_next` dans la base de stats, en admin, depuis
#      la seule liste de leurs colonnes (types de pg_catalog), y copie les
#      données, puis le bascule à la place du
#      miroir en une transaction : les lecteurs voient l'ancien miroir jusqu'au
#      bout, jamais un miroir à moitié chargé.
#
# Variables :
#   STATS_DB_URL           URI admin de la base de stats (output pg_private_connection_uri)
#   PROD_ANON_BUCKET          bucket d'export (output prod_anon_bucket_name)
#   PROD_ANON_AWS_ACCESS_KEY_ID, PROD_ANON_AWS_SECRET_ACCESS_KEY   clé de l'application IAM lectrice
#   PROD_ANON_REGION          (optionnel) défaut fr-par
#   PROD_ANON_DIR             (optionnel) export déjà sur disque : pas de téléchargement
#   MIRROR_SCHEMA          (optionnel) schéma du miroir, défaut prod_anon
#   READ_ROLES             (optionnel) rôles lecteurs du miroir, défaut "mcp_reader backend_reader stats_writer"
#   BUILD_DB               (optionnel) base de travail et rôle qui la possède, défaut prod_mirror_build
#   JOBS                   (optionnel) parallélisme du chargement, défaut 4
#   MAX_EXPORT_AGE_HOURS   (optionnel) âge maximal de l'export, défaut 30
set -euo pipefail
# Même commande que la restauration de la preprod (infra/db-tasks/tet-db.sh).
[ "$*" = restore-prod-anon ] || { echo "Usage : tet-db restore-prod-anon" >&2; exit 2; }
# Une exécution à la fois : deux lancements rempliraient le même prod_next, et
# le premier à basculer publierait un miroir à moitié chargé.
exec 9>/tmp/tet-db.lock
flock -n 9 || { echo "✗ tet-db tourne déjà" >&2; exit 1; }

: "${STATS_DB_URL:?STATS_DB_URL non défini}"
MIRROR_SCHEMA="${MIRROR_SCHEMA:-prod_anon}"
READ_ROLES="${READ_ROLES:-mcp_reader backend_reader stats_writer}"
BUILD_DB="${BUILD_DB:-prod_mirror_build}"
PROD_ANON_REGION="${PROD_ANON_REGION:-fr-par}"
JOBS="${JOBS:-4}"

case "$-" in *x*)
  echo "✗ Refus de tourner en mode trace (set -x) : les mots de passe apparaîtraient." >&2
  exit 1
  ;;
esac

umask 077
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT

# URI de la base de travail : même instance, autre base, rôle de travail
# (BUILD_DB) au mot de passe tiré à chaque exécution et valable quelques heures.
BUILD_PASSWORD="$(od -An -N24 -tx1 /dev/urandom | tr -d ' \n')"
BUILD_DB_URL="$(printf '%s' "$STATS_DB_URL" \
  | sed -E "s#^([a-z]+://)[^@/]*@([^/]+/)[^?]*#\\1${BUILD_DB}:${BUILD_PASSWORD}@\\2${BUILD_DB}#")"
[ "$BUILD_DB_URL" != "$STATS_DB_URL" ] || {
  echo "✗ STATS_DB_URL : URI attendue sous la forme postgres://user:mot-de-passe@hôte:port/base." >&2
  exit 1
}

PSQL=(psql -X -q -v ON_ERROR_STOP=1)
# search_path sans public : stats_writer peut y créer des objets
# (stats-writer-access.sql), l'admin ne doit en résoudre aucun par mégarde.
export PGOPTIONS="-c client_min_messages=warning -c statement_timeout=0 -c search_path=pg_catalog" PGCONNECT_TIMEOUT=10
# Base de travail : search_path imposé par le client, plus fort qu'un
# ALTER DATABASE … SET search_path posé par le SQL de l'export pour masquer une
# fonction de pg_catalog.
PSQL_BUILD=(env PGOPTIONS="$PGOPTIONS -c search_path=pg_catalog" psql -X -q -v ON_ERROR_STOP=1)

# --- 1. Export ---
if [ -n "${PROD_ANON_DIR:-}" ]; then
  EXPORT="$PROD_ANON_DIR"
else
  : "${PROD_ANON_BUCKET:?PROD_ANON_BUCKET non défini}" "${PROD_ANON_AWS_ACCESS_KEY_ID:?PROD_ANON_AWS_ACCESS_KEY_ID non défini}" "${PROD_ANON_AWS_SECRET_ACCESS_KEY:?PROD_ANON_AWS_SECRET_ACCESS_KEY non défini}"
  EXPORT="$WORK"
  echo "→ Téléchargement de prod-anon.dump…"
  # Identifiants par un fichier de configuration, pas par argv.
  curl --fail --silent --show-error --config - \
    --aws-sigv4 "aws:amz:${PROD_ANON_REGION}:s3" \
    -o "$EXPORT/prod-anon.dump" \
    "https://${PROD_ANON_BUCKET}.s3.${PROD_ANON_REGION}.scw.cloud/prod-anon.dump" <<CURL
user = "${PROD_ANON_AWS_ACCESS_KEY_ID}:${PROD_ANON_AWS_SECRET_ACCESS_KEY}"
CURL
fi
[ -s "$EXPORT/prod-anon.dump" ] || {
  echo "✗ Export introuvable ou vide : $EXPORT/prod-anon.dump" >&2
  exit 1
}
# Un export ancien (tâche de la prod en échec) garde le bucket en l'état : le
# refuser plutôt que de rebasculer sur des données périmées sans le dire.
# Seuil : l'export part vers 22-23:00 UTC, le miroir à 02:00.
created="$(pg_restore -l "$EXPORT/prod-anon.dump" | sed -n 's/^; *Archive created at //p')"
age_hours=$(( ($(date -u +%s) - $(date -u -d "$created" +%s)) / 3600 ))
echo "→ Export du ${created} (${age_hours} h)"
if [ "$age_hours" -gt "${MAX_EXPORT_AGE_HOURS:-30}" ]; then
  echo "✗ Export de plus de ${MAX_EXPORT_AGE_HOURS:-30} h : la tâche backup-and-export-prod-anon de la prod a-t-elle échoué ? Miroir inchangé." >&2
  exit 1
fi

# --- 2. Base de travail ---
# À la sortie, réussie ou non : base de travail supprimée, rôle de travail
# désactivé jusqu'au prochain run. Le miroir publié n'est pas touché, et le
# code de sortie reste celui du script.
drop_build_db() {
  "${PSQL[@]}" "$STATS_DB_URL" -v role="$BUILD_DB" <<'SQL' || echo "✗ Nettoyage de la base de travail en échec" >&2
-- GRANT … TO CURRENT_USER est refusé (« special role specifier ») : le nom en clair.
SELECT current_user AS admin \gset
ALTER ROLE :"role" NOLOGIN;
GRANT :"role" TO :"admin" WITH INHERIT TRUE, SET TRUE;
SELECT count(pg_terminate_backend(pid)) AS _terminated FROM pg_stat_activity WHERE usename = :'role' \gset
DROP DATABASE IF EXISTS :"role";
REVOKE :"role" FROM :"admin";
SQL
}
trap 'drop_build_db; rm -rf "$WORK"' EXIT
echo "→ Base de travail ${BUILD_DB} recréée…"
# Rôle sans attribut (ni CREATEDB, ni CREATEROLE), membre d'aucun rôle : le SQL
# de l'export ne peut rien hors de sa base. L'admin s'accorde ce rôle le temps
# de supprimer l'ancienne base et de lui donner la nouvelle, puis le rend.
"${PSQL[@]}" "$STATS_DB_URL" -v role="$BUILD_DB" -v pw="$BUILD_PASSWORD" \
  -v until="$(date -u -d '+6 hours' '+%Y-%m-%d %H:%M:%S+00')" <<'SQL'
SELECT current_user AS admin \gset
SELECT format('CREATE ROLE %I', :'role')
WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname = :'role') \gexec
ALTER ROLE :"role" WITH LOGIN NOCREATEDB NOCREATEROLE PASSWORD :'pw' VALID UNTIL :'until';
SELECT format('REVOKE %I FROM %I', r.rolname, :'role')
FROM pg_auth_members m JOIN pg_roles r ON r.oid = m.roleid
WHERE m.member = (SELECT oid FROM pg_roles WHERE rolname = :'role') \gexec
GRANT :"role" TO :"admin" WITH INHERIT TRUE, SET TRUE;
-- Pas de DROP … WITH (FORCE) : il exige de pouvoir couper aussi l'autovacuum.
SELECT count(pg_terminate_backend(pid)) AS _terminated FROM pg_stat_activity WHERE usename = :'role' \gset
DROP DATABASE IF EXISTS :"role";
CREATE DATABASE :"role" OWNER :"role";
REVOKE ALL ON DATABASE :"role" FROM PUBLIC;
REVOKE :"role" FROM :"admin";
SQL

# Définitions : la prod porte des extensions et des fonctions internes de
# Supabase que la RDB n'a pas, déjà écartées en partie par l'export. Leurs erreurs sont tolérées ici ; une table qui
# en dépendrait manquerait au chargement des données, qui, lui, s'arrête à la
# première erreur.
echo "→ Définitions…"
LC_ALL=C pg_restore --no-owner --no-acl --section=pre-data -d "$BUILD_DB_URL" "$EXPORT/prod-anon.dump" >"$WORK/schema.log" 2>&1 || true
echo "  $(grep -c '^pg_restore: error:' "$WORK/schema.log" || true) erreur(s) tolérée(s) sur les définitions"

echo "→ Données…"
# Seules les tables restaurées ont des données, et la liste elle-même.
pg_restore -l "$EXPORT/prod-anon.dump" >"$WORK/toc"
pg_restore --no-owner --no-acl --data-only --exit-on-error -n anon_export -t tables \
  -d "$BUILD_DB_URL" "$EXPORT/prod-anon.dump"
"${PSQL_BUILD[@]}" "$BUILD_DB_URL" -Atc "select replace(name, '.', ' ') from anon_export.tables" >"$WORK/tables"
awk 'NR == FNR { keep[$1 " " $2] = 1; next }
     $4 == "TABLE" && $5 == "DATA" && keep[$6 " " $7]' "$WORK/tables" "$WORK/toc" >"$WORK/data.list"
pg_restore --no-owner --no-acl --data-only --exit-on-error --jobs="$JOBS" -L "$WORK/data.list" \
  -d "$BUILD_DB_URL" "$EXPORT/prod-anon.dump"

# --- 3. prod_next ---
echo "→ Construction de prod_next…"
"${PSQL_BUILD[@]}" "$BUILD_DB_URL" <<'SQL'
CREATE SCHEMA prod_next;

-- Une table par table de la prod, par CREATE TABLE AS : ni contrainte, ni
-- valeur par défaut, ni colonne générée, donc plus rien qui dépende des
-- fonctions et séquences de la prod. Un domaine reprend son type de base ; les
-- autres types hors pg_catalog (enums, ltree, vector…) deviennent text, ou
-- text[] pour leurs tableaux :
-- le miroir se copie alors seul dans la base de stats.
-- ponytail: pas d'index ni de clé primaire sur le miroir (comme l'ancien, chargé
-- par pandas). Si des requêtes d'analyse peinent, en créer ici après le CTAS.
SELECT format(
  'CREATE TABLE prod_next.%I AS SELECT %s FROM ONLY %I.%I',
  n.nspname || '_' || c.relname,
  string_agg(
    CASE
      WHEN tn.nspname = 'pg_catalog' AND coalesce(en.nspname, 'pg_catalog') = 'pg_catalog' THEN format('%I', a.attname)
      WHEN t.typtype = 'd' AND bn.nspname = 'pg_catalog' THEN format('%I::%s AS %I', a.attname, format_type(t.typbasetype, t.typtypmod), a.attname)
      WHEN t.typcategory = 'A' THEN format('%I::text[] AS %I', a.attname, a.attname)
      ELSE format('%I::text AS %I', a.attname, a.attname)
    END,
    ', ' ORDER BY a.attnum),
  n.nspname, c.relname)
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
JOIN pg_attribute a ON a.attrelid = c.oid AND a.attnum > 0 AND NOT a.attisdropped
JOIN pg_type t ON t.oid = a.atttypid
JOIN pg_namespace tn ON tn.oid = t.typnamespace
LEFT JOIN pg_type e ON e.oid = t.typelem AND t.typcategory = 'A'
LEFT JOIN pg_namespace en ON en.oid = e.typnamespace
LEFT JOIN pg_type b ON b.oid = t.typbasetype AND t.typtype = 'd'
LEFT JOIN pg_namespace bn ON bn.oid = b.typnamespace
WHERE c.relkind IN ('r', 'p')
  AND NOT c.relispartition
  AND n.nspname || '.' || c.relname IN (SELECT name FROM anon_export.tables)
GROUP BY n.nspname, c.relname
ORDER BY 1
\gexec

-- Hash de mot de passe (celui de clean_data.sql) et jetons, vidés par
-- clean_data.sql : rien à analyser, retirés.
DO $$
DECLARE col text;
BEGIN
  FOR col IN
    SELECT column_name FROM information_schema.columns
    WHERE table_schema = 'prod_next' AND table_name = 'auth_users'
      AND column_name IN ('encrypted_password', 'phone', 'confirmation_token', 'recovery_token',
        'email_change_token_new', 'email_change_token_current', 'phone_change_token', 'reauthentication_token')
  LOOP
    EXECUTE format('ALTER TABLE prod_next.auth_users DROP COLUMN %I', col);
  END LOOP;
END $$;

-- Statistiques des seules tables du miroir (comptage ci-dessous).
SELECT format('ANALYZE prod_next.%I', tablename) FROM pg_tables WHERE schemaname = 'prod_next'
\gexec
SQL

_next_count="$("${PSQL_BUILD[@]}" "$BUILD_DB_URL" -Atc "select count(*) from pg_tables where schemaname = 'prod_next'")"
_filled_count="$("${PSQL_BUILD[@]}" "$BUILD_DB_URL" -Atc "select count(*) from pg_stat_user_tables where schemaname = 'prod_next' and n_live_tup > 0")"
echo "  ${_next_count} tables, dont ${_filled_count} non vides"

# Garde : un export tronqué ne remplace pas un miroir sain.
_current_count="$("${PSQL[@]}" "$STATS_DB_URL" -v schema="$MIRROR_SCHEMA" -At <<<"select count(*) from pg_tables where schemaname = :'schema'")"
if [ "$_next_count" -eq 0 ] || [ "$_filled_count" -eq 0 ] || [ $((_next_count * 10)) -lt $((_current_count * 9)) ]; then
  echo "✗ Miroir construit suspect : ${_next_count} tables (${_filled_count} non vides), contre ${_current_count} en place. Bascule annulée." >&2
  exit 1
fi

# --- 4. Copie dans stats, puis bascule ---
echo "→ Copie de prod_next dans la base de stats…"
# Rien de la base de travail n'est rejoué comme DDL : l'admin recrée chaque
# table depuis la liste de ses colonnes, en n'acceptant que des noms de table
# simples et des types de pg_catalog (ni contrainte, ni défaut, ni héritage,
# ni partition), puis y copie les données.
"${PSQL_BUILD[@]}" "$BUILD_DB_URL" -c "\\copy (select c.relname, a.attname, pg_catalog.format_type(a.atttypid, a.atttypmod), a.attnum from pg_catalog.pg_attribute a join pg_catalog.pg_class c on c.oid = a.attrelid join pg_catalog.pg_namespace n on n.oid = c.relnamespace where n.nspname = 'prod_next' and c.relkind = 'r' and a.attnum > 0 and not a.attisdropped order by 1, 4) to '$WORK/columns.tsv'"
# \copy n'interpole pas les variables psql : le chemin passe par -c, dans la
# même session que le reste (-c et -f s'enchaînent dans l'ordre).
"${PSQL[@]}" "$STATS_DB_URL" \
  -c "DROP SCHEMA IF EXISTS prod_next CASCADE" -c "CREATE SCHEMA prod_next" \
  -c "CREATE TEMP TABLE next_columns (tbl text, col text, typ text, ord int)" \
  -c "\\copy next_columns from '$WORK/columns.tsv'" -f - <<'SQL'
DO $$
DECLARE
  t record;
BEGIN
  IF EXISTS (SELECT FROM next_columns WHERE tbl !~ '^[a-z0-9_]+$') THEN
    RAISE EXCEPTION 'Nom de table inattendu dans prod_next';
  END IF;
  IF EXISTS (
    SELECT FROM next_columns
    WHERE to_regtype(typ) IS NULL
       OR (SELECT typnamespace FROM pg_catalog.pg_type WHERE oid = to_regtype(typ)) <> 'pg_catalog'::regnamespace
  ) THEN
    RAISE EXCEPTION 'Type hors de pg_catalog dans prod_next';
  END IF;
  FOR t IN
    SELECT tbl, string_agg(format('%I %s', col, to_regtype(typ)), ', ' ORDER BY ord) AS cols
    FROM next_columns GROUP BY tbl
  LOOP
    EXECUTE format('CREATE TABLE prod_next.%I (%s)', t.tbl, t.cols);
  END LOOP;
END $$;
SQL
cut -f1 "$WORK/columns.tsv" | sort -u | while read -r table; do
  "${PSQL_BUILD[@]}" "$BUILD_DB_URL" -c "\\copy prod_next.\"$table\" to stdout" \
    | "${PSQL[@]}" "$STATS_DB_URL" -c "\\copy prod_next.\"$table\" from stdin"
done

echo "→ Bascule…"
# Une transaction : en cas d'échec, l'ancien miroir reste en place. Les tables
# de l'ancien miroir tombent sans CASCADE : une vue posée dessus fait échouer
# la bascule plutôt que de disparaître en silence.
"${PSQL[@]}" "$STATS_DB_URL" -v roles="$READ_ROLES" -v schema="$MIRROR_SCHEMA" <<'SQL'
BEGIN;
SET LOCAL lock_timeout = '60s';
SELECT set_config('mirror.roles', :'roles', true) AS _roles \gset
SELECT set_config('mirror.schema', :'schema', true) AS _schema \gset
DO $$
DECLARE
  tbl text;
  role_name text;
  mirror text := current_setting('mirror.schema');
BEGIN
  IF to_regnamespace(quote_ident(mirror)) IS NOT NULL THEN
    EXECUTE format('ALTER SCHEMA %I RENAME TO prod_old', mirror);
  END IF;
  EXECUTE format('ALTER SCHEMA prod_next RENAME TO %I', mirror);

  FOREACH role_name IN ARRAY string_to_array(current_setting('mirror.roles'), ' ') LOOP
    EXECUTE format('GRANT USAGE ON SCHEMA %I TO %I', mirror, role_name);
    EXECUTE format('GRANT SELECT ON ALL TABLES IN SCHEMA %I TO %I', mirror, role_name);
  END LOOP;

  IF to_regnamespace('prod_old') IS NOT NULL THEN
    FOR tbl IN SELECT tablename FROM pg_tables WHERE schemaname = 'prod_old' LOOP
      EXECUTE format('DROP TABLE prod_old.%I', tbl);
    END LOOP;
    DROP SCHEMA prod_old;
  END IF;
END $$;
COMMIT;
SQL

echo "✓ Miroir ${MIRROR_SCHEMA} à jour : ${_next_count} tables."
