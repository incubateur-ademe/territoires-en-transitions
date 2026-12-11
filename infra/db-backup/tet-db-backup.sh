#!/bin/sh
# Lance une tâche de data_layer/backup avec les scripts de main, récupérés à
# chaque exécution : ils suivent le schéma (restore-config.yml, clean_data.sql)
# sans redéployer l'image. Appelé par les tâches planifiées Coolify
# (infra/coolify/db-backup.tf), ou à la main :
#
#   docker exec <conteneur> tet-db-backup restore
#
#   backup          (prod) dump de la prod vers le bucket, rétention, puis
#                   export anonymisé de ce dump (anon-export.sh) : source de
#                   la preprod, de prod_anon et des previews. Sans dump, pas
#                   d'export : le bucket garde celui de la veille, que ses
#                   lecteurs restaurent à nouveau.
#   restore         (preprod) restauration de cet export, comme les previews
set -eu

repository="https://github.com/incubateur-ademe/territoires-en-transitions.git"
# Une exécution à la fois : toutes partagent /tmp/backups, que la première à
# finir viderait sous les pieds de l'autre (tâche planifiée et docker exec).
exec 9>/tmp/tet-db-backup.lock
flock -n 9 || { echo "✗ tet-db-backup tourne déjà dans ce conteneur" >&2; exit 1; }

work="$(mktemp -d)"
# backup.sh et restore.sh écrivent dans /tmp/backups : à vider, le conteneur
# n'est pas jetable comme un runner.
trap 'rm -rf "$work" /tmp/backups' EXIT

git clone --quiet --depth 1 --filter=blob:none --sparse "$repository" "$work"
git -C "$work" sparse-checkout set data_layer/backup
echo "data_layer/backup à $(git -C "$work" rev-parse --short HEAD)"
cd "$work/data_layer/backup"

case "${1:-}" in
backup)
  # L'export se fait ici, sur le serveur de la prod, et non sur celui de la
  # preprod : le tier data et GitHub restaurent ce fichier, ils ne doivent
  # dépendre que d'un tier au moins aussi sûr qu'eux.
  : "${RESTORE_ENCRYPTED_PASSWORD:?RESTORE_ENCRYPTED_PASSWORD requis : pas de copie sans anonymisation des mots de passe}"
  # Le fichier que backup.sh écrit (même date, lue juste avant lui), encore sur
  # le disque : rien à retélécharger.
  dump="/tmp/backups/backup-$(date -u +%Y-%m-%d).dump"
  bash backup.sh || { echo "✗ Backup en échec : pas d'export anonymisé" >&2; exit 1; }
  status=0
  bash cleanup.sh || { status=1; echo "✗ Rétention en échec" >&2; }
  bash anon-export.sh "$dump" || { status=1; echo "✗ Export anonymisé en échec" >&2; }
  exit "$status"
  ;;
restore)
  # Plus de date : l'ancienne commande `restore 2026-12-01` restaurerait sans
  # le dire le dernier export.
  [ "$#" -eq 1 ] || { echo "✗ restore ne prend pas de date : la preprod restaure le dernier export. Une autre date : restore.sh <date> depuis un poste d'opérateur." >&2; exit 2; }
  # L'export est déjà passé par clean_data.sql ; restore.sh le rejoue
  # (idempotent) et exige donc le hash.
  : "${RESTORE_ENCRYPTED_PASSWORD:?RESTORE_ENCRYPTED_PASSWORD requis : pas de copie sans anonymisation des mots de passe}"
  dump=/tmp/backups/prod-anon.dump
  mkdir -p /tmp/backups
  AWS_CONFIG_FILE="$PWD/aws-config" \
    AWS_ACCESS_KEY_ID="$PROD_ANON_AWS_ACCESS_KEY_ID" AWS_SECRET_ACCESS_KEY="$PROD_ANON_AWS_SECRET_ACCESS_KEY" \
    aws s3 cp "s3://$PROD_ANON_BUCKET/prod-anon.dump" "$dump" \
    --endpoint-url "$PROD_ANON_ENDPOINT_URL" --region "$PROD_ANON_REGION" --only-show-errors
  bash restore.sh "$dump"
  ;;
*)
  echo "Usage : tet-db-backup backup | restore" >&2
  exit 2
  ;;
esac
