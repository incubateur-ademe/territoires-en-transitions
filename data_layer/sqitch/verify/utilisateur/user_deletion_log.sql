-- Verify tet:utilisateur/user_deletion_log on pg

BEGIN;

DO $$
BEGIN
  ASSERT (
    SELECT COUNT(*) = 1
    FROM pg_tables
    WHERE schemaname = 'utilisateur'
      AND tablename = 'user_deletion_log'
  ), 'La table utilisateur.user_deletion_log doit exister';

  ASSERT (
    SELECT relrowsecurity
    FROM pg_class
    WHERE oid = 'utilisateur.user_deletion_log'::regclass
  ), 'Le RLS doit être activé (non-exposition REST)';

  ASSERT (
    SELECT COUNT(*) = 0
    FROM pg_policies
    WHERE schemaname = 'utilisateur'
      AND tablename = 'user_deletion_log'
  ), 'Aucune policy ne doit exposer la table';

  ASSERT (
    NOT has_table_privilege('anon', 'utilisateur.user_deletion_log', 'SELECT')
    AND NOT has_table_privilege('authenticated', 'utilisateur.user_deletion_log', 'SELECT')
  ), 'Le journal ne doit pas être lisible par les rôles de l''API';

  ASSERT (
    SELECT COUNT(*) = 0
    FROM pg_constraint
    WHERE conrelid = 'utilisateur.user_deletion_log'::regclass
      AND contype = 'f'
  ), 'Le journal ne doit dépendre d''aucune FK : une ligne survit à l''anonymisation du compte';

  ASSERT (
    SELECT COUNT(*) = 1
    FROM pg_constraint
    WHERE conrelid = 'utilisateur.user_deletion_log'::regclass
      AND contype = 'c'
      AND conname = 'user_deletion_log_requester_matches_origin'
  ), 'Le demandeur doit correspondre à l''origine : soi-même, un tiers du support, ou personne pour l''inactivité';

  ASSERT (
    SELECT enum_range(NULL::utilisateur.user_deletion_origin)::text[]
      @> ARRAY['self', 'support', 'inactivity']
  ), 'Les origines self, support et inactivity doivent exister';
END $$;

ROLLBACK;
