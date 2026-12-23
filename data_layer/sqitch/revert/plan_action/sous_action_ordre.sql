-- Revert tet:plan_action/sous_action_ordre from pg

BEGIN;

drop table public.sous_action_ordre;

COMMIT;
