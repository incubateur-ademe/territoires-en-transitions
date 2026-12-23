-- Deploy tet:plan_action/sous_action_ordre to pg
-- requires: plan_action/sous_fiche

BEGIN;

-- Table à part et non colonne de fiche_action : le trigger save_history
-- tracerait chaque changement d'ordre comme une modification de la sous-action.
-- Sans ligne, la sous-action suit les sous-actions classées, par date de création.
create table public.sous_action_ordre
(
  parent_id      integer not null references public.fiche_action (id) on delete cascade,
  sous_action_id integer not null references public.fiche_action (id) on delete cascade,
  ordre          integer not null,
  primary key (parent_id, sous_action_id)
);

comment on table public.sous_action_ordre is
  'Ordre d''affichage des sous-actions d''une action, choisi par la collectivité';

create index sous_action_ordre_sous_action_id_idx on public.sous_action_ordre (sous_action_id);

-- RLS sans policy : seul le backend lit et écrit.
alter table public.sous_action_ordre enable row level security;

COMMIT;
