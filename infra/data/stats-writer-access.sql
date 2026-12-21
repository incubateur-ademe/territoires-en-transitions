-- Droits de stats_writer sur la base stats : les scripts de calcul (Windmill)
-- recréent leurs tables à chaque passage (DROP puis CREATE). Postgres n'a pas
-- de privilège DROP : seul le propriétaire supprime une table. Lancé en
-- tet_admin par `make -C infra/data stats-writer-access`.
--
--   1. tet_admin devient membre de stats_writer : sans cela, ni l'ALTER TABLE
--      ... OWNER TO ni l'ALTER DEFAULT PRIVILEGES FOR ROLE ne passent (PG 16+,
--      admin non superuser) ;
--   2. CREATE sur public, vérifié ici mais accordé par le privilège RDB
--      « all » de stats_writer (main.tf) : public n'est pas à tet_admin ;
--   3. propriété des seules tables que les scripts recréent. Les autres
--      restent à tet_admin : stats_writer y garde lecture et écriture, sans
--      pouvoir les supprimer ;
--   4. une table recréée repart sans les droits de la précédente : les
--      privilèges par défaut de stats_writer rendent SELECT aux lecteurs
--      (backends, MCP, Metabase).
--   5. sur les tables restées à tet_admin, retrait de TRUNCATE, REFERENCES et
--      TRIGGER, que le privilège « all » donne en trop.
--   6. search_path de tet_admin sur cette base réduit à pg_catalog.
--
-- Pourquoi 6 : « all » donne CREATE sur public et le droit de créer des
-- schémas, sans réglage plus fin par l'API. Un stats_writer compromis peut y
-- poser une fonction, ou un schéma au nom de l'admin, que tet_admin résoudrait
-- avant le reste et exécuterait avec ses droits. En tet_admin sur cette base,
-- les noms se qualifient donc (public.collectivite, \dt public.*). Reste à sa
-- charge : ni lire ni écrire en admin dans une table de stats_writer. Son
-- propriétaire peut y poser un trigger ou une politique RLS, ou la remplacer
-- par une vue, dont le code s'exécuterait avec les droits de l'admin. Les
-- lire en mcp_reader.
--
-- Idempotent. À rejouer après une restauration de la base (les tables
-- restaurées reviennent à tet_admin) ou quand la liste change.

\set ON_ERROR_STOP on
BEGIN;
-- stats_writer peut créer dans public : aucun nom non qualifié ne doit s'y
-- résoudre pendant que tet_admin exécute ce script.
SET LOCAL search_path = pg_catalog, pg_temp;

CREATE TEMP TABLE tables_recalculees (nom name PRIMARY KEY) ON COMMIT DROP;
INSERT INTO tables_recalculees VALUES
  ('action_definition'),
  ('activite_semaine'),
  ('airtable_sync'),
  ('airtable_sync_semaine'),
  ('audit'),
  ('auditeur'),
  ('bizdev_A_F_contact'),
  ('bizdev_note_de_suivi_contact'),
  ('calendly_events'),
  ('calendly_invitees'),
  ('collectivite'),
  ('cot'),
  ('crisp_conversation'),
  ('crisp_nb_conversation'),
  ('crisp_nb_message'),
  ('crisp_rating'),
  ('crisp_temps_reponse'),
  ('crisp_temps_resoluton'),
  ('ct_actives'),
  ('derniere_connexion'),
  ('evenements_airtable'),
  ('evolution_ind_od'),
  ('evolution_ind_pers'),
  ('evolution_labellisation'),
  ('fa_distrib'),
  ('fa_sharing'),
  ('feature_catalogue'),
  ('feature_usage'),
  ('fiche_action_plan'),
  ('ind_od_producteur_indicateur'),
  ('indicateur_definition'),
  ('indicateurs_od'),
  ('labellisation'),
  ('labellisation_region'),
  ('labellisation_stock_evolution'),
  ('nb_fap_13'),
  ('nb_fap_52'),
  ('nb_fap_pilote_13'),
  ('nb_fap_pilote_52'),
  ('note_fiche_historique'),
  ('note_fiche_historique_backup'),
  ('note_plan_historique'),
  ('note_plan_historique_backup'),
  ('note_plan_semaine'),
  ('notion_ticket'),
  ('nps'),
  ('nps_cumule'),
  ('nps_mensuel'),
  ('pap_date_passage'),
  ('pap_statut_5_fiches_modifiees_13_semaines'),
  ('pap_statut_5_fiches_modifiees_52_semaines'),
  ('passage_pap_region'),
  ('pipeline'),
  ('plan_distrib'),
  ('score_snapshot'),
  ('stats_hero_section_site'),
  ('statut_fiche_13_semaines'),
  ('statut_fiche_52_semaines'),
  ('taux_contact_support'),
  ('user_actif_12_mois'),
  ('user_actifs_ct_mois'),
  ('utilisateurs'),
  ('utilisateurs_droits'),
  ('visite_annuelle');

