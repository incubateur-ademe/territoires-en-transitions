-- Verify tet:demarche/pcaet_notification_adoption_rattrapage on pg

-- Pas d'invariant à vérifier : le nombre de lignes dépend des agents présents
-- dans chaque service.

BEGIN;

SELECT 1;

ROLLBACK;
