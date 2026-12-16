#!/bin/bash
# Seuls les livrables d'une release complète vont en préprod. Le marqueur
# d'import et le rapport d'exécution ne sont pas des livrables.
snbc3_bucket=trajectoires-snbc3

snbc3_content_type() {
    case "$1" in
        manifest.json) echo application/json ;;
        standalone.xlsx) echo application/vnd.openxmlformats-officedocument.spreadsheetml.sheet ;;
        methodologie.pdf) echo application/pdf ;;
        *) echo "Fichier hors release SNBC3." >&2; return 1 ;;
    esac
}

export_snbc3() (
    local dir="$1" name object_version etag path
    "${PSQL[@]}" -At -F ' ' > "$dir/selection" <<'SQL'
-- L'import écrit le marqueur avant de changer les valeurs, le manifeste en dernier.
-- Même contrôle que Snbc3ReleaseStorageService, y compris sans importId.
CREATE TEMP VIEW snbc3 AS
SELECT name, version, user_metadata AS info, trim(both '"' from metadata->>'eTag') AS etag
FROM storage.objects WHERE bucket_id = 'trajectoires-snbc3';
DO $$
BEGIN
    IF EXISTS (
        SELECT FROM snbc3 p LEFT JOIN snbc3 m ON m.name = 'manifest.json'
        WHERE p.name = 'pending-release.json' AND (
            m.name IS NULL OR (p.info->>'importId' IS NOT NULL AND
                p.info->>'importId' IS DISTINCT FROM m.info->>'importId')
            OR p.info->>'commit' IS DISTINCT FROM m.info->>'commit'
            OR p.info->>'version' IS DISTINCT FROM m.info->>'version')
    ) THEN
        RAISE EXCEPTION 'Import SNBC3 inachevé';
    END IF;
END $$;
DELETE FROM storage.objects WHERE bucket_id = 'trajectoires-snbc3'
  AND name NOT IN ('manifest.json', 'standalone.xlsx', 'methodologie.pdf');
DO $$
BEGIN
    IF EXISTS (SELECT FROM snbc3) OR EXISTS (
        SELECT FROM public.indicateur_source_metadonnee WHERE source_id = 'snbc3'
    ) THEN
        IF (SELECT count(*) FROM snbc3) <> 3 OR NOT EXISTS (
            SELECT FROM storage.buckets WHERE id = 'trajectoires-snbc3' AND NOT public
        ) THEN
            RAISE EXCEPTION 'Release SNBC3 incomplète ou bucket public';
        END IF;
    END IF;
END $$;
SELECT name, version, etag FROM snbc3 ORDER BY name;
SQL
    while read -r name object_version etag; do
        snbc3_content_type "$name" > /dev/null
        path=$(storage_object_path "$snbc3_bucket" "$name" "$object_version")
        download_storage_object "$path" "$etag" "$dir/$name"
        pack_storage_object "$name" "$object_version" "$dir/$name"
    done < "$dir/selection" > "$dir/preprod.tsv"
    [[ -s "$dir/selection" ]] || exit 0

    # L'ETag lie chaque fichier au dump. Le manifeste relie les trois fichiers
    # au même import, même si deux releases utilisent le même numéro de version.
    "${PSQL[@]}" -v manifest="$(cat "$dir/manifest.json")" \
        -v xlsx="$(sha256sum "$dir/standalone.xlsx" | cut -d' ' -f1)" \
        -v pdf="$(sha256sum "$dir/methodologie.pdf" | cut -d' ' -f1)" <<'SQL'
WITH release AS (SELECT :'manifest'::jsonb AS data),
files AS (SELECT entry->>'nom' AS name, entry->>'sha256' AS sha
          FROM release, jsonb_array_elements(data->'fichiers') entry)
SELECT count(*) = 3 AS valid
FROM storage.objects o, release
WHERE o.bucket_id = 'trajectoires-snbc3'
  AND o.user_metadata->>'version' = data->>'version'
  AND o.user_metadata->>'commit' = data->'code'->>'commit'
  AND (o.user_metadata->>'parquetSha256' IS NULL OR o.user_metadata->>'parquetSha256' =
      (SELECT sha FROM files WHERE name = 'resultats_territorialises.parquet'))
  AND (o.name = 'manifest.json' OR EXISTS (
      SELECT FROM files WHERE name = o.user_metadata->>'name'
        AND sha = CASE o.name WHEN 'standalone.xlsx' THEN :'xlsx' ELSE :'pdf' END))
\gset
\if :valid
UPDATE storage.objects SET owner = NULL, owner_id = NULL,
    user_metadata = (SELECT jsonb_object_agg(key, value) FROM jsonb_each(user_metadata)
        WHERE key IN ('name','version','commit','parquetSha256','importId'))
WHERE bucket_id = 'trajectoires-snbc3';
\else
DO $$ BEGIN RAISE EXCEPTION 'Manifeste SNBC3 incompatible avec la release'; END $$;
\endif
SQL
)

discard_snbc3() {
    "${PSQL[@]}" -c "DELETE FROM storage.objects WHERE bucket_id = 'trajectoires-snbc3'"
}

restore_snbc3() (
    local dir="$1" name object_version content mime_type path
    while IFS=$'\t' read -r name object_version content; do
        mime_type=$(snbc3_content_type "$name")
        path=$(storage_object_path "$snbc3_bucket" "$name" "$object_version")
        printf %s "$content" | base64 -d > "$dir/$name"
        restore_storage_object "$path" "$dir/$name" "$mime_type"
        printf '%s\t%s\t%s\t%s\n' "$snbc3_bucket" "$name" "$object_version" \
            "$(md5sum "$dir/$name" | cut -d' ' -f1)"
    done < "$dir/preprod.tsv" > "$dir/verified.tsv"
)
