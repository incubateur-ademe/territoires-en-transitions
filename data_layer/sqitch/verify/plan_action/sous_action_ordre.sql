-- Verify tet:plan_action/sous_action_ordre on pg

BEGIN;

select
  parent_id,
  sous_action_id,
  ordre
from public.sous_action_ordre
where false;

ROLLBACK;
