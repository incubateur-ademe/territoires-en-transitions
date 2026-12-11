-- Revert tet:demarche/pcaet_notification_adoption_rattrapage from pg

-- Seules les notifications encore en attente sont retirées : un message parti
-- ne se rappelle pas.

BEGIN;

DELETE FROM notifications.notification
WHERE notified_on = 'demarches.pcaet.demarche_publiee'
  AND status = 'pending'
  AND created_by IS NULL
  AND entity_id IN ('3357', '3583', '3550', '3622', '3584');

COMMIT;
