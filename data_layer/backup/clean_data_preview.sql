-- Pseudonymize personal data for the preview databases built from production
-- (.github/workflows/preview-db-prod.yml). Runs after clean_data.sql, which
-- already scrubbed phones, service tokens and passwords.
--
-- Previews are public URLs open to sign-up and run unreviewed PR code, so on
-- top of clean_data.sql (shared with staging/preprod, which keep real emails
-- for support) this replaces every email, first and last name with a
-- pseudonym derived from the row id. Team accounts (@territoiresentransitions.fr)
-- are kept so the team can log in with its usual email and the scrub password.
--
-- Not covered: free text written by users (fiches, comments, discussions) may
-- still mention people by name.
--
-- Invoked as: psql -v ON_ERROR_STOP=1 -f clean_data_preview.sql

begin;

-- ---- auth.users ----
-- The utilisateur.sync_dcp trigger copies email (and nom/prenom when present
-- in the metadata) to public.dcp; dcp is still updated explicitly below for
-- users without metadata.
update auth.users
set email = id || '@preview.invalid',
    raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb)
      || jsonb_build_object(
        'email', id || '@preview.invalid',
        'nom', left(id::text, 8),
        'prenom', 'Utilisateur'),
    email_change = '',
    email_change_token_new = '',
    email_change_token_current = '',
    confirmation_token = '',
    recovery_token = ''
where email is null or email !~* '@territoiresentransitions\.fr$';

-- ---- public.dcp ----
update public.dcp d
set email = u.email,
    nom = left(d.user_id::text, 8),
    prenom = 'Utilisateur'
from auth.users u
where u.id = d.user_id and u.email ~ '@preview\.invalid$';

-- dcp rows without an auth user (deleted accounts).
update public.dcp
set email = user_id || '@preview.invalid',
    nom = left(user_id::text, 8),
    prenom = 'Utilisateur'
where not exists (select from auth.users u where u.id = dcp.user_id);

-- ---- Other people's names and emails ----
update public.personne_tag set nom = 'Personne ' || id;

-- The fiche history keeps the pilot tag's name by value, not by id.
update historique.fiche_action_pilote set tag_nom = 'Personne' where tag_nom is not null;

update utilisateur.invitation set email = id || '@preview.invalid';
update utilisateur.invitation_personne_tag set tag_nom = 'Personne' where tag_nom is not null;

-- PCAET contacts outside the platform: a name and an email, no user account.
update public.demarche_pcaet_referent
set libelle = 'Personne ' || id, email = id || '@preview.invalid'
where email is not null;

update public.fiche_action_import_csv
set personne_referente = null, elu_referent = null
where personne_referente is not null or elu_referent is not null;

-- Contact form submissions from the public site: useless in a preview.
delete from public.site_contact;

-- ---- Post-scrub safety assertion ----
do $$
declare
  bad bigint;
begin
  select count(*) into bad from auth.users
  where email is null
     or (email !~ '@preview\.invalid$' and email !~* '@territoiresentransitions\.fr$');
  if bad > 0 then
    raise exception 'PII leak: % auth.users rows keep a real email', bad;
  end if;

  select count(*) into bad from public.dcp d
  where d.email !~* '@territoiresentransitions\.fr$'
    and (d.email !~ '@preview\.invalid$' or d.prenom <> 'Utilisateur');
  if bad > 0 then
    raise exception 'PII leak: % public.dcp rows keep a real email or name', bad;
  end if;

  select count(*) into bad from utilisateur.invitation where email !~ '@preview\.invalid$';
  if bad > 0 then
    raise exception 'PII leak: % utilisateur.invitation rows keep a real email', bad;
  end if;

  select count(*) into bad from public.personne_tag where nom <> 'Personne ' || id;
  if bad > 0 then
    raise exception 'PII leak: % public.personne_tag rows keep a real name', bad;
  end if;

  select count(*) into bad from historique.fiche_action_pilote where tag_nom <> 'Personne';
  if bad > 0 then
    raise exception 'PII leak: % historique.fiche_action_pilote rows keep a real name', bad;
  end if;
end $$;

commit;
