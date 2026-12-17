#!/usr/bin/env bash
# Contrôle du WAF de Territoires en Transitions (règles dans waf/, cf. waf/README.md), depuis
# un poste quelconque.
#
#   infra/scripts/waf-test.sh preprod|prod [IP]
#
# Sans IP, les requêtes suivent le DNS. Avec une IP, elles y sont envoyées (curl --resolve) :
# c'est ainsi qu'on teste le WAF avant la bascule DNS, par l'IP du répartiteur de l'incubateur.
# Avant la bascule, le WAF n'a pas encore de certificat pour ces domaines : ajouter
# INSECURE=1 pour ne pas le vérifier. MON_IP remplace l'IP publique du poste, sinon demandée
# à api.ipify.org.
#
# Code de sortie : nombre de contrôles en échec.
set -u

case "${1:-}" in
  preprod) hosts="preprod.territoiresentransitions.fr app.preprod.territoiresentransitions.fr" ;;
  prod) hosts="www.territoiresentransitions.fr territoiresentransitions.fr app.territoiresentransitions.fr rencontres.territoiresentransitions.fr" ;;
  *) echo "usage : $0 preprod|prod [IP]" >&2; exit 64 ;;
esac
ip="${2:-}"
moi="${MON_IP:-$(curl -4 -s --max-time 5 https://api.ipify.org)}"
echecs=0

# Statut HTTP d'une requête vers https://<host><chemin>, options curl en plus. 000 si le
# transfert échoue, même après un statut reçu (corps interrompu).
statut() {
  local host="$1" chemin="$2" s; shift 2
  local opts=(-s -o /dev/null -w '%{http_code}' --max-time 15)
  [ -n "$ip" ] && opts+=(--resolve "$host:443:$ip")
  [ "${INSECURE:-0}" = 1 ] && opts+=(-k)
  s=$(curl "${opts[@]}" "$@" "https://$host$chemin") || s=000
  echo "$s"
}

# Corps de la réponse, pour /__waf/ip. Vide si le transfert échoue.
corps() {
  local host="$1" chemin="$2" b; shift 2
  local opts=(-4 -s --max-time 15)
  [ -n "$ip" ] && opts+=(--resolve "$host:443:$ip")
  [ "${INSECURE:-0}" = 1 ] && opts+=(-k)
  b=$(curl "${opts[@]}" "$@" "https://$host$chemin") && echo "$b"
}

ok() { printf '  ok    %s\n' "$1"; }
ko() { printf '  ÉCHEC %s\n' "$1"; echecs=$((echecs + 1)); }

for h in $hosts; do
  echo "$h"

  s=$(statut "$h" /__waf/healthz)
  [ "$s" = 200 ] && ok "le WAF répond (/__waf/healthz : $s)" || ko "/__waf/healthz : $s, 200 attendu (000 : injoignable ou certificat refusé)"

  s=$(statut "$h" /)
  case "$s" in
    2??|3??) ok "page d'accueil : $s" ;;
    *) ko "page d'accueil : $s, 2xx ou 3xx attendu (403 : faux positif, 421 : host absent de l'inventaire, 502 : origine injoignable)" ;;
  esac

  # Attaque XSS évidente : la CRS la bloque (règle 941100).
  s=$(statut "$h" '/?q=%3Cscript%3Ealert(1)%3C%2Fscript%3E')
  [ "$s" = 403 ] && ok "attaque XSS bloquée : $s" || ko "attaque XSS : $s, 403 attendu (WAF en détection ou absent)"

  # Le WAF ignore un X-Forwarded-For forgé et garde l'IP de l'appelant.
  vu=$(corps "$h" /__waf/ip -H 'X-Forwarded-For: 203.0.113.7')
  if [ -n "$moi" ] && [ "$vu" = "$moi" ]; then ok "IP vue par le WAF : $vu"; else ko "/__waf/ip : « $vu », l'IP de ce poste (« $moi ») attendue"; fi

  # Cookie PostHog d'un visiteur qui a accepté les cookies : exclu de la CRS (after.conf).
  s=$(statut "$h" / -H 'Cookie: ph_phc_test_posthog=%7B%22%24initial_person_info%22%3A%7B%22r%22%3A%22%24direct%22%7D%7D')
  case "$s" in
    2??|3??) ok "cookie PostHog admis : $s" ;;
    403) ko "cookie PostHog : 403, l'exclusion d'after.conf ne s'applique pas" ;;
    *) ko "cookie PostHog : $s, 2xx ou 3xx attendu" ;;
  esac

  # Server Action appelée en JavaScript : corps text/plain admis avec Next-Action
  # (before.conf). L'action est fictive : l'app répond une erreur, mais pas le WAF.
  s=$(statut "$h" / -X POST -H 'Next-Action: 0000000000000000000000000000000000000000' -H 'Content-Type: text/plain;charset=UTF-8' --data '[]')
  case "$s" in
    000|421|502|503|504) ko "Server Action en text/plain : $s, pas de réponse de l'app" ;;
    429) ko "Server Action en text/plain : 429, limite de débit du WAF atteinte" ;;
    403) ko "Server Action en text/plain : 403, la règle 31001 de before.conf ne s'applique pas" ;;
    *) ok "Server Action en text/plain admise : $s" ;;
  esac
done

echo
[ "$echecs" = 0 ] && echo "Tous les contrôles passent." || echo "$echecs contrôle(s) en échec."
exit "$echecs"
