-- Verify tet:demarche/pcaet_avancement_public on pg

BEGIN;

DO $$
BEGIN
  ASSERT (
    SELECT COUNT(*) = 2
    FROM pg_tables
    WHERE schemaname = 'public'
      AND tablename IN ('pcaet_avancement_public', 'pcaet_avancement_public_historique')
  ), 'Les tables pcaet_avancement_public et son historique doivent exister';

  ASSERT (
    SELECT bool_and(relrowsecurity)
    FROM pg_class
    WHERE oid IN (
      'public.pcaet_avancement_public'::regclass,
      'public.pcaet_avancement_public_historique'::regclass
    )
  ), 'Le RLS doit être activé (non-exposition REST)';

  ASSERT (
    SELECT COUNT(*) = 1
    FROM pg_constraint
    WHERE conrelid = 'public.pcaet_avancement_public'::regclass
      AND contype = 'c'
      AND conname = 'pcaet_avancement_public_date_requise'
  ), 'La date doit être exigée pour « transmis pour avis » et « adopté »';
END $$;

ROLLBACK;
