-- Verify tet:demarche/pcaet_export_indicateurs_donnees_requises on pg

BEGIN;

DO $$
BEGIN
    ASSERT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'demarche_pcaet_export_indicateurs_data_check'
          AND conrelid = 'public.demarche_pcaet_export'::regclass
    ), 'la contrainte demarche_pcaet_export_indicateurs_data_check manque';
END $$;

ROLLBACK;
