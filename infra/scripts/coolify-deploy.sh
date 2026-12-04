#!/usr/bin/env bash
# Déploie une version d'image d'une application Coolify et attend l'issue.
#
# Remplace `koyeb services update` dans la CD. Utilisable aussi à la main.
# L'application est retrouvée par le marqueur (tet-app=<APP_ID>) posé par
# infra/coolify/applications.tf : la CD n'a besoin d'aucun UUID.
#
# C'est la CD qui possède la version : elle pose le tag par PATCH puis
# déclenche le déploiement. Terraform n'y touche qu'à la création. Le paramètre
# docker_tag de POST /deploy ne sert pas ici : Coolify ne l'honore que pour les
# déploiements de preview (avec pull_request_id).
#
# Variables attendues :
#   COOLIFY_ENDPOINT   URL de base (…/api/v1)
#   COOLIFY_TOKEN      token Bearer. En CI : un token « write » + « deploy »
#                      (le PATCH du tag exige write), jamais « root ». Avec
#                      RESET_PREVIEW, « delete » aussi (DELETE de la preview)
#   APP_ID             ex. preprod/app
#   IMAGE_TAG          (optionnel) tag de l'image à déployer, ex. le short SHA
#                      du commit, ou sha256-<hex> pour un digest, que Coolify
#                      déploie en image@sha256:<hex> (cf. cd-prod.yml). Sans
#                      lui, redéploie la configuration en place : la tête de
#                      branche pour une application Git
#                      (git-applications.tf)
#   PR_ID, COMMIT      (optionnel, ensemble) déploie la preview de la PR PR_ID
#                      au commit COMMIT, et la crée au besoin
#                      (preview-deploy.yml). IMAGE_TAG est alors ignoré : le
#                      compose tire ses images du commit déployé
#   RESET_PREVIEW      (optionnel, avec PR_ID) true : supprime d'abord la
#                      preview, volumes compris, pour repartir d'une base
#                      neuve (changement de base, preview-deploy.yml). Une
#                      fois la preview supprimée, écrit reset=done dans
#                      GITHUB_OUTPUT
#   DEPLOY_TIMEOUT     (optionnel) secondes d'attente max, défaut 900
#
# Code de sortie non nul si le déploiement échoue, est annulé ou dépasse le
# délai : le job de CD échoue avec lui.
set -euo pipefail

: "${COOLIFY_ENDPOINT:?COOLIFY_ENDPOINT non défini (ex: https://.../api/v1)}"
: "${COOLIFY_TOKEN:?COOLIFY_TOKEN non défini}"
: "${APP_ID:?APP_ID non défini (ex: preprod/app)}"
# Défini mais vide : la CD n'a pas su calculer le tag. Échouer plutôt que
# redéployer la version en place.
if [ "${IMAGE_TAG-unset}" = "" ]; then
  echo "✗ IMAGE_TAG est vide." >&2
  exit 1
fi

case "$-" in *x*)
  echo "✗ Refus de tourner en mode trace (set -x) : le token apparaîtrait dans les logs." >&2
  exit 1
  ;;
esac

_timeout="${DEPLOY_TIMEOUT:-900}"
_marker="(tet-app=${APP_ID})"

umask 077
_tmp="$(mktemp -d)"
trap 'rm -rf "$_tmp"' EXIT
printf 'Authorization: Bearer %s\nAccept: application/json\n' "$COOLIFY_TOKEN" >"$_tmp/headers"

api() { # api <méthode> <chemin> [fichier corps]
  local _args=(-sS --max-time 30 -o "$_tmp/body" -w '%{http_code}' -X "$1" -H "@$_tmp/headers")
  [ -n "${3:-}" ] && _args+=(-H "Content-Type: application/json" --data-binary "@$3")
  local _code
  # Code de sortie vérifié : un curl expiré (28) a pu écrire un code HTTP.
  _code="$(curl "${_args[@]}" "${COOLIFY_ENDPOINT}$2")" || _code=000
  echo "$_code" >"$_tmp/code" # lu après un appel en sous-shell
  if [ "${_code:0:1}" != "2" ]; then
    echo "✗ $1 $2 → HTTP ${_code}" >&2
    jq -r '.message // empty' "$_tmp/body" >&2 2>/dev/null || cat "$_tmp/body" >&2
    exit 1
  fi
  cat "$_tmp/body"
}

