-- Revert tet:demarche/pcaet_export_indicateurs_donnees_requises from pg

BEGIN;

ALTER TABLE public.demarche_pcaet_export
    DROP CONSTRAINT demarche_pcaet_export_indicateurs_data_check;

COMMENT ON COLUMN public.demarche_pcaet_export.data IS
    'Données du diagnostic figées à la transition (ligne indicateurs), au format versionné PcaetDiagnosticExport ; le classeur en est rendu à la demande. NULL pour le plan, et pour les indicateurs figés avant ce change, en attendant leur reprise depuis le classeur stocké.';
COMMENT ON COLUMN public.demarche_pcaet_export.storage_path IS
    'Chemin de l''objet dans le bucket : <demarche_id>/<transition>/<essai>/<type>.xlsx. NULL pour les indicateurs figés en données (colonne data).';

COMMIT;
