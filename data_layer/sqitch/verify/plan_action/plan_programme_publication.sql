BEGIN;

SELECT reference_programme, version, active, revision, source, data FROM public.plan_programme_catalogue WHERE false;
SELECT reference_programme, version, active, revision, source, valid_from, valid_until
FROM public.plan_programme_liste_laureats WHERE false;
SELECT reference_programme, version, collectivite_id, reference_externe, position
FROM public.plan_programme_laureat WHERE false;
DO $$
DECLARE
    t regclass;
BEGIN
    ASSERT to_regclass('public.electrification_data_selection') IS NULL;
    FOREACH t IN ARRAY ARRAY['public.plan_programme_catalogue'::regclass,
        'public.plan_programme_liste_laureats'::regclass, 'public.plan_programme_laureat'::regclass]
    LOOP
        ASSERT (SELECT relrowsecurity FROM pg_class WHERE oid = t);
        ASSERT NOT has_table_privilege('anon', t, 'SELECT');
        ASSERT NOT has_table_privilege('authenticated', t, 'SELECT');
        ASSERT NOT has_table_privilege('service_role', t, 'DELETE');
    END LOOP;
    ASSERT NOT has_column_privilege('service_role', 'public.plan_programme_catalogue', 'data', 'UPDATE');
    ASSERT NOT has_column_privilege('service_role', 'public.plan_programme_liste_laureats', 'valid_from', 'UPDATE');
END $$;

ROLLBACK;
