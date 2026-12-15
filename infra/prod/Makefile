# Cibles utilitaires pour la stack prod (à lancer depuis infra/prod).

.DEFAULT_GOAL := help
.PHONY: help restore-prod-db team-access cockpit-rules

help:
	@echo "Cibles disponibles :"
	@echo "  restore-prod-db d=<dump> [list=true]"
	@echo "                        Bascule : remplace la base prod Scaleway par un dump complet"
	@echo "                        de Supabase Cloud, sans anonymisation. list=true : tri du"
	@echo "                        dump seulement. Runbook : infra/RUNBOOKS.md « Restauration complète de la base et bascule »."
	@echo "  team-access           Droits des utilisateurs personnels (pg_personal_users) :"
	@echo "                        lecture et écriture sur les données. À lancer après l'apply"
	@echo "                        qui les crée et après une migration qui ajoute une table, une"
	@echo "                        colonne, ou active la RLS sur une table existante."
	@echo "  cockpit-rules         Pousse les règles d'alerte de ../observability/rules"
	@echo "                        dans le Cockpit du projet tet-prod (API Mimir)."
	@echo ""
	@echo "Prérequis : psql et pg_restore 15+, terraform output disponible,"
	@echo "et tunnel SSH vers la base (cf. infra/RUNBOOKS.md) : PGHOST/PGPORT locaux."

# Export plutôt qu'interpolation shell : d peut contenir des espaces.
restore-prod-db: export DUMP = $(d)
restore-prod-db: export LIST_ONLY = $(if $(list),true,false)
restore-prod-db: export TARGET = prod
restore-prod-db:
	@test -n "$(d)" || { echo "Usage : make restore-prod-db d=backup-AAAA-MM-JJ.dump [list=true]"; exit 1; }
	@../scripts/restore-db.sh

# Utilisateurs personnels : cf. ../scripts/team-access.sh.
team-access: export TARGET = prod
team-access:
	@../scripts/team-access.sh

# Règles d'alerte : cf. ../scripts/cockpit-rules.sh.
cockpit-rules:
	@../scripts/cockpit-rules.sh
