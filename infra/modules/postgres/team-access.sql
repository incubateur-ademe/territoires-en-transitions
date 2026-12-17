-- Droits des utilisateurs personnels (personal_users du module postgres) :
-- lecture et écriture sur les données de la base tet, sans DDL ni droits
-- d'admin. Lancé en tet_admin par `make team-access` (infra/nonprod,
-- infra/prod), qui passe la liste des utilisateurs dans :membres.
--
-- Ce que Scaleway ne permet pas, et qu'on contourne ici :
--   - pg_read_all_data / pg_write_all_data, qu'on n'accorde depuis PG 16
--     qu'avec l'ADMIN OPTION sur eux, et BYPASSRLS, qu'il faut avoir pour le
--     donner : tet_admin n'a ni l'une ni l'autre ;
--   - le privilège RDB readwrite : l'API le pose par ALTER DEFAULT PRIVILEGES
--     FOR ROLE _rdb_superadmin, qui ne couvre pas les tables que les
--     migrations créent en tet_admin.
-- Le privilège RDB des utilisateurs (readonly) ne sert donc qu'à CONNECT et à
-- USAGE sur public, que seule l'API peut accorder. Il en donne bien plus, que
-- l'étape 4 retire.
--
--   1. tet_team, rôle de groupe sans login ;
--   2. lecture et écriture sur les objets existants de tet_admin, mais rien
--      sur auth, storage ni les tables fermées. Pas de privilège par défaut :
--      une table créée ensuite reste fermée (permission denied) jusqu'à la
--      passe suivante, qui la contrôle avant de l'ouvrir ;
--   3. sur chaque table soumise à la RLS, une politique qui ouvre tout à
--      tet_team. tet_admin passe outre la RLS parce qu'il est propriétaire
--      des tables ; un autre rôle ne verrait que ce que les politiques de
--      l'application lui ouvrent, presque rien sans JWT, et ses UPDATE et
--      DELETE n'y toucheraient aucune ligne, sans erreur ;
--   4. les utilisateurs de :membres deviennent membres de tet_team.
--
-- Idempotent. À rejouer après une migration qui crée une table. restore-db.sh
-- le rejoue de lui-même.

\set ON_ERROR_STOP on
BEGIN;

-- Tables fermées comme auth : leurs secrets permettraient d'agir au nom d'un
-- utilisateur ou d'un service (clé d'API à fabriquer, identité OIDC à lier,
-- invitation à accepter, jeton de service, secret de webhook). Lier son
-- identifiant ProConnect (sub) au user_id d'un autre, c'est se connecter à sa
-- place : utilisateur_identite_oidc aussi.
CREATE TEMP TABLE tables_fermees (nom text PRIMARY KEY) ON COMMIT DROP;
INSERT INTO tables_fermees VALUES
  ('public.user_api_key'),
  ('public.utilisateur_identite_oidc'),
  ('public.utilisateur_identite_oidc_invitation'),
  ('utilisateur.invitation'),
  ('config.service_configurations'),
  ('webhooks.webhook_configuration');

-- Colonnes dont le nom évoque un secret mais jugées sans danger. Toute autre
-- colonne de ce genre ouverte à tet_team fait échouer le contrôle final :
-- une nouvelle table à secrets doit être fermée ou ajoutée ici.
CREATE TEMP TABLE colonnes_sans_secret (tbl text, col text, PRIMARY KEY (tbl, col)) ON COMMIT DROP;
INSERT INTO colonnes_sans_secret VALUES
  ('public.ai_plan_import_step_run', 'tokens'),
  ('labellisation.bibliotheque_fichier', 'hash'),
  ('sqitch.changes', 'script_hash'),
  ('reprise_tec.staging_utilisateur', 'reset_password');

-- 1. Rôle de groupe.
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'tet_team') THEN
    CREATE ROLE tet_team NOLOGIN;
  END IF;
END $$;

