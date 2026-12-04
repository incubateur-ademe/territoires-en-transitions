#!/bin/sh
# Lance une tâche de data_layer/backup avec les scripts de main, récupérés à
# chaque exécution : ils suivent le schéma (restore-config.yml, clean_data.sql)
# sans redéployer l'image. Appelé par les tâches planifiées Coolify
# (infra/coolify/db-backup.tf), ou à la main :
#
#   docker exec <conteneur> tet-db-backup restore 2026-12-01
#
#   backup          (prod) dump de la prod vers le bucket, rétention, puis
#                   export anonymisé du dump de la veille (anon-export.sh),
#                   celui que la preprod vient de restaurer : source de
#                   prod_anon et des previews. L'export tourne même si le
#                   backup échoue.
#   restore [arg]   (preprod) restauration ; arg comme restore.sh, défaut :
#                   le dump de la veille (UTC)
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
  # La veille au lancement, celle de la preprod, même si le backup passe minuit.
  dump="/tmp/backups/backup-$(date -u -d yesterday +%Y-%m-%d).dump"
  status=0
  { bash backup.sh && bash cleanup.sh; } || { status=1; echo "✗ Backup ou rétention en échec" >&2; }
  mkdir -p /tmp/backups
  if AWS_CONFIG_FILE="$PWD/aws-config" \
    AWS_ACCESS_KEY_ID="$BACKUP_AWS_ACCESS_KEY_ID" AWS_SECRET_ACCESS_KEY="$BACKUP_AWS_SECRET_ACCESS_KEY" \
    aws s3 cp "s3://$BACKUP_BUCKET/$(basename "$dump")" "$dump" \
    --endpoint-url "$BACKUP_ENDPOINT_URL" --region "$BACKUP_REGION" --only-show-errors; then
    bash anon-export.sh "$dump" || { status=1; echo "✗ Export anonymisé en échec" >&2; }
  else
    status=1
    echo "✗ Dump de la veille introuvable : pas d'export anonymisé" >&2
  fi
  exit "$status"
  ;;
restore)
  : "${RESTORE_ENCRYPTED_PASSWORD:?RESTORE_ENCRYPTED_PASSWORD requis : pas de copie sans anonymisation des mots de passe}"
  bash restore.sh "${2:-$(date -u -d yesterday +%Y-%m-%d)}"
  ;;
*)
  echo "Usage : tet-db-backup backup | restore [YYYY-MM-DD|latest]" >&2
  exit 2
  ;;
esac
