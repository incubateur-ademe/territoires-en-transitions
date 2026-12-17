-- Revert tet:demarche/pcaet_avancement_public from pg

BEGIN;

DROP TABLE IF EXISTS public.pcaet_avancement_public_historique;
DROP TABLE IF EXISTS public.pcaet_avancement_public;

COMMIT;
