-- Verify tet:demarche/pcaet_export_donnees on pg

BEGIN;

SELECT data, storage_path
FROM public.demarche_pcaet_export
WHERE false;

DO $$
BEGIN
    ASSERT (
        SELECT is_nullable = 'YES'
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'demarche_pcaet_export'
          AND column_name = 'storage_path'
    ), 'storage_path doit accepter NULL pour les indicateurs figés en données';

    ASSERT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'demarche_pcaet_export_storage_path_check'
          AND conrelid = 'public.demarche_pcaet_export'::regclass
    ), 'la contrainte demarche_pcaet_export_storage_path_check manque';
END $$;

ROLLBACK;