-- 2. Droits sur les objets de tet_admin, hors auth et storage (cf. 2 bis). Les
--    autres, dont le schéma public, ne sont pas à lui : GRANT n'y donnerait
--    rien. public vient du privilège RDB.
SELECT format('GRANT USAGE ON SCHEMA %I TO tet_team', n.nspname)
FROM pg_namespace n
WHERE n.nspname NOT IN ('auth', 'storage')
  AND pg_get_userbyid(n.nspowner) = current_user
\gexec

-- Pas de TRUNCATE : il passe outre la RLS et les triggers ON DELETE.
SELECT format(
  'GRANT %s ON %s TO tet_team',
  CASE c.relkind
    WHEN 'S' THEN 'USAGE, SELECT'
    -- Vues en lecture seule : une vue simple sur auth.users écrirait dans
    -- auth.users (DELETE compris), quelles que soient ses colonnes.
    WHEN 'v' THEN 'SELECT'
    WHEN 'm' THEN 'SELECT'
    ELSE 'SELECT, INSERT, UPDATE, DELETE'
  END,
  c.oid::regclass
)
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE c.relkind IN ('r', 'p', 'v', 'm', 'f', 'S')
  AND n.nspname NOT IN ('auth', 'storage')
  AND pg_get_userbyid(c.relowner) = current_user
  AND format('%I.%I', n.nspname, c.relname) NOT IN (SELECT nom FROM tables_fermees)
\gexec

-- Aucun privilège par défaut (cf. 2) : on retire ceux qu'une version
-- précédente aurait posés.
ALTER DEFAULT PRIVILEGES REVOKE ALL ON SCHEMAS FROM tet_team;
ALTER DEFAULT PRIVILEGES REVOKE ALL ON TABLES FROM tet_team;
ALTER DEFAULT PRIVILEGES REVOKE ALL ON SEQUENCES FROM tet_team;

-- 2 bis. auth (GoTrue : hachés de mots de passe, jetons de session et de
--    récupération, secrets MFA) et storage restent fermés : y écrire permettrait
--    de prendre n'importe quel compte. Les données des utilisateurs utiles au
--    support sont dans public.dcp. Tout droit qu'on y aurait donné à la main est
--    retiré à chaque passe.
SELECT format(
  'REVOKE ALL ON SCHEMA %1$I FROM tet_team; '
  'REVOKE ALL ON ALL TABLES IN SCHEMA %1$I FROM tet_team; '
  'REVOKE ALL ON ALL SEQUENCES IN SCHEMA %1$I FROM tet_team',
  n.nspname
)
FROM pg_namespace n
WHERE n.nspname IN ('auth', 'storage')
\gexec

SELECT format(
  'REVOKE ALL ON %1$s FROM tet_team; DROP POLICY IF EXISTS tet_team ON %1$s',
  c.oid::regclass
)
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE format('%I.%I', n.nspname, c.relname) IN (SELECT nom FROM tables_fermees)
\gexec

-- 3. Politique « tet_team voit et modifie tout » sur chaque table de
--    tet_admin soumise à la RLS. Elle ne vaut que pour tet_team : les
--    politiques des autres rôles ne changent pas.
SELECT format(
  'CREATE POLICY tet_team ON %s FOR ALL TO tet_team USING (true) WITH CHECK (true)',
  c.oid::regclass
)
FROM pg_class c
JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE c.relkind IN ('r', 'p') AND c.relrowsecurity
  AND n.nspname NOT IN ('auth', 'storage')
  AND pg_get_userbyid(c.relowner) = current_user
  AND format('%I.%I', n.nspname, c.relname) NOT IN (SELECT nom FROM tables_fermees)
  AND NOT EXISTS (
    SELECT 1 FROM pg_policy p WHERE p.polrelid = c.oid AND p.polname = 'tet_team'
  )
\gexec

-- 4. Membres. Un nom inconnu arrête le script : utilisateur pas encore créé
--    par Terraform.
--    Ses droits en propre lui sont retirés (cf. ci-dessous), et le contrôle
--    porte sur lui comme sur tet_team.
CREATE TEMP TABLE roles_controles (r name PRIMARY KEY) ON COMMIT DROP;
INSERT INTO roles_controles VALUES ('tet_team');
\if :{?membres}
INSERT INTO roles_controles
SELECT m FROM unnest(string_to_array(:'membres', ',')) AS m WHERE m <> '';

