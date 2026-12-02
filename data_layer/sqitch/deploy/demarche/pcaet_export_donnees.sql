-- Deploy tet:demarche/pcaet_export_donnees to pg
-- requires: demarche/pcaet_export

BEGIN;

-- Les indicateurs d'un dépôt sont désormais figés en données, et non plus en
-- classeur : le classeur est rendu à la demande depuis ces données, seule
-- source, pour qu'aucun fichier stocké ne puisse en diverger. Le plan reste
-- figé en classeur.
--
-- Les lignes existantes ne sont pas modifiées : elles ont toutes un
-- `storage_path`, et leur `data` reste nulle. Des indicateurs figés sans
-- données servent leur classeur stocké, jusqu'à ce que la reprise en tire les données.
ALTER TABLE public.demarche_pcaet_export
    ADD COLUMN data jsonb NULL;

ALTER TABLE public.demarche_pcaet_export
    ALTER COLUMN storage_path DROP NOT NULL;

-- Seuls les indicateurs se passent de fichier, et alors ils ont leurs données :
-- une ligne doit toujours avoir de quoi être servie.
ALTER TABLE public.demarche_pcaet_export
    ADD CONSTRAINT demarche_pcaet_export_storage_path_check
    CHECK (storage_path IS NOT NULL OR (type = 'indicateurs' AND data IS NOT NULL));

COMMENT ON COLUMN public.demarche_pcaet_export.data IS
    'Données du diagnostic figées à la transition (ligne indicateurs), au format versionné PcaetDiagnosticExport ; le classeur en est rendu à la demande. NULL pour le plan, et pour les indicateurs figés avant ce change, en attendant leur reprise depuis le classeur stocké.';
COMMENT ON COLUMN public.demarche_pcaet_export.storage_path IS
    'Chemin de l''objet dans le bucket : <demarche_id>/<transition>/<essai>/<type>.xlsx. NULL pour les indicateurs figés en données (colonne data).';

COMMIT;
