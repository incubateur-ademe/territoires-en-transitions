#!/bin/bash
# Seuls les périmètres déclarés ici peuvent joindre des données privées.
# Ni le dump, ni la liste des buckets, ni l'environnement ne choisissent le code exécuté.
readonly STORAGE_SCOPES=(snbc3)
storage_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
for scope in "${STORAGE_SCOPES[@]}"; do
    # Les scripts des périmètres sont vérifiés séparément par ShellCheck.
    # shellcheck source=/dev/null
    source "$storage_dir/$scope.sh"
done

storage_s3() {
    AWS_CONFIG_FILE="$SCRIPT_DIR/aws-config" \
    AWS_ACCESS_KEY_ID="${STORAGE_FILES_ACCESS_KEY_ID:?}" \
    AWS_SECRET_ACCESS_KEY="${STORAGE_FILES_SECRET_ACCESS_KEY:?}" \
    aws s3api "$@" --endpoint-url https://s3.fr-par.scw.cloud --region fr-par
}

# Le périmètre fournit un chemin relatif sous son bucket. Le dernier segment
# est la version physique Storage, distincte de toute version métier.
storage_object_path() {
    local bucket="$1" name="$2" version="$3"
    if ! [[ "$bucket" =~ ^[a-z0-9-]+$ && "$name" =~ ^[a-zA-Z0-9._/-]+$ &&
            "/$name/" != *//* && "/$name/" != */./* && "/$name/" != */../* &&
            "$version" =~ ^[0-9a-f-]{36}$ ]]; then
        echo "Chemin Storage invalide." >&2
        return 1
    fi
    printf '%s/%s/%s\n' "$bucket" "$name" "$version"
}

download_storage_object() {
    local path="$1" etag="$2" file="$3" remote_etag
    # L'ETag d'un upload multipart dépend du découpage du fichier.
    remote_etag=$(storage_s3 get-object --bucket tet-prod-storage --key "tet-prod/$path" \
        "$file" --query ETag --output text)
    if [[ -z "$etag" || ( "$remote_etag" != "$etag" && "$remote_etag" != "\"$etag\"" ) ]]; then
        echo "ETag S3 différent de celui du dump." >&2
        return 1
    fi
}

# Un enregistrement par fichier. Le périmètre contrôle son identifiant à la
# lecture et reconstruit le chemin de destination sans faire confiance au dump.
pack_storage_object() {
    printf '%s\t%s\t%s\t' "$1" "$2" "$3"
    base64 -w 0 < "$4"
    echo
}

restore_storage_object() {
    local key="tet-preprod/$1" file="$2" mime_type="$3" dir
    dir=$(dirname "$file")
    # Seul NoSuchKey permet de créer le fichier. Une relance relit l'objet existant.
    if ! storage_s3 get-object --bucket tet-preprod-storage --key "$key" \
        "$dir/check" > /dev/null 2>"$dir/error"; then
        grep -q '(NoSuchKey)' "$dir/error" || { cat "$dir/error" >&2; return 1; }
        storage_s3 put-object --bucket tet-preprod-storage --key "$key" \
            --body "$file" --content-type "$mime_type" > /dev/null
        storage_s3 get-object --bucket tet-preprod-storage --key "$key" "$dir/check" > /dev/null
    fi
    cmp -s "$file" "$dir/check" || {
        echo "Le fichier relu en préprod diffère de la publication de prod." >&2
        return 1
    }
}

export_storage_scope() (
    set -euo pipefail
    local scope="$1" dir="$2/$1"
    mkdir "$dir"
    "export_$scope" "$dir"
    # La préprod seule peut déchiffrer les publications de ce périmètre.
    openssl cms -encrypt -binary -aes-256-gcm -outform DER -in "$dir/preprod.tsv" \
        -recip <(printf '%s\n' "${STORAGE_FILES_RECIPIENT_CERT:?}") -keyopt rsa_padding_mode:oaep \
        -out "$dir/preprod.cms"
    "${PSQL[@]}" -c "CREATE TABLE anon_export.$scope (encrypted text)"
    base64 -w 0 < "$dir/preprod.cms" |
        "${PSQL[@]}" -c "COPY anon_export.$scope FROM STDIN"
)

discard_storage_scope() {
    local scope="$1"
    "discard_$scope"
    "${PSQL[@]}" -c "DROP TABLE IF EXISTS anon_export.$scope"
}

read_storage_attachment() {
    # Extraire une seule ligne de données sans exécuter le SQL de l'archive.
    pg_restore --data-only -n anon_export -t "$2" -f - "$1" |
        awk -v table="anon_export.$2" '
            $1 == "COPY" && $2 == table {copying=1; next}
            copying && $0 == "\\." {copying=0; next}
            copying {print; rows++}
            END {if (copying || rows != 1) exit 1}' || {
                echo "Pièce jointe Storage absente ou illisible ($2)." >&2
                return 1
            }
}

restore_storage_files() (
    set -euo pipefail
    local dump="$1" work scope
    local -a scope_sql=()
    work=$(mktemp -d)
    trap 'rm -rf "$work"' EXIT
    for scope in "${STORAGE_SCOPES[@]}"; do
        mkdir "$work/$scope"
        read_storage_attachment "$dump" "$scope" | base64 -d |
            openssl cms -decrypt -binary -inform DER \
                -inkey <(printf '%s\n' "${STORAGE_FILES_PRIVATE_KEY:?}") -out "$work/$scope/preprod.tsv"
        scope_sql+=(-f "$storage_dir/$scope.sql")
    done
    for scope in "${STORAGE_SCOPES[@]}"; do
        "restore_$scope" "$work/$scope"
    done

    # Les scripts des périmètres lisent leurs fichiers vérifiés par \copy
    # depuis le répertoire privé. Un seul remplacement des tables Storage.
    pg_restore --no-owner --no-acl --data-only -n storage -t buckets -t objects \
        -f "$work/storage.sql" "$dump"
    cd "$work"
    "${PSQL[@]}" -d "$TO_DB_URL" -1 \
        -c 'CREATE TEMP TABLE restored_buckets (
            bucket_id text PRIMARY KEY
        ) ON COMMIT DROP;
        CREATE TEMP TABLE verified_storage (
            bucket_id text REFERENCES restored_buckets, name text, storage_version text NOT NULL,
            etag text NOT NULL, PRIMARY KEY (bucket_id, name)
        ) ON COMMIT DROP' \
        "${scope_sql[@]}" -f "$storage_dir/restore.sql"
)
