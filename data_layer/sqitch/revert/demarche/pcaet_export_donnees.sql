-- Revert tet:demarche/pcaet_export_donnees from pg

BEGIN;

-- Des indicateurs figés en données n'ont pas de classeur stocké : l'ancien
-- modèle ne sait pas les représenter. Les supprimer en silence détruirait la
-- seule trace de ce qui a été soumis, et un dépôt sans autre ligne pour sa
-- transition retomberait sur l'export du jour, lu dans une base qui a pu
-- bouger. Le revert refuse donc : sauvegarder ces lignes, puis les supprimer
-- à la main (DELETE FROM public.demarche_pcaet_export WHERE storage_path IS
-- NULL) avant de le relancer.
DO $$
DECLARE
    nb integer;
BEGIN
    SELECT count(*) INTO nb
    FROM public.demarche_pcaet_export
    WHERE storage_path IS NULL;
    IF nb > 0 THEN
        RAISE EXCEPTION
            '% export(s) d''indicateurs figé(s) en données seulement : sauvegarder puis supprimer ces lignes avant le revert',
            nb;
    END IF;
END $$;

ALTER TABLE public.demarche_pcaet_export
    DROP CONSTRAINT demarche_pcaet_export_storage_path_check;

ALTER TABLE public.demarche_pcaet_export
    ALTER COLUMN storage_path SET NOT NULL;

ALTER TABLE public.demarche_pcaet_export
    DROP COLUMN data;

COMMENT ON COLUMN public.demarche_pcaet_export.storage_path IS
    'Chemin de l''objet dans le bucket : <demarche_id>/<transition>/<type>.xlsx.';

COMMIT;