# Après un PATCH du tag sans déploiement abouti, remet le tag d'avant : sinon
# Coolify afficherait une version qui ne tourne pas, que cd-prod lit pour la
# promouvoir. Seulement si le tag est encore le nôtre : un déploiement
# concurrent a pu le changer entre-temps, et on écraserait sa version.
# ponytail: relecture puis PATCH, pas atomique (fenêtre de quelques ms).
# Chaque appel tourne en sous-shell : un échec de l'API (qui fait exit) ne doit
# pas couper la remise en place. Trois essais, puis une erreur explicite.
restore_previous_tag() {
  [ -n "${IMAGE_TAG:-}" ] && [ -n "$_previous_tag" ] || return 0
  local _try _current_tag
  for _try in 1 2 3; do
    _current_tag="$( (api GET "/applications/${app_uuid}") | jq -r '.docker_registry_image_tag // empty')" || _current_tag=""
    if [ -n "$_current_tag" ] && [ "$_current_tag" != "$IMAGE_TAG" ]; then
      return 0
    fi
    if [ "$_current_tag" = "$IMAGE_TAG" ]; then
      jq -n --arg tag "$_previous_tag" '{docker_registry_image_tag: $tag}' >"$_tmp/tag.json"
      if (api PATCH "/applications/${app_uuid}" "$_tmp/tag.json") >/dev/null; then
        echo "  tag remis à ${_previous_tag}"
        return 0
      fi
    fi
    sleep 5
  done
  echo "✗ Tag de ${APP_ID} non remis à ${_previous_tag} : il désigne ${IMAGE_TAG}, qui ne tourne pas. Ne pas promouvoir en prod avant un déploiement réussi de ${APP_ID}." >&2
}

