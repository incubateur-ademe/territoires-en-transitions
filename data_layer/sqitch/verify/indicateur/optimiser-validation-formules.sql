-- Verify tet:indicateur/optimiser-validation-formules on pg

BEGIN;

DO $$
BEGIN
    ASSERT EXISTS (
        SELECT 1
        FROM pg_trigger t
        JOIN pg_proc p ON p.oid = t.tgfoid
        WHERE t.tgrelid = 'public.indicateur_definition'::regclass
          AND t.tgname = 'verifier_periodicite_dependances_formule'
          AND t.tgenabled = 'O'
          AND t.tgdeferrable AND NOT t.tginitdeferred
          AND p.oid = 'private.verifier_periodicite_dependances_formule_trigger()'::regprocedure
          AND p.prosecdef
          AND p.proconfig @> ARRAY['search_path=pg_catalog']
    ), 'Le contrôle des formules doit rester actif, différable et exécuté avec les droits de son propriétaire';
END $$;

ROLLBACK;
