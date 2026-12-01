-- Verify tet:plan_action/plan_restructuration on pg

BEGIN;

select
  plan_id,
  demarche_id,
  collectivite_id,
  status,
  motif,
  fichier_id,
  proposition,
  structure_appliquee,
  avant,
  fiches_rangees,
  fiches_enrichies,
  secteurs_poses,
  titres_numerotes,
  erreur,
  created_at,
  proposed_at,
  applied_at,
  reverted_at
from public.plan_restructuration
where true;

ROLLBACK;
