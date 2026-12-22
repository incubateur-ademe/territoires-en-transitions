-- Deploy tet:plan_action/fiche_thematique_parente_rattrapage to pg
-- requires: plan_action/fiche_action_thematique_add_audit_columns

-- Des fiches portent une sous-thématique sans sa thématique (environ 140 en
-- preprod, surtout des fiches sans aucune thématique). L'application
-- retirait ces sous-thématiques à l'ouverture de la fiche : on ajoute plutôt
-- la thématique parente, pour ne rien perdre de ce qui a été saisi.
--
-- L'auteur de ces liens est inconnu, comme celui des sous-thématiques dont ils
-- découlent : created_by reste null, ce que la contrainte NOT VALID refuse à
-- l'insertion. On la retire le temps de l'insertion, puis on la remet à
-- l'identique.
--
-- Rejouable : un lien déjà présent n'est pas ajouté.

BEGIN;

ALTER TABLE public.fiche_action_thematique
    DROP CONSTRAINT fiche_action_thematique_created_by_not_null;

INSERT INTO public.fiche_action_thematique (fiche_id, thematique_id)
SELECT DISTINCT fst.fiche_id, st.thematique_id
FROM public.fiche_action_sous_thematique fst
JOIN public.sous_thematique st ON st.id = fst.thematique_id
ON CONFLICT (fiche_id, thematique_id) DO NOTHING;

ALTER TABLE public.fiche_action_thematique
    ADD CONSTRAINT fiche_action_thematique_created_by_not_null
    CHECK (created_by IS NOT NULL) NOT VALID;

COMMIT;