-- 1. Membre de stats_writer.
SELECT format('GRANT stats_writer TO %I', current_user)
WHERE NOT pg_has_role(current_user, 'stats_writer', 'SET')
\gexec

-- 2. CREATE sur public : requis pour recevoir une table, et pour la recréer.
--    public appartient à _rdb_superadmin, tet_admin ne peut pas l'accorder :
--    il vient du privilège RDB « all » de stats_writer (main.tf).
DO $$ BEGIN
  IF NOT has_schema_privilege('stats_writer', 'public', 'CREATE') THEN
    RAISE EXCEPTION 'stats_writer n''a pas CREATE sur public : appliquer d''abord son privilège RDB « all » (terraform -chdir=infra/data apply -replace=scaleway_rdb_privilege.stats_writer)';
  END IF;
END $$;

-- 3. Propriété des tables recalculées. Une table absente (run interrompu
--    entre DROP et CREATE) est passée : stats_writer la recréera à lui.
SELECT format('ALTER TABLE %s OWNER TO stats_writer', c.oid::regclass)
FROM pg_class c
WHERE c.relnamespace = 'public'::regnamespace
  AND c.relkind IN ('r', 'p')
  AND c.relname IN (SELECT nom FROM tables_recalculees)
  AND pg_get_userbyid(c.relowner) <> 'stats_writer'
\gexec

-- 4. Lecteurs des tables que stats_writer créera.
ALTER DEFAULT PRIVILEGES FOR ROLE stats_writer IN SCHEMA public
  GRANT SELECT ON TABLES TO mcp_reader, backend_reader;
-- Et de celles qu'il possède déjà : un GRANT posé à la main a pu manquer.
SELECT format('GRANT SELECT ON %s TO mcp_reader, backend_reader', c.oid::regclass)
FROM pg_class c
WHERE c.relnamespace = 'public'::regnamespace
  AND c.relkind IN ('r', 'p')
  AND pg_get_userbyid(c.relowner) = 'stats_writer'
\gexec

-- 5. Le privilège « all » donne aussi TRUNCATE, REFERENCES et TRIGGER sur les
--    tables restées à tet_admin : un trigger posé par stats_writer s'y
--    exécuterait avec les droits de qui écrit dans la table. Il n'y garde que
--    lecture et écriture.
--    Tous schémas : « all » couvre aussi le miroir prod_anon et sauvegardes.
SELECT format('REVOKE TRUNCATE, REFERENCES, TRIGGER ON %s FROM stats_writer', c.oid::regclass)
FROM pg_class c
WHERE c.relkind IN ('r', 'p')
  AND pg_get_userbyid(c.relowner) = current_user
\gexec

SELECT format('⚠ %s table(s) de %s où stats_writer garde TRUNCATE, REFERENCES ou TRIGGER : %s',
  count(*), current_user, string_agg(c.oid::regclass::text, ', '))
FROM pg_class c
WHERE c.relkind IN ('r', 'p')
  AND pg_get_userbyid(c.relowner) = current_user
  AND has_table_privilege('stats_writer', c.oid, 'TRUNCATE, REFERENCES, TRIGGER')
HAVING count(*) > 0;

-- 6. Sessions de l'admin sur cette base : search_path sans public ni schéma à
--    son nom, que stats_writer peut désormais créer. Un nom non qualifié ne
--    s'y résout plus qu'aux objets de pg_catalog. Pour l'annuler :
--    ALTER ROLE … IN DATABASE … RESET search_path.
SELECT format('ALTER ROLE %I IN DATABASE %I SET search_path = pg_catalog', current_user, current_database())
\gexec

-- Une table absente ne bloque pas (cf. 3), mais se signale : si elle a changé
-- de nom, la liste est à corriger.
SELECT format('%s %s table(s) de public à stats_writer sur %s attendue(s) ; absentes : %s',
  CASE WHEN count(c.oid) = count(*) THEN '✓' ELSE '⚠' END,
  count(c.oid), count(*), coalesce(string_agg(t.nom, ', ') FILTER (WHERE c.oid IS NULL), 'aucune'))
FROM tables_recalculees t
LEFT JOIN pg_class c ON c.relname = t.nom
  AND c.relnamespace = 'public'::regnamespace
  AND pg_get_userbyid(c.relowner) = 'stats_writer';

COMMIT;