read -r app_uuid _previous_tag < <(api GET /applications | jq -r --arg m "$_marker" \
  '[.[] | select((.description // "") | contains($m))] | first
   | "\(.uuid // "") \(.docker_registry_image_tag // "")"') || true
if [ -z "$app_uuid" ]; then
  echo "✗ Aucune application ne porte ${_marker}. Est-elle déclarée dans infra/coolify ?" >&2
  exit 1
fi

preview_status() { # code HTTP de GET de la preview PR_ID (200, 404…), 000 si curl échoue
  local _code
  _code="$(curl -sS --max-time 30 -o /dev/null -w '%{http_code}' -H "@$_tmp/headers" \
    "${COOLIFY_ENDPOINT}/applications/${app_uuid}/previews/${PR_ID}")" || _code=000
  echo "$_code"
}

preview_volumes() { # nombre de volumes de la preview PR_ID connus de Coolify
  api GET "/applications/${app_uuid}/storages" \
    | jq --arg s "-pr-${PR_ID}" '[.persistent_storages[]? | select(.name | endswith($s))] | length'
}

if [ -n "${PR_ID:-}" ]; then
  : "${COMMIT:?COMMIT requis avec PR_ID}"
  _version="PR #${PR_ID} au commit ${COMMIT}"
  _status=404
  [ "${RESET_PREVIEW:-}" = true ] && _status="$(preview_status)" || true
  if [ "$_status" != 200 ] && [ "$_status" != 404 ]; then
    echo "✗ État de la preview de la PR #${PR_ID} inconnu (HTTP ${_status}) : pas de déploiement." >&2
    exit 1
  fi
  if [ "$_status" = 200 ]; then
    echo "→ Suppression de la preview de la PR #${PR_ID} (volumes compris)…"
    api DELETE "/applications/${app_uuid}/previews/${PR_ID}" >/dev/null
  fi
  # Suppression mise en file. La preview répond 404 dès le DELETE
  # (suppression logique), bien avant la fin du job : on attend que Coolify
  # ait oublié ses volumes, ce qu'il fait juste après leur docker volume rm
  # (ApplicationPreview::forceDeleting, Coolify 4.7.10). Sans quoi le
  # déploiement suivant retrouverait la base, ou serait annulé par le job.
  # Aussi sur un 404 d'emblée : une tentative précédente a pu lancer le DELETE
  # sans voir la fin du nettoyage. Preview jamais créée : passe tout de suite.
  if [ "${RESET_PREVIEW:-}" = true ]; then
    _start="$(date +%s)"
    until [ "$(preview_status)" = 404 ] && [ "$(preview_volumes)" = 0 ]; do
      if [ $(($(date +%s) - _start)) -ge 300 ]; then
        echo "✗ La preview de la PR #${PR_ID} n'est pas supprimée après 300 s." >&2
        exit 1
      fi
      sleep 5
    done
    echo "  preview supprimée"
  fi
  # Volume parti ou jamais créé : preview-deploy.yml peut retenir la nouvelle
  # base, même si le déploiement échoue ensuite.
  if [ "${RESET_PREVIEW:-}" = true ] && [ -n "${GITHUB_OUTPUT:-}" ]; then
    echo "reset=done" >>"$GITHUB_OUTPUT"
  fi
  echo "→ Déploiement de ${APP_ID} (uuid=${app_uuid}) : ${_version}…"
  # Crée la preview au besoin et fixe son commit : droit write.
  jq -n --argjson pr "$PR_ID" --arg commit "$COMMIT" \
    '{pull_request_id: $pr, commit: $commit, git_type: "github"}' >"$_tmp/preview.json"
  deployment_uuid="$(api POST "/applications/${app_uuid}/previews" "$_tmp/preview.json" \
    | jq -r '.deployment_uuid // empty')" || deployment_uuid=""
  if [ -z "$deployment_uuid" ]; then
    echo "✗ Coolify n'a mis aucun déploiement en file." >&2
    exit 1
  fi
else
  _version="${IMAGE_TAG:-configuration en place}"
  echo "→ Déploiement de ${APP_ID} (uuid=${app_uuid}) : ${_version}…"
  if [ -n "${IMAGE_TAG:-}" ]; then
    jq -n --arg tag "$IMAGE_TAG" '{docker_registry_image_tag: $tag}' >"$_tmp/tag.json"
    api PATCH "/applications/${app_uuid}" "$_tmp/tag.json" >/dev/null
  fi
  deployment_uuid="$(api POST "/deploy?uuid=${app_uuid}&force=false" \
    | jq -r '.deployments[0].deployment_uuid // empty')" || deployment_uuid=""
  if [ -z "$deployment_uuid" ] && [ "$(cat "$_tmp/code")" = 000 ]; then
    # POST sans réponse : Coolify a pu mettre le déploiement en file. Remettre
    # l'ancien tag afficherait une version qui ne tourne peut-être plus.
    echo "✗ POST /deploy sans réponse : déploiement de ${IMAGE_TAG:-la configuration} indéterminé, tag laissé en place. Vérifier dans Coolify → ${APP_ID} → Deployments." >&2
    exit 1
  fi
  if [ -z "$deployment_uuid" ]; then
    restore_previous_tag
    echo "✗ Coolify n'a mis aucun déploiement en file." >&2
    exit 1
  fi
fi
echo "  déploiement ${deployment_uuid} en file"

_start="$(date +%s)"
_last=""
while :; do
  status="$(api GET "/deployments/${deployment_uuid}" | jq -r '.status // empty')"
  [ "$status" != "$_last" ] && echo "  statut : ${status}" && _last="$status"
  case "$status" in
  finished)
    echo "✓ ${APP_ID} déployée : ${_version}."
    exit 0
    ;;
  failed | cancelled-by-user | cancelled)
    echo "✗ Déploiement ${status}. Logs : Coolify → ${APP_ID} → Deployments → ${deployment_uuid}" >&2
    [ -z "${PR_ID:-}" ] && restore_previous_tag
    exit 1
    ;;
  esac
  if [ $(($(date +%s) - _start)) -ge "$_timeout" ]; then
    echo "✗ Délai de ${_timeout}s dépassé (statut : ${status})." >&2
    exit 1
  fi
  sleep 10
done
