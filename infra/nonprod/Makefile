# Cibles utilitaires pour le tier nonprod (environnement preprod).
# Toutes les commandes s'exécutent depuis ce dossier (infra/nonprod/).

SHELL := /bin/bash
.SHELLFLAGS := -eu -o pipefail -c

.DEFAULT_GOAL := help
.PHONY: help bootstrap-supabase-auth-roles-sql bootstrap-supabase-roles-sql bootstrap-storage-sql restore-preprod-db team-access cockpit-rules

help:
	@echo "Cibles disponibles :"
	@echo "  bootstrap-supabase-auth-roles-sql    Exécute supabase-api/sql/001-bootstrap-auth-roles.sql sur la RDB preprod (managée)."
	@echo "                        À lancer une fois après 'terraform apply' qui aura créé"
	@echo "                        le rôle supabase_auth_admin via l'API Scaleway."
	@echo "  bootstrap-supabase-roles-sql         Exécute supabase-api/sql/002-bootstrap-supabase-roles.sql :"
	@echo "                        rôles anon / authenticated / service_role. AVANT la"
	@echo "                        restauration du dump Supabase, qui les référence."
	@echo "  bootstrap-storage-sql                Exécute supabase-api/sql/003-bootstrap-storage.sql :"
	@echo "                        propriété et droits du schéma storage. APRÈS la"
	@echo "                        restauration, et à rejouer après chaque démarrage de"
	@echo "                        Storage API qui a créé de nouvelles tables."
	@echo "  restore-preprod-db d=<dump> [list=true]"
	@echo "                        Remplace la base preprod par un dump complet de prod"
	@echo "                        (schéma + données, anonymisé). list=true : tri du dump"
	@echo "                        seulement. Runbook : infra/RUNBOOKS.md « Restauration complète »."
	@echo "  team-access           Droits des utilisateurs personnels (pg_personal_users) :"
	@echo "                        lecture et écriture sur les données. À lancer après l'apply"
	@echo "                        qui les crée et après une migration qui ajoute une table, une"
	@echo "                        colonne, ou active la RLS sur une table existante."
	@echo "  cockpit-rules         Pousse les règles d'alerte de ../observability/rules"
	@echo "                        dans le Cockpit du projet principal (API Mimir)."
	@echo ""
	@echo "Prérequis : psql installé (brew install libpq), terraform output disponible,"
	@echo "et VPN des opérateurs monté (wg-quick up tet) : la base n'a pas d'endpoint public."

bootstrap-supabase-auth-roles-sql:
	@command -v psql >/dev/null 2>&1 || { \
		echo "Erreur : psql introuvable. Installer libpq :"; \
		echo "  brew install libpq && brew link --force libpq"; \
		exit 1; \
	}
	@test -f supabase-api/sql/001-bootstrap-auth-roles.sql || { \
		echo "Erreur : supabase-api/sql/001-bootstrap-auth-roles.sql introuvable depuis $$(pwd)"; \
		exit 1; \
	}
	@echo "Lecture des outputs Terraform..."; \
	pg_pwd=$$(terraform output -raw pg_admin_password); \
	pg_host=$$(terraform output -raw pg_private_endpoint_ip); \
	pg_port=$$(terraform output -raw pg_private_endpoint_port); \
	pg_user=$$(terraform output -raw pg_admin_user); \
	pg_dbname=$$(terraform output -raw pg_database_name); \
	auth_pwd=$$(terraform output -raw supabase_auth_admin_password); \
	echo "Connexion à $$pg_host:$$pg_port en tant que $$pg_user (dbname=$$pg_dbname)..."; \
	PGPASSWORD="$$pg_pwd" psql \
		"host=$$pg_host port=$$pg_port dbname=$$pg_dbname user=$$pg_user sslmode=require" \
		-f supabase-api/sql/001-bootstrap-auth-roles.sql; \
	echo ""; \
	echo "Bootstrap terminé."; \
	echo ""; \
	echo "DATABASE_URL pour GoTrue (utiliser l'IP privée du VPC dans Coolify) :"; \
	echo ""; \
	echo "    postgres://supabase_auth_admin:$$auth_pwd@$$pg_host:$$pg_port/$$pg_dbname?sslmode=require&search_path=auth"; \
	echo ""; \
	echo "Le mot de passe est aussi disponible via :"; \
	echo "    terraform output -raw supabase_auth_admin_password"

# Exécute un fichier SQL en tet_admin sur l'endpoint privé de la RDB preprod (VPN).
# $(1) : chemin du fichier SQL.
define run_admin_sql
	@command -v psql >/dev/null 2>&1 || { \
		echo "Erreur : psql introuvable. Installer libpq :"; \
		echo "  brew install libpq && brew link --force libpq"; \
		exit 1; \
	}
	@test -f $(1) || { echo "Erreur : $(1) introuvable depuis $$(pwd)"; exit 1; }
	@pg_pwd=$$(terraform output -raw pg_admin_password); \
	pg_host=$$(terraform output -raw pg_private_endpoint_ip); \
	pg_port=$$(terraform output -raw pg_private_endpoint_port); \
	pg_user=$$(terraform output -raw pg_admin_user); \
	pg_dbname=$$(terraform output -raw pg_database_name); \
	echo "Connexion à $$pg_host:$$pg_port en tant que $$pg_user (dbname=$$pg_dbname)..."; \
	PGPASSWORD="$$pg_pwd" psql \
		"host=$$pg_host port=$$pg_port dbname=$$pg_dbname user=$$pg_user sslmode=require" \
		-f $(1)
endef

bootstrap-supabase-roles-sql:
	$(call run_admin_sql,supabase-api/sql/002-bootstrap-supabase-roles.sql)

bootstrap-storage-sql:
	$(call run_admin_sql,supabase-api/sql/003-bootstrap-storage.sql)
	@storage_pwd=$$(terraform output -raw supabase_storage_admin_password); \
	pg_port=$$(terraform output -raw pg_private_endpoint_port); \
	pg_dbname=$$(terraform output -raw pg_database_name); \
	pg_private_ip=$$(terraform output -raw pg_private_endpoint_ip); \
	echo ""; \
	echo "STORAGE_DB_DATABASE_URL pour Storage API (IP privée du VPC, dans Coolify) :"; \
	echo ""; \
	echo "    postgres://supabase_storage_admin:$$storage_pwd@$$pg_private_ip:$$pg_port/$$pg_dbname  (sans sslmode : TLS par STORAGE_DB_SSL_ROOT_CERT)"

# Export plutôt qu'interpolation shell : d peut contenir des espaces.
restore-preprod-db: export DUMP = $(d)
restore-preprod-db: export LIST_ONLY = $(if $(list),true,false)
restore-preprod-db: export TARGET = preprod
restore-preprod-db:
	@test -n "$(d)" || { echo "Usage : make restore-preprod-db d=backup-AAAA-MM-JJ.dump [list=true]"; exit 1; }
	@../scripts/restore-db.sh

# Utilisateurs personnels : cf. ../scripts/team-access.sh.
team-access: export TARGET = preprod
team-access:
	@../scripts/team-access.sh

# Règles d'alerte : cf. ../scripts/cockpit-rules.sh.
cockpit-rules:
	@../scripts/cockpit-rules.sh
