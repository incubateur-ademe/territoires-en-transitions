-- Verify tet:utilisateur/impersonation_session on pg

BEGIN;

select
  id,
  admin_user_id,
  target_user_id,
  admin_session_id,
  reason,
  client_ip,
  started_at,
  expires_at,
  ended_at
from public.impersonation_session
where true;

ROLLBACK;
