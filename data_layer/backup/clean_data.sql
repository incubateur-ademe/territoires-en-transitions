-- Anonymize sensitive columns after a restore.
-- Run from restore.sh after reset_sequences.sql, before sanity checks.
-- Invoked as: psql -v ON_ERROR_STOP=1 -v pwd="$RESTORE_ENCRYPTED_PASSWORD" -f clean_data.sql
-- The pwd variable may be the empty string; in that case the encrypted_password
-- update and assertion are no-ops, leaving restored values intact (used by local
-- dev when RESTORE_ENCRYPTED_PASSWORD is unset).

-- Stash pwd in a session GUC so the DO-block assertion below can read it via
-- current_setting() — psql does NOT substitute :'pwd' inside $$...$$ bodies.
set app.restore_scrub_pwd = :'pwd';

-- ---- auth.users ----
update auth.users set phone = null where phone is not null;

-- Phone numbers may also sit in the signup metadata (older sign-up forms, OIDC
-- claims): drop every key that looks like one. Names and e-mail stay.
update auth.users
set raw_user_meta_data = raw_user_meta_data - array(
  select k from jsonb_object_keys(raw_user_meta_data) k where k ~* '(phone|t[eé]l[eé]?phone|^tel$)')
where jsonb_typeof(raw_user_meta_data) = 'object'
  and exists (select from jsonb_object_keys(raw_user_meta_data) k where k ~* '(phone|t[eé]l[eé]?phone|^tel$)');

-- Only when pwd is non-empty.
update auth.users
set encrypted_password = :'pwd'
where :'pwd' <> '' and encrypted_password is distinct from :'pwd';

-- Single-use GoTrue tokens (signup confirmation, password recovery, e-mail /
-- phone change, reauthentication) and the pending new e-mail / phone they
-- apply to. Set to '' and not NULL: GoTrue scans these columns into Go strings
-- and fails on NULL ("converting NULL to string is unsupported"). '' is also
-- outside the partial unique indexes on the token columns.
update auth.users
set confirmation_token = '',
    recovery_token = '',
    email_change_token_new = '',
    email_change_token_current = '',
    phone_change_token = '',
    reauthentication_token = '',
    email_change = '',
    phone_change = '',
    email_change_confirm_status = 0
where row(confirmation_token, recovery_token, email_change_token_new,
          email_change_token_current, phone_change_token, reauthentication_token,
          email_change, phone_change, email_change_confirm_status)
      is distinct from row('', '', '', '', '', '', '', '', 0);

-- ---- public.dcp ----
-- The auth.users -> dcp trigger uses coalesce(new.phone, telephone), so nulling
-- auth.users.phone does NOT propagate to dcp.telephone. Scrub explicitly.
update public.dcp set telephone = null where telephone is not null;

-- ---- config.service_configurations ----
-- Service-to-service API tokens. Scrubbed so staging/preprod never carry live
-- credentials granting access to the systems those tokens authenticate against.
update config.service_configurations set token = null where token is not null;

-- ---- utilisateur.invitation ----
-- acceptance_token is the secret of the invitation link: whoever holds it joins
-- the collectivite with the invited role, in prod too while the invitation is
-- pending. Regenerated (NOT NULL + unique, so it cannot be emptied). No
-- assertion below: proving the change would need a copy of the old values.
-- Guarded because the column only exists once the
-- utilisateur/invitation_acceptance_token migration is deployed.
do $$
begin
  if exists (
    select from information_schema.columns
    where table_schema = 'utilisateur' and table_name = 'invitation'
      and column_name = 'acceptance_token'
  ) then
    execute 'update utilisateur.invitation set acceptance_token = gen_random_uuid()';
  end if;
end $$;

-- ---- Publications des programmes de plans ----
-- L'export anonymisé charge les données avant les triggers. Sur une base
-- migrée, suspendre la protection de chaque publication le temps du nettoyage.
do $$
declare
  publication record;
begin
  for publication in
    select p.relation, t.tgname, t.tgenabled
    from (values
      ('public.plan_programme_catalogue'::regclass, 'immutable_plan_programme_catalogue'),
      ('public.plan_programme_liste_laureats'::regclass, 'immutable_plan_programme_liste')
    ) as p(relation, protection)
    left join pg_trigger t on t.tgrelid = p.relation and t.tgname = p.protection
      and t.tgenabled in ('O', 'A')
  loop
    if publication.tgname is not null then
      execute format('alter table %s disable trigger %I', publication.relation, publication.tgname);
    end if;

    execute format('update %s
      set published_by = null, workflow_run = null, activated_by = null, activation_workflow_run = null
      where coalesce(published_by, workflow_run, activated_by, activation_workflow_run) is not null',
      publication.relation);

    if publication.tgname is not null then
      execute format('alter table %s enable %s trigger %I', publication.relation,
        case when publication.tgenabled = 'A' then 'always' else '' end, publication.tgname);
    end if;
  end loop;
end $$;

-- ---- Post-scrub safety assertion ----
do $$
declare
  pwd text := current_setting('app.restore_scrub_pwd', true);
  bad_phone bigint;
  bad_meta_phone bigint;
  bad_telephone bigint;
  bad_token bigint;
  bad_pwd bigint;
  bad_auth_token bigint;
begin
  select count(*) into bad_phone from auth.users where phone is not null;
  if bad_phone > 0 then
    raise exception 'PII leak: % auth.users rows still have phone IS NOT NULL', bad_phone;
  end if;

  select count(*) into bad_meta_phone from auth.users
  where jsonb_typeof(raw_user_meta_data) = 'object'
    and exists (select from jsonb_object_keys(raw_user_meta_data) k where k ~* '(phone|t[eé]l[eé]?phone|^tel$)');
  if bad_meta_phone > 0 then
    raise exception 'PII leak: % auth.users rows still have a phone key in raw_user_meta_data', bad_meta_phone;
  end if;

  select count(*) into bad_auth_token from auth.users
  where row(confirmation_token, recovery_token, email_change_token_new,
            email_change_token_current, phone_change_token, reauthentication_token,
            email_change, phone_change, email_change_confirm_status)
        is distinct from row('', '', '', '', '', '', '', '', 0);
  if bad_auth_token > 0 then
    raise exception 'Credential leak: % auth.users rows still have a token or a pending e-mail/phone change', bad_auth_token;
  end if;

  select count(*) into bad_telephone from public.dcp where telephone is not null;
  if bad_telephone > 0 then
    raise exception 'PII leak: % public.dcp rows still have telephone IS NOT NULL', bad_telephone;
  end if;

  select count(*) into bad_token from config.service_configurations where token is not null;
  if bad_token > 0 then
    raise exception 'Credential leak: % config.service_configurations rows still have token IS NOT NULL', bad_token;
  end if;

  if exists (
    select from public.plan_programme_catalogue
    where coalesce(published_by, workflow_run, activated_by, activation_workflow_run) is not null
  ) or exists (
    select from public.plan_programme_liste_laureats
    where coalesce(published_by, workflow_run, activated_by, activation_workflow_run) is not null
  ) then
    raise exception 'PII leak: programme publication still identifies an operator or workflow run';
  end if;

  if pwd is not null and pwd <> '' then
    select count(*) into bad_pwd from auth.users where encrypted_password is distinct from pwd;
    if bad_pwd > 0 then
      raise exception 'Password scrub failed: % auth.users rows have unexpected encrypted_password', bad_pwd;
    end if;
  end if;
end $$;

reset app.restore_scrub_pwd;
