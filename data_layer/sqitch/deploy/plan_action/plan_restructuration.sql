-- Deploy tet:plan_action/plan_restructuration to pg
-- requires: plan_action/plan_indicateur_ordre

BEGIN;

-- Une ligne par plan repris de T&C : la proposition de rangement, puis l'état
-- d'avant et la structure posée une fois appliquée (de quoi annuler).
create table public.plan_restructuration
(
  plan_id             integer primary key references public.axe (id) on delete cascade,
  demarche_id         integer references public.demarche (id) on delete set null,
  collectivite_id     integer not null references public.collectivite (id) on delete cascade,
  status              text not null,
  motif               text,
  fichier_id          integer,
  proposition         jsonb,
  structure_appliquee jsonb,
  avant               jsonb,
  fiches_rangees      integer,
  fiches_enrichies    integer,
  secteurs_poses      integer,
  titres_numerotes    integer,
  erreur              text,
  created_at          timestamptz not null default current_timestamp,
  proposed_at         timestamptz,
  applied_at          timestamptz,
  reverted_at         timestamptz
);

comment on table public.plan_restructuration is
  'Trace de la restructuration d''un plan repris de T&C à partir du document de sa démarche';

create index plan_restructuration_status_idx on public.plan_restructuration (status);
create index plan_restructuration_demarche_id_idx on public.plan_restructuration (demarche_id);

-- RLS sans policy : seul le backend (service role) lit et écrit.
alter table public.plan_restructuration enable row level security;

COMMIT;
