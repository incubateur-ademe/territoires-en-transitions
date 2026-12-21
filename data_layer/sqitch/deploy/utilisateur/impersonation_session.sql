-- Deploy tet:utilisateur/impersonation_session to pg

BEGIN;

-- Une ligne par session « se connecter en tant que » ouverte par un compte
-- support en mode super-admin. Seule source de vérité de l'usurpation : le
-- backend la relit à chaque requête, aucun jeton n'est émis pour la cible.
create table public.impersonation_session
(
  id               uuid primary key default gen_random_uuid(),
  -- Pas de clé étrangère vers les comptes : c'est une piste d'audit, elle doit
  -- survivre à la suppression du compte support comme de la cible.
  admin_user_id    uuid        not null,
  target_user_id   uuid        not null,
  -- Claim `session_id` du JWT de l'admin : l'usurpation ne vaut que pour la
  -- session de connexion qui l'a ouverte.
  admin_session_id uuid        not null,
  reason           text        not null check (length(trim(reason)) >= 10),
  client_ip        text,
  started_at       timestamptz not null default now(),
  expires_at       timestamptz not null,
  ended_at         timestamptz,
  check (admin_user_id <> target_user_id),
  check (expires_at > started_at)
);

comment on table public.impersonation_session is
  'Sessions « se connecter en tant que » des comptes support : piste d''audit, sans clé étrangère';

-- Au plus une usurpation ouverte par session de connexion de l'admin.
create unique index impersonation_session_active_idx
  on public.impersonation_session (admin_user_id, admin_session_id)
  where ended_at is null;

-- RLS sans policy : seul le backend (service role) lit et écrit.
alter table public.impersonation_session enable row level security;

COMMIT;
