-- Revert tet:utilisateur/user_deletion_log from pg

BEGIN;

DROP TABLE IF EXISTS utilisateur.user_deletion_log;
DROP TYPE IF EXISTS utilisateur.user_deletion_origin;

COMMIT;
