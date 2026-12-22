-- Verify tet:plan_action/fiche_thematique_parente_rattrapage on pg

-- Aucune sous-thématique de fiche sans sa thématique parente.

BEGIN;

SELECT 1 / (count(*) = 0)::int
FROM public.fiche_action_sous_thematique fst
JOIN public.sous_thematique st ON st.id = fst.thematique_id
WHERE NOT EXISTS (
    SELECT 1
    FROM public.fiche_action_thematique fat
    WHERE fat.fiche_id = fst.fiche_id
      AND fat.thematique_id = st.thematique_id
);

ROLLBACK;
