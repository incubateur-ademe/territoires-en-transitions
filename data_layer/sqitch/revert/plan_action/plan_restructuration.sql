-- Revert tet:plan_action/plan_restructuration from pg

BEGIN;

drop table public.plan_restructuration;

COMMIT;
