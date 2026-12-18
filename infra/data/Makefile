# Cibles utilitaires pour le tier data (base de stats).
# Toutes les commandes s'exécutent depuis ce dossier (infra/data/).

SHELL := /bin/bash
.SHELLFLAGS := -eu -o pipefail -c

.DEFAULT_GOAL := help
.PHONY: help stats-writer-access

help:
	@echo "Cibles disponibles :"
	@echo "  stats-writer-access   Droits de stats_writer sur la base stats : CREATE sur public,"
	@echo "                        propriété des tables que les scripts recréent, SELECT des"
	@echo "                        lecteurs sur les tables recréées (stats-writer-access.sql)."
	@echo "                        À rejouer après une restauration de la base."
	@echo ""
	@echo "Prérequis : psql installé (brew install libpq), terraform output disponible,"
	@echo "et VPN des opérateurs monté (wg-quick up tet)."

# En tet_admin, sur l'endpoint privé. Paramètres libpq par l'environnement (le
# mot de passe hors de la ligne de commande), TLS vérifié par la CA de la RDB
# (verify-ca : l'IP privée est absente du certificat), comme team-access.sh.
stats-writer-access:
	@command -v psql >/dev/null 2>&1 || { echo "Erreur : psql introuvable (brew install libpq)."; exit 1; }
	@umask 077; ca=$$(mktemp); trap 'rm -f "$$ca"' EXIT; \
	terraform output -raw pg_tls_ca >"$$ca"; \
	export PGHOST=$$(terraform output -raw pg_private_endpoint_ip); \
	export PGPORT=$$(terraform output -raw pg_private_endpoint_port); \
	export PGDATABASE=$$(terraform output -raw pg_database_name); \
	export PGUSER=$$(terraform output -raw pg_admin_user); \
	export PGPASSWORD=$$(terraform output -raw pg_admin_password); \
	export PGSSLROOTCERT="$$ca" PGSSLMODE=verify-ca PGCONNECT_TIMEOUT=10; \
	echo "→ stats ($$PGHOST:$$PGPORT) en $$PGUSER"; \
	psql -X -w -q -At -f stats-writer-access.sql
