-- Revert tet:utilisateur/impersonation_session from pg

BEGIN;

drop table public.impersonation_session;

COMMIT;