SELECT format('GRANT tet_team TO %I', r) FROM roles_controles WHERE r <> 'tet_team'
\gexec

-- Le privilège readonly accorde au membre, en propre, SELECT sur toutes les
-- tables, EXECUTE sur toutes les fonctions et USAGE sur tous les schémas, auth
-- et storage compris (relevé en preprod). On retire tout droit en propre que
-- tet_admin peut retirer : le membre n'a plus que ceux de tet_team. Restent
-- ceux de _rdb_superadmin (fonctions d'extensions, USAGE sur public), que le
-- contrôle ci-dessous juge comme le reste.
SELECT DISTINCT format('REVOKE ALL ON %s %s FROM %I', o.genre, o.nom, g.r)
FROM roles_controles g
JOIN (
  SELECT CASE c.relkind WHEN 'S' THEN 'SEQUENCE' ELSE 'TABLE' END, c.oid::regclass::text, c.relacl
  FROM pg_class c
  UNION ALL
  SELECT 'ROUTINE', p.oid::regprocedure::text, p.proacl FROM pg_proc p
  UNION ALL
  SELECT 'SCHEMA', quote_ident(n.nspname), n.nspacl FROM pg_namespace n
) AS o (genre, nom, acl) ON true
CROSS JOIN LATERAL aclexplode(o.acl) a
WHERE g.r <> 'tet_team'
  AND a.grantee = g.r::regrole
  AND pg_has_role(current_user, a.grantor, 'USAGE')
\gexec
\endif

-- Contrôle : aucun droit de tet_team ni d'un membre sur auth, storage ou les tables fermées,
-- ni sur une colonne à secret non jugée, ni privilège par défaut. Sinon tout
-- est annulé.
-- Couvre aussi les détours : une vue de tet_admin lit auth avec les droits de
-- tet_admin, une fonction SECURITY DEFINER aussi. Seules passent les vues qui
-- ne lisent que des colonnes sans secret (liste ci-dessous, relevée en
-- preprod : retool_user_collectivites_list, stats.connection) ; une nouvelle
-- vue sur auth ou sur une table fermée fait échouer le script jusqu'à ce
-- qu'on la juge.
DO $$
DECLARE
  fuites text;
BEGIN
  SELECT string_agg(DISTINCT objet, ', ') INTO fuites FROM (
    SELECT format('%s : %s', g.r, n.nspname) AS objet
    FROM pg_namespace n
    CROSS JOIN roles_controles g
    WHERE n.nspname IN ('auth', 'storage')
      AND has_schema_privilege(g.r, n.oid, 'USAGE, CREATE')
    UNION ALL
    SELECT format('%s : %s', g.r, c.oid::regclass)
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    CROSS JOIN roles_controles g
    WHERE n.nspname IN ('auth', 'storage')
      AND CASE
        WHEN c.relkind = 'S' THEN
          has_sequence_privilege(g.r, c.oid, 'USAGE, SELECT, UPDATE')
        WHEN c.relkind IN ('r', 'p', 'v', 'm', 'f') THEN
          has_table_privilege(g.r, c.oid, 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER')
          OR has_any_column_privilege(g.r, c.oid, 'SELECT, INSERT, UPDATE, REFERENCES')
        ELSE false
      END
    UNION ALL
    SELECT DISTINCT format('%s : %s (lit %s.%s)', g.r, v.oid::regclass, t.oid::regclass, coalesce(a.attname, '*'))
    FROM pg_class v
    CROSS JOIN roles_controles g
    JOIN pg_rewrite r ON r.ev_class = v.oid
    JOIN pg_depend d ON d.classid = 'pg_rewrite'::regclass AND d.objid = r.oid
      AND d.refclassid = 'pg_class'::regclass
    JOIN pg_class t ON t.oid = d.refobjid
    JOIN pg_namespace tn ON tn.oid = t.relnamespace
    LEFT JOIN pg_attribute a ON a.attrelid = t.oid AND a.attnum = d.refobjsubid
    WHERE v.relkind IN ('v', 'm')
      AND v.relnamespace NOT IN (SELECT oid FROM pg_namespace WHERE nspname IN ('auth', 'storage'))
      AND (tn.nspname IN ('auth', 'storage')
           OR format('%I.%I', tn.nspname, t.relname) IN (SELECT nom FROM tables_fermees))
      AND (has_table_privilege(g.r, v.oid, 'SELECT')
           OR has_any_column_privilege(g.r, v.oid, 'SELECT'))
      AND (t.oid::regclass::text, coalesce(a.attname::text, '*')) NOT IN (
        ('auth.users', 'id'), ('auth.users', 'created_at'), ('auth.users', 'last_sign_in_at'),
        ('auth.audit_log_entries', 'created_at'), ('auth.audit_log_entries', 'payload'))
    UNION ALL
    SELECT format('%s : %s (SECURITY DEFINER)', g.r, p.oid::regprocedure)
    FROM pg_proc p
    CROSS JOIN roles_controles g
    WHERE p.prosecdef
      AND p.pronamespace NOT IN (SELECT oid FROM pg_namespace WHERE nspname IN ('auth', 'storage'))
      AND has_function_privilege(g.r, p.oid, 'EXECUTE')
      AND p.prokind IN ('f', 'p')
      -- pg_get_functiondef et non prosrc, vide pour un corps BEGIN ATOMIC.
      AND (pg_get_functiondef(p.oid) ~* '\m(auth|storage)\.(?!(uid|jwt|role|email)\s*\()'
           OR pg_get_functiondef(p.oid) ~* ('\m(' || (SELECT string_agg(split_part(nom, '.', 2), '|') FROM tables_fermees) || ')\M'))
    UNION ALL
    -- Tables fermées, et colonnes à secret non jugées.
    SELECT format('%s : %I.%I.%s', g.r, n.nspname, c.relname, a.attname)
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    JOIN pg_attribute a ON a.attrelid = c.oid AND a.attnum > 0 AND NOT a.attisdropped
    CROSS JOIN roles_controles g
    WHERE c.relkind IN ('r', 'p', 'v', 'm', 'f')
      AND n.nspname NOT IN ('auth', 'storage', 'information_schema')
      AND n.nspname !~ '^pg_'
      AND has_column_privilege(g.r, c.oid, a.attnum, 'SELECT, INSERT, UPDATE, REFERENCES')
      AND (format('%I.%I', n.nspname, c.relname) IN (SELECT nom FROM tables_fermees)
           OR (a.attname ~* '(secret|token|password|passwd|api_?key|hash|private_key|credential)'
               AND (format('%I.%I', n.nspname, c.relname), a.attname::text)
                   NOT IN (SELECT tbl, col FROM colonnes_sans_secret)))
    UNION ALL
    -- Droits de table sur les tables fermées que les colonnes ne montrent pas,
    -- PUBLIC et rôles hérités compris.
    SELECT format('%s : %I.%I (DELETE ou TRUNCATE)', g.r, n.nspname, c.relname)
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    CROSS JOIN roles_controles g
    WHERE format('%I.%I', n.nspname, c.relname) IN (SELECT nom FROM tables_fermees)
      AND has_table_privilege(g.r, c.oid, 'DELETE, TRUNCATE')
    UNION ALL
    SELECT format('privilèges par défaut de %s', pg_get_userbyid(d.defaclrole))
    FROM pg_default_acl d
    CROSS JOIN LATERAL aclexplode(d.defaclacl) a
    WHERE a.grantee = 'tet_team'::regrole
  ) f;
  IF fuites IS NOT NULL THEN
    RAISE EXCEPTION 'tet_team ou un membre a accès à des secrets (auth, storage, tables fermées, ou par une vue ou une fonction) : %', fuites;
  END IF;
END $$;

COMMIT;
