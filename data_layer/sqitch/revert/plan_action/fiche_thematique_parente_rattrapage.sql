-- Revert tet:plan_action/fiche_thematique_parente_rattrapage from pg

-- Seules les lignes ajoutées par le déploiement ont une date de création sans
-- auteur : les lignes historiques n'ont ni l'une ni l'autre, celles de
-- l'application ont toujours un auteur.

BEGIN;

DELETE FROM public.fiche_action_thematique
WHERE created_by IS NULL
  AND created_at IS NOT NULL;

COMMIT;
