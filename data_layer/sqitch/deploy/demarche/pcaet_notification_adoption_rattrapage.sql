-- Deploy tet:demarche/pcaet_notification_adoption_rattrapage to pg
-- requires: demarche/pcaet_export_indicateurs_donnees_requises

-- La notification d'adoption (« … a un PCAET adopté ! ») à la DREAL du siège
-- et à la DGEC n'existait pas quand les cinq premiers PCAET ont été publiés :
-- Sud Sainte Baume (3357), Pays du Mont-Blanc (3583), Marana-Golo (3550),
-- Provence-Alpes-Agglomération (3622) et ECLA Lons (3584).
--
-- Mêmes destinataires que le backend : tous les agents actifs de la DREAL
-- saisie au titre du siège et de la DGEC, chacun avec la saisine qui mène à
-- son dossier. Les lignes partent au prochain passage de l'envoi, et restent
-- en attente tant que le backend qui sait les rédiger n'est pas déployé.
--
-- Rejouable : une démarche déjà notifiée n'est pas reprise. Sur une base où
-- ces démarches n'existent pas, ou ne sont pas publiées, le change ne fait
-- rien.

BEGIN;

INSERT INTO notifications.notification
    (entity_id, status, send_to, notified_on, notification_data)
SELECT DISTINCT ON (d.id, droit.user_id)
    d.id::text,
    'pending',
    droit.user_id,
    'demarches.pcaet.demarche_publiee',
    jsonb_build_object(
        'demarcheId', d.id,
        'collectiviteId', d.collectivite_id,
        'copieDemandeAvisId', saisine.id
    )
FROM public.demarche d
JOIN public.collectivite deposante ON deposante.id = d.collectivite_id
JOIN public.demarche_pcaet_demande_avis saisine ON saisine.demarche_id = d.id
JOIN public.collectivite service
    ON service.id = saisine.instructeur_collectivite_id
JOIN public.private_utilisateur_droit droit
    ON droit.collectivite_id = service.id
   AND droit.active
JOIN public.dcp ON dcp.user_id = droit.user_id AND NOT dcp.deleted
WHERE d.id IN (3357, 3583, 3550, 3622, 3584)
  AND d.status = 'publie'
  AND deposante.type::text <> 'test'
  AND (
      (service.type::text = 'dreal' AND saisine.perimetre = 'principal')
      OR (service.type::text = 'service_national' AND service.siren = '120087010')
  )
  AND NOT EXISTS (
      SELECT 1
      FROM notifications.notification n
      WHERE n.notified_on = 'demarches.pcaet.demarche_publiee'
        AND n.entity_id = d.id::text
  )
ORDER BY d.id, droit.user_id, saisine.id;

COMMIT;
