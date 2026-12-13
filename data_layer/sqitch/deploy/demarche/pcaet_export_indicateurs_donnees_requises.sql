-- Deploy tet:demarche/pcaet_export_indicateurs_donnees_requises to pg
-- requires: demarche/pcaet_export_donnees

BEGIN;

-- La reprise des indicateurs figés en classeur avant les données est faite :
-- chaque ligne d'indicateurs porte désormais ses données, seule source du
-- classeur rendu. La contrainte l'impose ; une ligne encore sans données fait
-- échouer ce change, plutôt que d'être servie sans rien.
--
-- Les classeurs stockés de ces lignes reprises gardent leur `storage_path`,
-- et leur fichier dans le bucket : plus rien ne les lit, mais l'original de
-- la soumission reste.
ALTER TABLE public.demarche_pcaet_export
    ADD CONSTRAINT demarche_pcaet_export_indicateurs_data_check
    CHECK (type <> 'indicateurs' OR data IS NOT NULL);

COMMENT ON COLUMN public.demarche_pcaet_export.data IS
    'Données du diagnostic figées à la transition, au format versionné PcaetDiagnosticExport ; le classeur en est rendu à la demande. Toujours présentes sur la ligne indicateurs, NULL pour le plan.';
COMMENT ON COLUMN public.demarche_pcaet_export.storage_path IS
    'Chemin de l''objet dans le bucket : <demarche_id>/<transition>/<essai>/<type>.xlsx. NULL pour les indicateurs figés en données ; ceux figés en classeur avant les données gardent le leur, que plus rien ne lit.';

COMMIT;
