-- TET-6452 - Audit COT du 02/05/2023 de Val de Garonne.
-- Voir audit-cae-2023.md. Simulation par défaut pour les deux opérations.
\set ON_ERROR_STOP on
\if :{?apply}
\else
  \set apply simulation
\endif

BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';
SET LOCAL search_path = pg_catalog;
SET LOCAL tet.target = :'target';
SET LOCAL tet.operation = :'operation';
SET LOCAL tet.apply = :'apply';

DO $$
DECLARE
  target constant text := current_setting('tet.target');
  operation constant text := current_setting('tet.operation');
  expected public.score_snapshot%ROWTYPE;
  actual public.score_snapshot%ROWTYPE;
  metadata constant text[] := ARRAY['created_at', 'modified_at', 'created_by', 'modified_by'];
  axes jsonb;
  total numeric;
  potentiel numeric;
  fait numeric;
BEGIN
  IF operation NOT IN ('import', 'rollback') OR current_setting('tet.apply') NOT IN ('simulation', target) THEN
    RAISE EXCEPTION 'Opération ou confirmation invalide';
  END IF;

  IF target = 'local' THEN
    IF current_database() <> 'postgres' OR inet_server_addr() IS NOT NULL THEN
      RAISE EXCEPTION 'Utiliser le socket Unix du conteneur local tet-db-1';
    END IF;
  ELSIF target IN ('preprod', 'prod') THEN
    IF current_database() <> 'tet'
       OR inet_server_addr() IS DISTINCT FROM
         (CASE target WHEN 'preprod' THEN inet '10.0.1.2' ELSE inet '10.0.3.2' END)
       OR inet_server_port() IS DISTINCT FROM 5432
       OR NOT EXISTS (SELECT FROM pg_stat_ssl WHERE pid = pg_backend_pid() AND ssl) THEN
      RAISE EXCEPTION 'Vérifier la cible % et la connexion SSL', target;
    END IF;

    IF current_user = 'tet_admin' OR session_user = 'tet_admin' THEN
      IF target <> 'preprod' OR current_user <> session_user THEN
        RAISE EXCEPTION 'Compte tet_admin réservé aux connexions directes en préprod';
      END IF;
    ELSIF NOT pg_has_role(current_user, 'tet_team', 'USAGE') THEN
      RAISE EXCEPTION 'Le compte personnel doit disposer des droits de tet_team';
    END IF;
  ELSE
    RAISE EXCEPTION 'Cible invalide';
  END IF;

  IF NOT EXISTS (SELECT FROM public.collectivite WHERE id = 4600 AND siren = '200030674') THEN
    RAISE EXCEPTION 'Identité de Val de Garonne non vérifiée';
  END IF;

  -- Tableaux après audit, pages 2 et 4. Le dossier déposé avant audit ne permet
  -- pas de déduire la répartition des points restants.
  SELECT sum(points), sum(point_potentiel), sum(point_fait),
    jsonb_agg(jsonb_build_object(
      'actionId', 'cae_' || id,
      'identifiant', id::text,
      'nom', nom,
      'actionType', 'axe',
      'level', 1,
      'points', points,
      'score', jsonb_build_object(
        'actionId', 'cae_' || id,
        'pointReferentiel', points,
        'pointPotentiel', point_potentiel,
        'pointFait', point_fait
      ),
      'actionsEnfant', '[]'::jsonb
    ) ORDER BY id)
  INTO total, potentiel, fait, axes
  FROM (VALUES
    (1, 'Planification territoriale', 100, 91.5, 32.08),
    (2, 'Patrimoine de la collectivité', 64, 60, 7.78),
    (3, 'Approvisionnement énergie, eau, assainissement', 94, 63, 18.82),
    (4, 'Mobilité', 96, 80, 20.08),
    (5, 'Organisation interne', 46, 46, 19.02),
    (6, 'Coopération, communication', 100, 97, 39.8)
  ) AS axe(id, nom, points, point_potentiel, point_fait);

  IF jsonb_array_length(axes) <> 6 OR total <> 500 OR potentiel <> 437.5 OR fait <> 137.58 THEN
    RAISE EXCEPTION 'Les six axes doivent correspondre aux totaux audités';
  END IF;

  expected.collectivite_id := 4600;
  expected.referentiel_id := 'cae';
  expected.date := TIMESTAMPTZ '2023-05-02 00:00:00+00';
  expected.ref := 'audit-externe-cae-2023-05-02';
  expected.nom := 'Audit externe du 02/05/2023 - données partielles';
  expected.type_jalon := 'audit_externe_partiel';
  expected.point_fait := fait;
  expected.point_potentiel := potentiel;
  -- Marqueurs techniques des colonnes NOT NULL, masqués par le jalon dans l'API.
  expected.referentiel_version := 'external-unknown';
  expected.point_programme := 0;
  expected.point_pas_fait := 0;
  expected.personnalisation_reponses := '{}';
  expected.referentiel_scores := jsonb_build_object(
    'collectiviteId', expected.collectivite_id,
    'collectiviteInfo', jsonb_build_object(
      'id', 4600, 'nom', 'CA Val de Garonne Agglomération', 'siren', '200030674'
    ),
    'referentielId', expected.referentiel_id,
    'date', '2023-05-02T00:00:00.000Z',
    'jalon', expected.type_jalon,
    'scores', jsonb_build_object(
      'actionId', 'cae',
      'identifiant', '',
      'nom', 'Climat Air Énergie',
      'actionType', 'referentiel',
      'level', 0,
      'points', total,
      'score', jsonb_build_object(
        'actionId', 'cae', 'pointReferentiel', total, 'pointPotentiel', potentiel, 'pointFait', fait
      ),
      'actionsEnfant', axes
    ),
    'auditExterne', jsonb_build_object(
      'sourceIssue', 'https://app.notion.com/p/2d86523d57d781429fa8cd624d2e080a',
      'sourceReport', 'Rapport d''audit COT - CA Val de Garonne, établi le 02/05/2023',
      'sourcePdfSha256', 'beb55b911a6d94b87d6410f39ccf11e8bf729c5a37a7c3b55d831b7aad191128',
      'sourcePages', jsonb_build_array(2, 4),
      'potentialChoice', '437,5 points selon la somme des six axes. La page 1 indique 450,7.',
      'scope', 'Total et axes après audit. Version, personnalisation, autres statuts et détail des mesures inconnus.'
    )
  );

  IF operation = 'import' THEN
    INSERT INTO public.score_snapshot (
      collectivite_id, referentiel_id, date, ref, nom, type_jalon, point_fait, point_potentiel,
      referentiel_version, point_programme, point_pas_fait, personnalisation_reponses, referentiel_scores
    ) VALUES (
      expected.collectivite_id, expected.referentiel_id, expected.date, expected.ref, expected.nom,
      expected.type_jalon, expected.point_fait, expected.point_potentiel, expected.referentiel_version,
      expected.point_programme, expected.point_pas_fait, expected.personnalisation_reponses, expected.referentiel_scores
    ) ON CONFLICT (collectivite_id, referentiel_id, ref) DO NOTHING;
  END IF;

  -- Contrôle intégral après insertion ou avant suppression, limité à la ligne cible.
  SELECT * INTO actual FROM public.score_snapshot
  WHERE collectivite_id = expected.collectivite_id AND referentiel_id = expected.referentiel_id
    AND ref = expected.ref
  FOR UPDATE;

  IF NOT FOUND AND operation = 'rollback' THEN
    RAISE NOTICE 'Snapshot déjà absent';
    RETURN;
  END IF;
  IF NOT FOUND OR to_jsonb(actual) - metadata IS DISTINCT FROM to_jsonb(expected) - metadata THEN
    RAISE EXCEPTION 'Le snapshot ne correspond pas au rapport. Opération annulée.';
  END IF;

  IF operation = 'rollback' THEN
    DELETE FROM public.score_snapshot
    WHERE collectivite_id = expected.collectivite_id AND referentiel_id = expected.referentiel_id
      AND ref = expected.ref;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Suppression refusée';
    END IF;
  END IF;

  RAISE NOTICE '% sur % - % - % axes - % / % points (%)', operation, target, expected.ref,
    jsonb_array_length(axes), fait, potentiel, round(100 * fait / potentiel, 2) || '%';
END
$$;

SELECT :'apply' = :'target' AS confirmed \gset
\if :confirmed
  COMMIT;
  \echo 'Opération validée sur' :target
\else
  ROLLBACK;
  \echo 'Simulation terminée. Aucune modification conservée.'
\endif
