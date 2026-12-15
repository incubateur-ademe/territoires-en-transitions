do $$
declare
    supra constant uuid := '33333333-5a9a-4bfc-a000-000000000001';
    v_petr integer;
    v_demarche integer;
    v_plan integer;
    v_axe_batiment integer;
    v_axe_logements integer;
    v_axe_patrimoine integer;
    v_axe_mobilites integer;
    v_axe_agriculture integer;
    v_axe_enr integer;
    v_metadonnee_demo integer;
    v_metadonnee integer;
begin
    select id into v_petr from public.collectivite where siren = '200050938';
    select id into v_demarche
    from public.demarche
    where collectivite_id = v_petr and type = 'pcaet' and status = 'publie'
    order by id
    limit 1;
    if v_demarche is null
        or exists (select 1 from public.demarche_plan_action where demarche_id = v_demarche) then
        return;
    end if;

    insert into public.axe (nom, collectivite_id, parent, modified_by, type, date_debut, date_fin)
    values ('Programme d''actions du PCAET 2020-2026', v_petr, null, supra, 4, '2020-02-10', '2026-12-31')
    returning id into v_plan;
    update public.axe set plan = v_plan where id = v_plan;

    insert into public.axe (nom, collectivite_id, parent, plan, modified_by)
    values ('1 - Bâtiment et habitat', v_petr, v_plan, v_plan, supra)
    returning id into v_axe_batiment;
    insert into public.axe (nom, collectivite_id, parent, plan, modified_by)
    values ('1.1 - Rénovation des logements', v_petr, v_axe_batiment, v_plan, supra)
    returning id into v_axe_logements;
    insert into public.axe (nom, collectivite_id, parent, plan, modified_by)
    values ('1.2 - Patrimoine public', v_petr, v_axe_batiment, v_plan, supra)
    returning id into v_axe_patrimoine;
    insert into public.axe (nom, collectivite_id, parent, plan, modified_by)
    values ('2 - Mobilités rurales', v_petr, v_plan, v_plan, supra)
    returning id into v_axe_mobilites;
    insert into public.axe (nom, collectivite_id, parent, plan, modified_by)
    values ('3 - Agriculture et forêt', v_petr, v_plan, v_plan, supra)
    returning id into v_axe_agriculture;
    insert into public.axe (nom, collectivite_id, parent, plan, modified_by)
    values ('4 - Énergies renouvelables', v_petr, v_plan, v_plan, supra)
    returning id into v_axe_enr;

    insert into public.demarche_plan_action (demarche_id, plan_action_id, created_by)
    values (v_demarche, v_plan, supra);

    insert into public.personne_tag (nom, collectivite_id, created_by)
    values ('Service Transition écologique', v_petr, supra),
           ('Chargée de mission mobilité', v_petr, supra),
           ('Chambre d''agriculture de l''Aude', v_petr, supra)
    on conflict do nothing;

    create temporary table recette_fiche (
        cle text primary key,
        axe integer,
        pilote text,
        id integer
    ) on commit drop;
    insert into recette_fiche (cle, axe, pilote)
    values ('ecorenov', v_axe_logements, 'Service Transition écologique'),
           ('precarite', v_axe_logements, 'Service Transition écologique'),
           ('ecoles', v_axe_patrimoine, 'Service Transition écologique'),
           ('eclairage', v_axe_patrimoine, null),
           ('covoiturage', v_axe_mobilites, 'Chargée de mission mobilité'),
           ('transport-demande', v_axe_mobilites, 'Chargée de mission mobilité'),
           ('haies', v_axe_agriculture, 'Chambre d''agriculture de l''Aude'),
           ('circuits-courts', v_axe_agriculture, 'Chambre d''agriculture de l''Aude'),
           ('photovoltaique', v_axe_enr, 'Service Transition écologique'),
           ('methanisation', v_axe_enr, null);

    alter table public.fiche_action disable trigger save_history;
    with nouvelles as (
        insert into public.fiche_action (titre, collectivite_id, statut, niveau_priorite, jauge, restreint,
                                         date_debut, date_fin_provisoire, created_by, modified_by)
        select f.titre, v_petr, f.statut::public.fiche_action_statuts, f.priorite::public.fiche_action_niveaux_priorite,
               f.jauge, f.restreint, f.date_debut::timestamptz, f.date_fin::timestamptz, supra, supra
        from (values
            ('ecorenov', 'Ouvrir un guichet unique de la rénovation énergétique', 'En cours', 'Élevé', 55, false, '2020-09-01', '2026-12-31'),
            ('precarite', 'Repérer et accompagner les ménages en précarité énergétique', 'En retard', 'Élevé', 20, false, '2021-01-01', '2025-12-31'),
            ('ecoles', 'Rénover les écoles et salles des fêtes communales', 'En cours', 'Moyen', 40, false, '2021-03-01', '2026-06-30'),
            ('eclairage', 'Moderniser l''éclairage public en LED', 'Réalisé', 'Moyen', 100, false, '2020-06-01', '2023-12-31'),
            ('covoiturage', 'Créer un réseau d''aires de covoiturage', 'En cours', 'Élevé', 65, false, '2021-01-01', '2025-12-31'),
            ('transport-demande', 'Lancer un transport à la demande intercommunal', 'À venir', 'Moyen', 0, false, '2025-01-01', '2026-12-31'),
            ('haies', 'Replanter 50 km de haies bocagères', 'En cours', 'Moyen', 35, false, '2020-11-01', '2026-03-31'),
            ('circuits-courts', 'Approvisionner la restauration collective en produits locaux', 'A discuter', 'Bas', 10, false, null, null),
            ('photovoltaique', 'Équiper de panneaux solaires les toitures publiques', 'En pause', 'Élevé', 30, false, '2022-01-01', '2026-12-31'),
            ('methanisation', 'Étudier une unité de méthanisation territoriale', 'Bloqué', 'Bas', 15, true, '2023-01-01', '2026-12-31')
        ) as f (cle, titre, statut, priorite, jauge, restreint, date_debut, date_fin)
        returning id, titre
    )
    update recette_fiche r
    set id = n.id
    from nouvelles n
    join (values
        ('ecorenov', 'Ouvrir un guichet unique de la rénovation énergétique'),
        ('precarite', 'Repérer et accompagner les ménages en précarité énergétique'),
        ('ecoles', 'Rénover les écoles et salles des fêtes communales'),
        ('eclairage', 'Moderniser l''éclairage public en LED'),
        ('covoiturage', 'Créer un réseau d''aires de covoiturage'),
        ('transport-demande', 'Lancer un transport à la demande intercommunal'),
        ('haies', 'Replanter 50 km de haies bocagères'),
        ('circuits-courts', 'Approvisionner la restauration collective en produits locaux'),
        ('photovoltaique', 'Équiper de panneaux solaires les toitures publiques'),
        ('methanisation', 'Étudier une unité de méthanisation territoriale')
    ) as t (cle, titre) on t.titre = n.titre
    where r.cle = t.cle;
    alter table public.fiche_action enable trigger save_history;

    insert into public.fiche_action_axe (fiche_id, axe_id, created_by)
    select id, axe, supra from recette_fiche;

    insert into public.fiche_action_pilote (fiche_id, tag_id, created_by)
    select r.id, t.id, supra
    from recette_fiche r
    join public.personne_tag t on t.nom = r.pilote and t.collectivite_id = v_petr;

    select m.metadonnee_id into v_metadonnee_demo
    from public.demarche_pcaet_source_metadonnee m
    join public.demarche d on d.id = m.demarche_id
    where d.collectivite_id = 1 and d.type = 'pcaet' and m.collectivite_id = 1
    limit 1;
    if v_metadonnee_demo is not null then
        insert into public.indicateur_source_metadonnee (source_id, date_version, diffuseur)
        values ('pcaet-collectivite', '2020-02-10', 'Territoires en Transitions')
        returning id into v_metadonnee;
        insert into public.demarche_pcaet_source_metadonnee (demarche_id, collectivite_id, metadonnee_id)
        values (v_demarche, v_petr, v_metadonnee)
        on conflict (demarche_id, collectivite_id) do update set metadonnee_id = excluded.metadonnee_id;
        insert into public.indicateur_valeur (indicateur_id, collectivite_id, date_valeur, periodicite,
                                              metadonnee_id, resultat, resultat_commentaire,
                                              objectif, objectif_commentaire)
        select indicateur_id, v_petr, date_valeur, periodicite, v_metadonnee, resultat,
               resultat_commentaire, objectif, objectif_commentaire
        from public.indicateur_valeur
        where collectivite_id = 1 and metadonnee_id = v_metadonnee_demo;
    end if;

    insert into labellisation.bibliotheque_fichier (collectivite_id, hash, filename)
    select v_petr, 'recette-pcaet-' || p.document_id, p.filename
    from (values
        ('pcaet_deliberation_engagement', 'deliberation-engagement-2017.pdf'),
        ('pcaet_diagnostic', 'diagnostic-territorial.pdf'),
        ('pcaet_strategie_territoriale', 'strategie-territoriale.pdf'),
        ('pcaet_plan_actions', 'programme-actions.pdf'),
        ('pcaet_dispositif_suivi_evaluation', 'dispositif-suivi-evaluation.pdf'),
        ('pcaet_ees', 'evaluation-environnementale-strategique.pdf'),
        ('pcaet_deliberation_arret', 'deliberation-arret-2019.pdf'),
        ('pcaet_memoire_reponse_avis', 'memoire-reponse-avis.pdf'),
        ('pcaet_synthese_consultation_publique', 'synthese-consultation-publique.pdf'),
        ('pcaet_deliberation_adoption', 'deliberation-adoption-2020.pdf')
    ) as p (document_id, filename)
    on conflict do nothing;

    insert into public.demarche_document (collectivite_id, demarche_id, document_id, etape, fichier_id, modified_by)
    select v_petr, v_demarche, p.document_id, p.etape, f.id, supra
    from (values
        ('pcaet_deliberation_engagement', 'amont'),
        ('pcaet_diagnostic', 'amont'),
        ('pcaet_strategie_territoriale', 'amont'),
        ('pcaet_plan_actions', 'amont'),
        ('pcaet_dispositif_suivi_evaluation', 'amont'),
        ('pcaet_ees', 'amont'),
        ('pcaet_deliberation_arret', 'amont'),
        ('pcaet_memoire_reponse_avis', 'aval'),
        ('pcaet_synthese_consultation_publique', 'aval'),
        ('pcaet_deliberation_adoption', 'aval')
    ) as p (document_id, etape)
    join labellisation.bibliotheque_fichier f
        on f.collectivite_id = v_petr and f.hash = 'recette-pcaet-' || p.document_id
    on conflict do nothing;
end;
$$;

do $$
declare
    supra uuid;
    v_petr integer;
    v_rare integer;
    v_insee integer;
    v_id integer;
    rec record;
begin
    select id into v_petr from public.collectivite where siren = '200050938' and type = 'epci';
    select id into supra from auth.users where email = 'supra@dodo.com';
    if v_petr is null or supra is null or exists (
        select 1 from public.axe
        where collectivite_id = v_petr and parent is null and nom = 'Plan de mobilité rurale 2024-2030'
    ) then
        return;
    end if;
    perform set_config('request.jwt.claim.sub', supra::text, true);
    perform set_config('request.jwt.claims', json_build_object('sub', supra)::text, true);

    create temporary table r_compte (
        id uuid primary key, email text, prenom text, nom text, niveau text,
        fonction text, details text, champ text[], referent boolean
    ) on commit drop;
    insert into r_compte values
        (supra, 'supra@dodo.com', null, null, null, 'technique', 'Chargé de mission PCAET', array['cae', 'eci'], true),
        ('44444444-5a9a-4bfc-a000-000000000001', 'petr.edition@dodo.com', 'Édith', 'Lauragais', 'edition',
         'politique', 'Vice-présidente à la transition écologique', array['cae'], true),
        ('44444444-5a9a-4bfc-a000-000000000002', 'petr.fiches@dodo.com', 'Fabien', 'Lauragais', 'edition_fiches_indicateurs',
         'technique', 'Chargé de mission mobilité', array['cae'], false),
        ('44444444-5a9a-4bfc-a000-000000000003', 'petr.lecture@dodo.com', 'Léa', 'Lauragais', 'lecture',
         'partenaire', 'Conseillère à l''ALEC du Lauragais', array['eci'], false);

    insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                            confirmation_token, recovery_token, email_change_token_new, email_change,
                            last_sign_in_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                            phone_change, phone_change_token, email_change_token_current,
                            email_change_confirm_status, reauthentication_token)
    select '00000000-0000-0000-0000-000000000000', c.id, 'authenticated', 'authenticated', c.email,
           s.encrypted_password, now(), '', '', '', '', now(),
           '{"provider": "email", "providers": ["email"]}', '{}', now(), now(), '', '', '', 0, ''
    from r_compte c
    join auth.users s on s.id = supra
    where c.id <> supra
    on conflict (id) do nothing;

    update public.dcp d
    set prenom = c.prenom, nom = c.nom, cgu_acceptees_le = now()
    from r_compte c
    where d.user_id = c.id and c.id <> supra;
    update public.utilisateur_verifie v
    set verifie = true
    from r_compte c
    where v.user_id = c.id and c.id <> supra;

    insert into public.private_utilisateur_droit (user_id, collectivite_id, niveau_acces, active)
    select id, v_petr, niveau::public.niveau_acces, true
    from r_compte
    where niveau is not null
    on conflict (user_id, collectivite_id) do nothing;

    insert into public.private_collectivite_membre (user_id, collectivite_id, fonction, details_fonction,
                                                    champ_intervention, est_referent)
    select id, v_petr, fonction::public.membre_fonction, details, champ::public.referentiel[], referent
    from r_compte
    on conflict (collectivite_id, user_id) do nothing;

    insert into public.personne_tag (nom, collectivite_id, created_by)
    select n, v_petr, supra
    from unnest(array['Élu référent climat', 'Chargé de mission alimentation', 'Bureau d''études Mobilités Sud',
                      'Service Transition écologique', 'Chargée de mission mobilité',
                      'Chambre d''agriculture de l''Aude']) n
    on conflict do nothing;
    insert into public.service_tag (nom, collectivite_id, created_by)
    select n, v_petr, supra
    from unnest(array['Pôle Aménagement', 'Service Mobilité', 'Service Agriculture et alimentation',
                      'Service Communication', 'Direction générale']) n
    on conflict do nothing;
    insert into public.partenaire_tag (nom, collectivite_id, created_by)
    select n, v_petr, supra
    from unnest(array['ADEME Occitanie', 'Région Occitanie', 'Département de l''Aude', 'SYADEN',
                      'ALEC du Lauragais', 'Chambre d''agriculture de l''Aude']) n
    where not exists (select 1 from public.partenaire_tag t where t.collectivite_id = v_petr and t.nom = n);
    insert into public.structure_tag (nom, collectivite_id, created_by)
    select n, v_petr, supra
    from unnest(array['PETR du Pays Lauragais', 'CC Castelnaudary Lauragais Audois',
                      'CC Piège Lauragais Malepère', 'CC Terres du Lauragais']) n
    where not exists (select 1 from public.structure_tag t where t.collectivite_id = v_petr and t.nom = n);
    insert into public.financeur_tag (nom, collectivite_id, created_by)
    select n, v_petr, supra
    from unnest(array['ADEME', 'Région Occitanie', 'Europe (FEDER)', 'État (DSIL)', 'Banque des Territoires']) n
    where not exists (select 1 from public.financeur_tag t where t.collectivite_id = v_petr and t.nom = n);
    insert into public.libre_tag (nom, collectivite_id, created_by)
    select n, v_petr, supra
    from unnest(array['Contrat de relance', 'Priorité des élus 2025', 'Fonds vert']) n
    where not exists (select 1 from public.libre_tag t where t.collectivite_id = v_petr and t.nom = n);
    insert into public.instance_de_gouvernance_tag (nom, collectivite_id, created_by)
    select n, v_petr, supra
    from unnest(array['Comité de pilotage PCAET', 'Conseil de développement', 'Commission mobilité']) n
    where not exists (select 1 from public.instance_de_gouvernance_tag t where t.collectivite_id = v_petr and t.nom = n);

    create temporary table r_axe (
        ordre serial, cle text primary key, plan_cle text, parent_cle text, nom text,
        type_nom text, debut date, fin date, description text, id integer
    ) on commit drop;
    insert into r_axe (cle, plan_cle, parent_cle, nom, type_nom, debut, fin, description) values
        ('mob', null, null, 'Plan de mobilité rurale 2024-2030', 'Plan Mobilité', '2024-01-01', '2030-12-31',
         'Plan de mobilité simplifié du Pays Lauragais, adopté en comité syndical le 12 mars 2024.'),
        ('mob-1', 'mob', 'mob', '1 - Transports collectifs et partagés', null, null, null,
         'Offrir une alternative à la voiture individuelle pour les trajets du quotidien.'),
        ('mob-1.1', 'mob', 'mob-1', '1.1 - Transport à la demande', null, null, null, null),
        ('mob-1.2', 'mob', 'mob-1', '1.2 - Covoiturage et autopartage', null, null, null, null),
        ('mob-2', 'mob', 'mob', '2 - Vélo et marche', null, null, null, null),
        ('mob-3', 'mob', 'mob', '3 - Véhicules à faibles émissions', null, null, null, null),
        ('mob-4', 'mob', 'mob', '4 - Logistique et fret', null, null, null, null),
        ('pat', null, null, 'Projet alimentaire territorial du Lauragais', 'Plan Agriculture/Alimentation', '2023-01-01', '2028-12-31',
         'Reconnu par le ministère de l''Agriculture en 2023.'),
        ('pat-1', 'pat', 'pat', '1 - Production agricole durable', null, null, null, null),
        ('pat-2', 'pat', 'pat', '2 - Restauration collective', null, null, null, null),
        ('pat-3', 'pat', 'pat', '3 - Sensibilisation et lutte contre le gaspillage', null, null, null, null),
        ('adapt', null, null, 'Plan d''adaptation au changement climatique', 'Autre thématique', null, null, null);

    for rec in select * from r_axe order by ordre loop
        insert into public.axe (nom, collectivite_id, parent, plan, modified_by, type, date_debut, date_fin, description)
        values (rec.nom, v_petr,
                (select id from r_axe where cle = rec.parent_cle),
                (select id from r_axe where cle = rec.plan_cle),
                supra, (select t.id from public.plan_action_type t where t.type = rec.type_nom order by t.id limit 1),
                rec.debut, rec.fin, rec.description)
        returning id into v_id;
        update r_axe set id = v_id where cle = rec.cle;
    end loop;
    update public.axe a set plan = a.id from r_axe r where r.id = a.id and r.plan_cle is null;

    insert into public.plan_pilote (plan_id, tag_id, user_id, created_at, created_by)
    select p.id, t.id, u.id, now(), supra
    from (values
        ('mob', null, 'petr.fiches@dodo.com'),
        ('mob', 'Chargée de mission mobilité', null),
        ('pat', 'Chargé de mission alimentation', null),
        ('adapt', null, 'supra@dodo.com')
    ) as v (plan_cle, tag, email)
    join r_axe p on p.cle = v.plan_cle
    left join public.personne_tag t on t.collectivite_id = v_petr and t.nom = v.tag
    left join auth.users u on u.email = v.email;
    insert into public.plan_referent (plan_id, tag_id, user_id, created_at, created_by)
    select p.id, t.id, u.id, now(), supra
    from (values
        ('mob', null, 'petr.edition@dodo.com'),
        ('pat', 'Élu référent climat', null)
    ) as v (plan_cle, tag, email)
    join r_axe p on p.cle = v.plan_cle
    left join public.personne_tag t on t.collectivite_id = v_petr and t.nom = v.tag
    left join auth.users u on u.email = v.email;

    insert into public.plan_pilote (plan_id, user_id, created_at, created_by)
    select a.id, supra, now(), supra
    from public.axe a
    where a.collectivite_id = v_petr and a.parent is null
      and a.nom = 'Programme d''actions du PCAET 2020-2026'
      and not exists (select 1 from public.plan_pilote p where p.plan_id = a.id);
    insert into public.plan_referent (plan_id, user_id, created_at, created_by)
    select a.id, '44444444-5a9a-4bfc-a000-000000000001', now(), supra
    from public.axe a
    where a.collectivite_id = v_petr and a.parent is null
      and a.nom = 'Programme d''actions du PCAET 2020-2026'
      and not exists (select 1 from public.plan_referent p where p.plan_id = a.id);

    create temporary table r_fiche (
        cle text primary key, axe_cle text, parent_cle text, titre text, statut text, priorite text,
        jauge integer, restreint boolean, debut date, fin date, continue boolean, temps integer,
        description text, objectifs text, ressources text, financements text, budget numeric,
        cibles text[], resultats text[], piliers text[], participation_type text,
        instance text, existe boolean not null default false, pcaet boolean not null default false, id integer
    ) on commit drop;
    insert into r_fiche (cle, axe_cle, parent_cle, titre, statut, priorite, jauge, restreint, debut, fin, continue, temps, description, objectifs, ressources, financements, budget, cibles, resultats, piliers, participation_type, instance) values
        ('ecorenov', null, null, 'Ouvrir un guichet unique de la rénovation énergétique', null, null, null, null, null, null, false, 4, 'Un guichet France Rénov'' unique pour les 4 communautés de communes : accueil, visite à domicile, suivi des travaux.', 'Accompagner 600 ménages par an d''ici 2026.', '2 conseillers France Rénov'' à temps plein, un logiciel de suivi partagé avec l''ALEC.', 'Programme SARE puis Pacte territorial France Rénov''.', 180000, array['Grand public et associations', 'Acteurs économiques du secteur secondaire'], array['Réduction des consommations énergétiques', 'Efficacité énergétique'], null, 'information', 'Comité de pilotage PCAET'),
        ('precarite', null, null, 'Repérer et accompagner les ménages en précarité énergétique', null, null, null, null, null, null, null, 3, 'Repérage par les CCAS et les travailleurs sociaux, visites à domicile, petits équipements économes.', 'Repérer 150 ménages par an.', null, null, 45000, array['Grand public et associations'], array['Amélioration de la qualité de vie'], null, 'pas-de-participation', null),
        ('ecoles', null, null, 'Rénover les écoles et salles des fêtes communales', null, null, null, null, null, null, null, 4, 'Programme pluriannuel de rénovation globale du patrimoine bâti des communes de moins de 2 000 habitants.', 'Réduire de 40 % la consommation des bâtiments rénovés.', null, 'DSIL et fonds vert.', 1200000, array['Collectivité elle-même', 'Autres collectivités du territoire'], array['Réduction des consommations énergétiques'], null, null, null),
        ('eclairage', null, null, 'Moderniser l''éclairage public en LED', null, null, null, null, null, null, null, 2, 'Remplacement de 4 200 points lumineux et extinction en cœur de nuit.', null, null, null, 850000, array['Collectivité elle-même'], array['Sobriété énergétique', 'Préservation de la biodiversité'], null, 'consultation', null),
        ('covoiturage', null, null, 'Créer un réseau d''aires de covoiturage', null, null, null, null, null, null, null, 3, 'Douze aires aménagées près des échangeurs de l''A61 et des gares.', 'Douze aires ouvertes fin 2025.', null, null, 640000, array['Grand public et associations', 'Agents'], array['Réduction des émissions de gaz à effet de serre'], null, 'concertation', 'Commission mobilité'),
        ('haies', null, null, 'Replanter 50 km de haies bocagères', null, null, null, null, null, null, null, 4, 'Plantation avec les agriculteurs volontaires, plants d''essences locales labellisés Végétal local.', '50 km plantés en 2026.', null, null, 220000, array['Acteurs économiques du secteur primaire'], array['Préservation de la biodiversité', 'Adaptation au changement climatique'], null, 'co-construction', null),
        ('photovoltaique', null, null, 'Équiper de panneaux solaires les toitures publiques', null, null, null, null, null, null, null, 3, 'Cadastre solaire puis tiers-investissement avec une société citoyenne.', '5 MWc installés.', null, null, 2500000, array['Collectivité elle-même'], array['Développement des énergies renouvelables'], null, null, null),
        ('tad', 'mob-1.1', null, 'Déployer le transport à la demande sur les quatre communautés de communes', 'En cours', 'Élevé', 45, false, '2024-03-01', '2026-06-30', false, 3, 'Réservation par téléphone ou application, rabattement vers les gares de Castelnaudary et Villefranche.', '30 000 trajets par an en 2026.', 'Un chargé de mission, un marché de prestation de transport.', 'Région Occitanie au titre de la compétence mobilité déléguée.', 420000, array['Grand public et associations', 'Public Scolaire'], array['Réduction des émissions de gaz à effet de serre', 'Amélioration de la qualité de vie'], null, 'consultation', 'Commission mobilité'),
        ('tad-etude', null, 'tad', 'Étude des besoins de déplacement', 'Réalisé', 'Moyen', 100, false, '2024-03-01', '2024-09-30', false, 2, null, null, null, null, 35000, null, null, null, null, null),
        ('tad-marche', null, 'tad', 'Passer le marché de transport', 'En cours', 'Élevé', 60, false, '2024-10-01', '2025-06-30', false, 2, null, null, null, null, null, null, null, null, null, null),
        ('tad-com', null, 'tad', 'Faire connaître le service', 'À venir', 'Bas', 0, false, '2025-09-01', null, false, 1, null, null, null, null, null, null, null, null, null, null),
        ('tad-solidaire', 'mob-1.1', null, 'Ouvrir une offre de transport solidaire pour les personnes âgées', 'A discuter', 'Moyen', 5, false, null, null, false, 1, 'Chauffeurs bénévoles coordonnés par les centres sociaux.', null, null, null, null, array['Grand public et associations'], array['Amélioration de la qualité de vie'], null, 'co-construction', null),
        ('autopartage', 'mob-1.2', null, 'Lancer un service d''autopartage de véhicules électriques', 'En pause', 'Moyen', 20, false, '2024-06-01', '2025-12-31', false, 3, 'Dix véhicules en libre-service dans les bourgs-centres.', null, null, null, 300000, array['Grand public et associations', 'Agents'], array['Réduction des émissions de gaz à effet de serre'], null, null, null),
        ('ligne-covoit', 'mob-1.2', null, 'Créer une ligne de covoiturage express Castelnaudary - Toulouse', 'En retard', 'Élevé', 25, false, '2023-09-01', '2024-12-31', false, 3, null, '500 trajets par jour.', null, null, 250000, array['Grand public et associations'], array['Réduction des émissions de gaz à effet de serre'], null, null, null),
        ('veloroute', 'mob-2', null, 'Aménager la véloroute du canal du Midi entre les bourgs', 'En cours', 'Élevé', 55, false, '2022-01-01', '2027-12-31', false, 4, '35 km de voies vertes reliant les écoles et les gares.', '35 km ouverts en 2027.', null, 'Fonds mobilités actives, FEDER.', 3800000, array['Grand public et associations', 'Public Scolaire'], array['Réduction des émissions de gaz à effet de serre', 'Amélioration de la qualité de vie'], null, 'concertation', 'Commission mobilité'),
        ('velo-ecole', 'mob-2', null, 'Généraliser le savoir rouler à vélo dans les écoles', 'Réalisé', 'Bas', 100, false, '2022-09-01', '2024-06-30', true, 1, null, null, null, null, 12000, array['Public Scolaire'], null, null, null, null),
        ('pedibus', 'mob-2', null, 'Accompagner les communes dans la création de pédibus', 'Abandonné', 'Bas', 0, false, '2023-01-01', '2023-12-31', false, 1, 'Abandonné faute de parents volontaires.', null, null, null, null, array['Public Scolaire'], null, null, null, null),
        ('bornes', 'mob-3', null, 'Déployer les bornes de recharge publiques', 'Bloqué', 'Moyen', 15, false, '2024-01-01', '2026-12-31', false, 3, 'Schéma directeur des IRVE porté avec le SYADEN.', '120 points de charge.', null, null, 900000, array['Grand public et associations'], array['Réduction des émissions de gaz à effet de serre'], null, null, null),
        ('flotte', 'mob-3', null, 'Convertir la flotte de véhicules des collectivités', 'À venir', null, 0, true, '2025-01-01', '2028-12-31', false, 4, 'Fiche restreinte : arbitrages budgétaires en cours.', null, null, null, 640000, array['Collectivité elle-même'], null, null, null, null),
        ('legumerie', 'pat-1', null, 'Créer une légumerie pour la restauration collective', 'En cours', 'Élevé', 40, false, '2023-06-01', '2026-09-30', false, 4, 'Atelier de transformation des légumes locaux pour les cantines.', '400 tonnes de légumes locaux transformées par an.', null, 'Plan de relance, Région Occitanie.', 1100000, array['Acteurs économiques du secteur primaire', 'Public Scolaire'], array['Amélioration de la qualité de vie'], array['Approvisionnement durable'], null, 'Comité de pilotage PCAET'),
        ('installation', 'pat-1', null, 'Faciliter l''installation de maraîchers en agriculture biologique', 'En cours', 'Moyen', 30, false, '2023-01-01', '2028-12-31', true, 4, 'Espace test agricole et veille foncière avec la SAFER.', null, null, null, 150000, array['Acteurs économiques du secteur primaire'], array['Préservation de la biodiversité'], null, null, null),
        ('cantines', 'pat-2', null, 'Atteindre 50 % de produits durables dans les cantines', 'En cours', 'Élevé', 60, false, '2023-01-01', '2026-12-31', false, 3, null, 'Respecter la loi EGalim dans toutes les cantines.', null, null, 80000, array['Public Scolaire', 'Collectivité elle-même'], array['Amélioration de la qualité de vie'], array['Approvisionnement durable', 'Consommation responsable'], 'information', null),
        ('gaspillage', 'pat-3', null, 'Réduire le gaspillage alimentaire dans les cantines', 'Réalisé', 'Moyen', 100, false, '2023-01-01', '2024-12-31', false, 2, 'Pesées, menus ajustés, tables de tri.', null, null, null, 15000, array['Public Scolaire'], array['Réduction des déchets'], array['Consommation responsable', 'Allongement de la durée d’usage'], null, null),
        ('marches', 'pat-3', null, 'Animer un défi Familles à alimentation positive', 'À venir', 'Bas', 0, false, '2026-01-01', '2026-06-30', false, 1, null, null, null, null, 8000, array['Grand public et associations'], null, null, 'co-construction', 'Conseil de développement'),
        ('ilots', 'adapt', null, 'Désimperméabiliser et végétaliser les cours d''école', 'En cours', 'Élevé', 35, false, '2024-01-01', '2027-12-31', false, 3, 'Programme d''îlots de fraîcheur avec l''Agence de l''eau.', null, null, 'Agence de l''eau Adour-Garonne.', 560000, array['Public Scolaire', 'Collectivité elle-même'], array['Adaptation au changement climatique'], null, 'co-construction', null),
        ('eau', 'adapt', null, 'Sécuriser la ressource en eau potable', null, null, 0, false, null, null, false, 4, 'Fiche sans statut ni priorité, pour tester les cas vides.', null, null, null, null, null, null, null, null, null),
        ('comm', null, null, 'Lancer une campagne de communication sur le PCAET', 'En cours', 'Moyen', 50, false, '2025-01-01', '2025-12-31', false, 1, 'Fiche non classée : rattachée à aucun plan.', null, null, null, 25000, array['Grand public et associations', 'Elus locaux'], null, null, 'information', null),
        ('formation-elus', null, null, 'Former les élus aux enjeux climat', 'À venir', 'Bas', 0, false, '2026-01-01', '2026-06-30', false, 1, null, null, null, null, null, array['Elus locaux'], null, null, null, null),
        ('budget-vert', null, null, 'Expérimenter un budget vert sur le budget 2026', 'A discuter', 'Élevé', 0, true, null, null, false, 2, 'Fiche non classée et restreinte.', null, null, null, null, array['Agents'], null, null, null, null);

    update r_fiche
    set pcaet = true
    where cle in ('ecorenov', 'precarite', 'ecoles', 'eclairage', 'covoiturage', 'haies', 'photovoltaique');
    update r_fiche r
    set id = f.id, existe = true
    from public.fiche_action f
    where f.collectivite_id = v_petr and f.titre = r.titre and not coalesce(f.deleted, false);

    alter table public.fiche_action disable trigger save_history;
    for rec in select * from r_fiche where not existe and not pcaet order by parent_cle is not null, cle loop
        insert into public.fiche_action (titre, collectivite_id, statut, niveau_priorite, jauge, restreint,
                                         date_debut, date_fin_provisoire, amelioration_continue,
                                         temps_de_mise_en_oeuvre_id, description, objectifs, ressources,
                                         financements, budget_previsionnel, cibles, resultats_attendus,
                                         piliers_eci, participation_citoyenne, participation_citoyenne_type,
                                         instance_gouvernance, parent_id, created_by, modified_by)
        values (rec.titre, v_petr, rec.statut::public.fiche_action_statuts,
                rec.priorite::public.fiche_action_niveaux_priorite, coalesce(rec.jauge, 0), coalesce(rec.restreint, false),
                rec.debut, rec.fin, rec.continue, rec.temps, rec.description, rec.objectifs, rec.ressources, rec.financements,
                rec.budget, rec.cibles, rec.resultats::public.fiche_action_resultats_attendus[],
                rec.piliers::public.fiche_action_piliers_eci[], rec.participation_type, rec.participation_type, rec.instance,
                (select p.id from r_fiche p where p.cle = rec.parent_cle), supra, supra)
        returning id into v_id;
        update r_fiche set id = v_id where cle = rec.cle;
    end loop;

    update public.fiche_action a
    set description = coalesce(r.description, a.description),
        objectifs = coalesce(r.objectifs, a.objectifs),
        ressources = coalesce(r.ressources, a.ressources),
        financements = coalesce(r.financements, a.financements),
        budget_previsionnel = coalesce(r.budget, a.budget_previsionnel),
        cibles = coalesce(r.cibles, a.cibles),
        resultats_attendus = coalesce(r.resultats::public.fiche_action_resultats_attendus[], a.resultats_attendus),
        participation_citoyenne = coalesce(r.participation_type, a.participation_citoyenne),
        participation_citoyenne_type = coalesce(r.participation_type, a.participation_citoyenne_type),
        instance_gouvernance = coalesce(r.instance, a.instance_gouvernance),
        amelioration_continue = coalesce(r.continue, a.amelioration_continue),
        temps_de_mise_en_oeuvre_id = coalesce(r.temps, a.temps_de_mise_en_oeuvre_id),
        modified_by = supra
    from r_fiche r
    where r.existe and r.id = a.id;
    alter table public.fiche_action enable trigger save_history;

    insert into public.fiche_action_axe (fiche_id, axe_id, created_by)
    select f.id, a.id, supra
    from r_fiche f
    join r_axe a on a.cle = f.axe_cle
    where not f.existe
    on conflict do nothing;

    insert into public.indicateur_definition (titre, unite, collectivite_id, precision, description, created_by, modified_by)
    select v.titre, v.unite, v_petr, v.precision, v.description, supra, supra
    from (values
        ('Haies bocagères plantées', 'km', 1, 'Linéaire cumulé planté depuis 2020, relevé par la Chambre d''agriculture.'),
        ('Ménages accompagnés par le guichet rénovation', 'ménages', 0, 'Ménages ayant bénéficié d''une visite à domicile.'),
        ('Produits durables servis en restauration collective', '%', 0, 'Part en valeur d''achat, au sens de la loi EGalim.')
    ) as v (titre, unite, precision, description)
    where not exists (
        select 1 from public.indicateur_definition d where d.collectivite_id = v_petr and d.titre = v.titre
    );

    create temporary table r_indicateur on commit drop as
    select identifiant_referentiel as cle, id
    from public.indicateur_definition
    where identifiant_referentiel is not null and collectivite_id is null
    union all
    select titre, id from public.indicateur_definition where collectivite_id = v_petr;

    create temporary table r_lien (cle text, kind text, valeur text, nombre numeric) on commit drop;
    insert into r_lien (cle, kind, valeur, nombre) values
        ('ecorenov', 'thematique', 'Urbanisme, logement, aménagement, bâtiments', null),
        ('ecorenov', 'thematique', 'Énergie et climat', null),
        ('ecorenov', 'sous_thematique', 'Rénovation énergétique', null),
        ('ecorenov', 'sous_thematique', 'Logement et habitat', null),
        ('ecorenov', 'effet', 'Réduction des consommations énergétiques', null),
        ('ecorenov', 'pilote_user', 'supra@dodo.com', null),
        ('ecorenov', 'referent_user', 'petr.edition@dodo.com', null),
        ('ecorenov', 'service', 'Pôle Aménagement', null),
        ('ecorenov', 'partenaire', 'ALEC du Lauragais', null),
        ('ecorenov', 'partenaire', 'ADEME Occitanie', null),
        ('ecorenov', 'structure', 'PETR du Pays Lauragais', null),
        ('ecorenov', 'financeur', 'ADEME', 60000),
        ('ecorenov', 'financeur', 'Région Occitanie', 40000),
        ('ecorenov', 'libre', 'Priorité des élus 2025', null),
        ('ecorenov', 'gouvernance', 'Comité de pilotage PCAET', null),
        ('ecorenov', 'mesure', 'cae_6.2.3', null),
        ('ecorenov', 'mesure', 'cae_1.2.4', null),
        ('ecorenov', 'indicateur', 'cae_8', null),
        ('ecorenov', 'indicateur', 'Ménages accompagnés par le guichet rénovation', null),
        ('ecorenov', 'secteur', 'residentiel', null),
        ('ecorenov', 'levier', 'sobriete_batiments_residentiel|sensibilisation', null),
        ('ecorenov', 'etape', 'Recruter les conseillers', 1),
        ('ecorenov', 'etape', 'Ouvrir les permanences dans les 4 CC', 1),
        ('ecorenov', 'etape', 'Signer le Pacte territorial France Rénov''', 0),
        ('ecorenov', 'note', 'Guichet ouvert en septembre, 310 ménages reçus.', 2021),
        ('ecorenov', 'note', '540 ménages accompagnés, file d''attente de 6 semaines.', 2024),
        ('ecorenov', 'note', 'Passage au Pacte territorial, objectif relevé à 600 ménages.', 2025),
        ('ecorenov', 'annexe', 'France Rénov''|https://france-renov.gouv.fr/', null),
        ('ecorenov', 'budget', 'fonctionnement|HT|2024|90000|88000', null),
        ('ecorenov', 'budget', 'fonctionnement|HT|2025|95000|61000', null),
        ('ecorenov', 'budget', 'fonctionnement|ETP|2025|2|2', null),
        ('ecorenov', 'lien_fiche', 'precarite', null),
        ('precarite', 'thematique', 'Solidarité et lien social', null),
        ('precarite', 'service', 'Direction générale', null),
        ('precarite', 'partenaire', 'Département de l''Aude', null),
        ('precarite', 'mesure', 'cae_6.2.2', null),
        ('precarite', 'note', 'Partenariat avec les CCAS signé, 80 ménages repérés.', 2024),
        ('ecoles', 'thematique', 'Urbanisme, logement, aménagement, bâtiments', null),
        ('ecoles', 'sous_thematique', 'Equipement public', null),
        ('ecoles', 'financeur', 'État (DSIL)', 300000),
        ('ecoles', 'financeur', 'Banque des Territoires', 200000),
        ('ecoles', 'structure', 'CC Castelnaudary Lauragais Audois', null),
        ('ecoles', 'mesure', 'cae_2.1.2', null),
        ('ecoles', 'mesure', 'cae_2.1.3', null),
        ('ecoles', 'indicateur', 'cae_2.a', null),
        ('ecoles', 'secteur', 'tertiaire', null),
        ('ecoles', 'budget', 'investissement|HT|2023|300000|280000', null),
        ('ecoles', 'budget', 'investissement|HT|2024|450000|390000', null),
        ('ecoles', 'budget', 'investissement|HT|2025|450000|null', null),
        ('eclairage', 'thematique', 'Énergie et climat', null),
        ('eclairage', 'sous_thematique', 'Efficacité énergétique', null),
        ('eclairage', 'mesure', 'cae_2.3.1', null),
        ('eclairage', 'partenaire', 'SYADEN', null),
        ('eclairage', 'financeur', 'Europe (FEDER)', 250000),
        ('eclairage', 'annexe', 'Bilan de l''extinction nocturne|https://www.ademe.fr/', null),
        ('covoiturage', 'thematique', 'Mobilité et transport', null),
        ('covoiturage', 'sous_thematique', 'Mobilité partagée', null),
        ('covoiturage', 'mesure', 'cae_4.3.4', null),
        ('covoiturage', 'indicateur', 'cae_1.e', null),
        ('covoiturage', 'secteur', 'transport_routier', null),
        ('covoiturage', 'levier', 'covoiturage|amenagement', null),
        ('covoiturage', 'lien_fiche', 'ligne-covoit', null),
        ('haies', 'thematique', 'Agriculture et alimentation', null),
        ('haies', 'thematique', 'Nature, environnement, air', null),
        ('haies', 'effet', 'Stockage carbone', null),
        ('haies', 'effet', 'Préservation de la biodiversité', null),
        ('haies', 'partenaire', 'Chambre d''agriculture de l''Aude', null),
        ('haies', 'financeur', 'Région Occitanie', 90000),
        ('haies', 'mesure', 'cae_6.4.2', null),
        ('haies', 'indicateur', 'Haies bocagères plantées', null),
        ('haies', 'indicateur', 'cae_63.a', null),
        ('haies', 'secteur', 'agriculture', null),
        ('haies', 'secteur', 'biodiversite', null),
        ('haies', 'levier', 'gestion_haies|financement', null),
        ('haies', 'note', '18 km plantés, sécheresse : 12 % de pertes.', 2023),
        ('haies', 'note', '27 km plantés au total.', 2024),
        ('photovoltaique', 'thematique', 'Énergie et climat', null),
        ('photovoltaique', 'sous_thematique', 'Développement des énergies renouvelables', null),
        ('photovoltaique', 'mesure', 'cae_3.2.3', null),
        ('photovoltaique', 'indicateur', 'cae_3.a', null),
        ('photovoltaique', 'secteur', 'branche_energie', null),
        ('photovoltaique', 'libre', 'Fonds vert', null),
        ('tad', 'thematique', 'Mobilité et transport', null),
        ('tad', 'effet', 'Réduction du taux de motorisation', null),
        ('tad', 'effet', 'Création de lien social', null),
        ('tad', 'pilote_user', 'petr.fiches@dodo.com', null),
        ('tad', 'pilote_tag', 'Chargée de mission mobilité', null),
        ('tad', 'referent_tag', 'Élu référent climat', null),
        ('tad', 'service', 'Service Mobilité', null),
        ('tad', 'partenaire', 'Région Occitanie', null),
        ('tad', 'structure', 'CC Terres du Lauragais', null),
        ('tad', 'structure', 'CC Piège Lauragais Malepère', null),
        ('tad', 'financeur', 'Région Occitanie', 210000),
        ('tad', 'libre', 'Contrat de relance', null),
        ('tad', 'gouvernance', 'Commission mobilité', null),
        ('tad', 'mesure', 'cae_4.3.3', null),
        ('tad', 'mesure', 'cae_1.2.2', null),
        ('tad', 'indicateur', 'cae_1.e', null),
        ('tad', 'indicateur', 'cae_2.g', null),
        ('tad', 'secteur', 'transport_routier', null),
        ('tad', 'levier', 'reduction_deplacements|planification', null),
        ('tad', 'etape', 'Étude des besoins', 1),
        ('tad', 'etape', 'Choix du prestataire', 0),
        ('tad', 'etape', 'Mise en service', 0),
        ('tad', 'note', 'Étude terminée : 4 zones de desserte retenues.', 2024),
        ('tad', 'note', 'Marché relancé après un appel d''offres infructueux.', 2025),
        ('tad', 'annexe', 'Étude des besoins de déplacement|https://www.francemobilites.fr/', null),
        ('tad', 'budget', 'investissement|HT|2024|60000|35000', null),
        ('tad', 'budget', 'fonctionnement|HT|2025|180000|null', null),
        ('tad', 'budget', 'fonctionnement|ETP|2025|1|1', null),
        ('tad', 'lien_fiche', 'tad-solidaire', null),
        ('tad', 'lien_fiche', 'covoiturage', null),
        ('tad', 'partage', '200035855', null),
        ('tad-etude', 'pilote_tag', 'Bureau d''études Mobilités Sud', null),
        ('tad-marche', 'pilote_user', 'petr.fiches@dodo.com', null),
        ('tad-com', 'service', 'Service Communication', null),
        ('tad-solidaire', 'thematique', 'Solidarité et lien social', null),
        ('tad-solidaire', 'gouvernance', 'Conseil de développement', null),
        ('autopartage', 'thematique', 'Mobilité et transport', null),
        ('autopartage', 'mesure', 'cae_4.1.1', null),
        ('autopartage', 'note', 'Suspendu dans l''attente des bornes de recharge.', 2025),
        ('ligne-covoit', 'thematique', 'Mobilité et transport', null),
        ('ligne-covoit', 'partenaire', 'Région Occitanie', null),
        ('ligne-covoit', 'financeur', 'Banque des Territoires', 80000),
        ('veloroute', 'thematique', 'Mobilité et transport', null),
        ('veloroute', 'effet', 'Bénéfique pour la santé', null),
        ('veloroute', 'pilote_tag', 'Chargée de mission mobilité', null),
        ('veloroute', 'service', 'Pôle Aménagement', null),
        ('veloroute', 'partenaire', 'Département de l''Aude', null),
        ('veloroute', 'financeur', 'Europe (FEDER)', 1200000),
        ('veloroute', 'financeur', 'État (DSIL)', 900000),
        ('veloroute', 'mesure', 'cae_4.3.2', null),
        ('veloroute', 'indicateur', 'cae_1.e', null),
        ('veloroute', 'secteur', 'transport_routier', null),
        ('veloroute', 'secteur', 'amenagement', null),
        ('veloroute', 'levier', 'velo_transport_commun|amenagement', null),
        ('veloroute', 'etape', 'Tronçon Castelnaudary - Bram', 1),
        ('veloroute', 'etape', 'Tronçon Bram - Villepinte', 0),
        ('veloroute', 'budget', 'investissement|HT|2024|1200000|1150000', null),
        ('veloroute', 'budget', 'investissement|HT|2025|1500000|700000', null),
        ('veloroute', 'budget', 'investissement|HT|2026|1100000|null', null),
        ('velo-ecole', 'mesure', 'cae_6.5.3', null),
        ('pedibus', 'thematique', 'Mobilité et transport', null),
        ('bornes', 'thematique', 'Mobilité et transport', null),
        ('bornes', 'thematique', 'Énergie et climat', null),
        ('bornes', 'partenaire', 'SYADEN', null),
        ('bornes', 'mesure', 'cae_3.1.1', null),
        ('bornes', 'levier', 'vehicules_electriques|amenagement', null),
        ('bornes', 'note', 'Bloqué : raccordements Enedis non programmés.', 2025),
        ('bornes', 'lien_fiche', 'autopartage', null),
        ('flotte', 'mesure', 'cae_4.1.2', null),
        ('legumerie', 'thematique', 'Agriculture et alimentation', null),
        ('legumerie', 'effet', 'Sécurité alimentaire', null),
        ('legumerie', 'pilote_tag', 'Chargé de mission alimentation', null),
        ('legumerie', 'service', 'Service Agriculture et alimentation', null),
        ('legumerie', 'partenaire', 'Chambre d''agriculture de l''Aude', null),
        ('legumerie', 'financeur', 'Région Occitanie', 400000),
        ('legumerie', 'financeur', 'Europe (FEDER)', 300000),
        ('legumerie', 'mesure', 'cae_6.4.1', null),
        ('legumerie', 'mesure', 'eci_2.2', null),
        ('legumerie', 'secteur', 'agriculture', null),
        ('legumerie', 'etape', 'Permis de construire', 1),
        ('legumerie', 'etape', 'Travaux', 0),
        ('legumerie', 'budget', 'investissement|HT|2025|800000|450000', null),
        ('legumerie', 'lien_fiche', 'cantines', null),
        ('installation', 'thematique', 'Agriculture et alimentation', null),
        ('installation', 'partenaire', 'Chambre d''agriculture de l''Aude', null),
        ('cantines', 'thematique', 'Agriculture et alimentation', null),
        ('cantines', 'pilote_tag', 'Chargé de mission alimentation', null),
        ('cantines', 'indicateur', 'Produits durables servis en restauration collective', null),
        ('cantines', 'mesure', 'cae_6.4.1', null),
        ('cantines', 'note', '38 % de produits durables.', 2024),
        ('gaspillage', 'thematique', 'Agriculture et alimentation', null),
        ('gaspillage', 'mesure', 'eci_3.3', null),
        ('gaspillage', 'indicateur', 'cae_6.a', null),
        ('gaspillage', 'secteur', 'dechets', null),
        ('ilots', 'thematique', 'Nature, environnement, air', null),
        ('ilots', 'thematique', 'Eau, milieux aquatiques et assainissement', null),
        ('ilots', 'sous_thematique', 'Eau de pluie', null),
        ('ilots', 'effet', 'Réduction des surfaces imperméabilisées', null),
        ('ilots', 'effet', 'Adaptation au changement climatique', null),
        ('ilots', 'pilote_user', 'supra@dodo.com', null),
        ('ilots', 'mesure', 'cae_3.3.3', null),
        ('ilots', 'secteur', 'eau', null),
        ('ilots', 'secteur', 'risques_naturels', null),
        ('comm', 'service', 'Service Communication', null),
        ('comm', 'mesure', 'cae_6.1.3', null),
        ('formation-elus', 'mesure', 'cae_5.1.3', null),
        ('budget-vert', 'mesure', 'cae_5.2.1', null);

    insert into public.fiche_action_thematique (fiche_id, thematique_id, created_by)
    select f.id, t.id, supra
    from r_lien l join r_fiche f using (cle) join public.thematique t on t.nom = l.valeur
    where l.kind = 'thematique'
    on conflict do nothing;
    insert into public.fiche_action_sous_thematique (fiche_id, thematique_id, created_by)
    select f.id, s.id, supra
    from r_lien l join r_fiche f using (cle) join public.sous_thematique s on s.sous_thematique = l.valeur
    where l.kind = 'sous_thematique'
    on conflict do nothing;
    insert into public.fiche_action_effet_attendu (fiche_id, effet_attendu_id)
    select f.id, e.id
    from r_lien l join r_fiche f using (cle) join public.effet_attendu e on e.nom = l.valeur
    where l.kind = 'effet'
    on conflict do nothing;
    insert into public.fiche_action_pilote (fiche_id, tag_id, created_by)
    select f.id, t.id, supra
    from r_lien l join r_fiche f using (cle)
    join public.personne_tag t on t.collectivite_id = v_petr and t.nom = l.valeur
    where l.kind = 'pilote_tag'
    on conflict do nothing;
    insert into public.fiche_action_pilote (fiche_id, user_id, created_by)
    select f.id, u.id, supra
    from r_lien l join r_fiche f using (cle) join auth.users u on u.email = l.valeur
    where l.kind = 'pilote_user'
    on conflict do nothing;
    insert into public.fiche_action_referent (fiche_id, tag_id, created_by)
    select f.id, t.id, supra
    from r_lien l join r_fiche f using (cle)
    join public.personne_tag t on t.collectivite_id = v_petr and t.nom = l.valeur
    where l.kind = 'referent_tag'
    on conflict do nothing;
    insert into public.fiche_action_referent (fiche_id, user_id, created_by)
    select f.id, u.id, supra
    from r_lien l join r_fiche f using (cle) join auth.users u on u.email = l.valeur
    where l.kind = 'referent_user'
    on conflict do nothing;
    insert into public.fiche_action_service_tag (fiche_id, service_tag_id)
    select f.id, t.id
    from r_lien l join r_fiche f using (cle)
    join public.service_tag t on t.collectivite_id = v_petr and t.nom = l.valeur
    where l.kind = 'service'
    on conflict do nothing;
    insert into public.fiche_action_partenaire_tag (fiche_id, partenaire_tag_id)
    select f.id, t.id
    from r_lien l join r_fiche f using (cle)
    join public.partenaire_tag t on t.collectivite_id = v_petr and t.nom = l.valeur
    where l.kind = 'partenaire'
    on conflict do nothing;
    insert into public.fiche_action_structure_tag (fiche_id, structure_tag_id)
    select f.id, t.id
    from r_lien l join r_fiche f using (cle)
    join public.structure_tag t on t.collectivite_id = v_petr and t.nom = l.valeur
    where l.kind = 'structure'
    on conflict do nothing;
    insert into public.fiche_action_financeur_tag (fiche_id, financeur_tag_id, montant_ttc)
    select f.id, t.id, l.nombre::integer
    from r_lien l join r_fiche f using (cle)
    join public.financeur_tag t on t.collectivite_id = v_petr and t.nom = l.valeur
    where l.kind = 'financeur';
    insert into public.fiche_action_libre_tag (fiche_id, libre_tag_id, created_by)
    select f.id, t.id, supra
    from r_lien l join r_fiche f using (cle)
    join public.libre_tag t on t.collectivite_id = v_petr and t.nom = l.valeur
    where l.kind = 'libre'
    on conflict do nothing;
    insert into public.fiche_action_instance_de_gouvernance_tag (fiche_action_id, instance_de_gouvernance_tag_id, created_by)
    select f.id, t.id, supra
    from r_lien l join r_fiche f using (cle)
    join public.instance_de_gouvernance_tag t on t.collectivite_id = v_petr and t.nom = l.valeur
    where l.kind = 'gouvernance'
    on conflict do nothing;
    insert into public.fiche_action_action (fiche_id, action_id)
    select f.id, l.valeur
    from r_lien l join r_fiche f using (cle)
    where l.kind = 'mesure' and exists (select 1 from public.action_relation a where a.id = l.valeur)
    on conflict do nothing;
    insert into public.fiche_action_indicateur (fiche_id, indicateur_id, created_by)
    select f.id, i.id, supra
    from r_lien l join r_fiche f using (cle) join r_indicateur i on i.cle = l.valeur
    where l.kind = 'indicateur'
    on conflict do nothing;
    insert into public.fiche_action_lien (fiche_une, fiche_deux)
    select f.id, g.id
    from r_lien l join r_fiche f using (cle) join r_fiche g on g.cle = l.valeur
    where l.kind = 'lien_fiche'
    on conflict do nothing;
    insert into public.fiche_action_sharing (fiche_id, collectivite_id, created_at, created_by)
    select f.id, c.id, now(), supra
    from r_lien l join r_fiche f using (cle)
    join public.collectivite c on c.siren = l.valeur and c.type = 'epci'
    where l.kind = 'partage'
    on conflict do nothing;
    insert into public.fiche_action_secteur_attribution (fiche_id, secteurs, origine, modified_by)
    select f.id, array_agg(l.valeur::public.secteur_reglementaire order by l.valeur), 'manuelle', supra
    from r_lien l join r_fiche f using (cle)
    where l.kind = 'secteur'
    group by f.id
    on conflict (fiche_id) do nothing;
    insert into public.fiche_action_volet_ges (fiche_id, levier_id, categorie)
    select f.id, split_part(l.valeur, '|', 1)::public.levier_ges_id, split_part(l.valeur, '|', 2)::public.volet_categorie
    from r_lien l join r_fiche f using (cle)
    where l.kind = 'levier'
    on conflict do nothing;
    insert into public.fiche_action_etape (fiche_id, nom, ordre, realise, created_by, modified_by)
    select f.id, l.valeur, row_number() over (partition by f.id order by l.ctid), l.nombre = 1, supra, supra
    from r_lien l join r_fiche f using (cle)
    where l.kind = 'etape';
    insert into public.fiche_action_note (fiche_id, date_note, note, created_by, modified_by)
    select f.id, make_date(l.nombre::integer, 1, 1), l.valeur, supra, supra
    from r_lien l join r_fiche f using (cle)
    where l.kind = 'note';
    insert into public.annexe (collectivite_id, fiche_id, url, titre, commentaire, modified_by)
    select v_petr, f.id, split_part(l.valeur, '|', 2), split_part(l.valeur, '|', 1), '', supra
    from r_lien l join r_fiche f using (cle)
    where l.kind = 'annexe';
    insert into public.fiche_action_budget (fiche_id, type, unite, annee, budget_previsionnel, budget_reel)
    select f.id, split_part(l.valeur, '|', 1), split_part(l.valeur, '|', 2),
           split_part(l.valeur, '|', 3)::integer,
           nullif(split_part(l.valeur, '|', 4), 'null')::numeric,
           nullif(split_part(l.valeur, '|', 5), 'null')::numeric
    from r_lien l join r_fiche f using (cle)
    where l.kind = 'budget';

    insert into public.axe_indicateur (axe_id, indicateur_id, created_by)
    select a.id, i.id, supra
    from (values ('mob', 'cae_1.e'), ('mob', 'cae_2.g'), ('pat-2', 'Produits durables servis en restauration collective'))
        as v (axe_cle, indicateur)
    join r_axe a on a.cle = v.axe_cle
    join r_indicateur i on i.cle = v.indicateur
    on conflict do nothing;

    insert into public.indicateur_thematique (indicateur_id, thematique_id)
    select i.id, t.id
    from (values ('Haies bocagères plantées', 'Agriculture et alimentation'),
                 ('Haies bocagères plantées', 'Nature, environnement, air'),
                 ('Ménages accompagnés par le guichet rénovation', 'Urbanisme, logement, aménagement, bâtiments'),
                 ('Produits durables servis en restauration collective', 'Agriculture et alimentation'))
        as v (indicateur, thematique)
    join r_indicateur i on i.cle = v.indicateur
    join public.thematique t on t.nom = v.thematique
    on conflict do nothing;
    insert into public.indicateur_pilote (indicateur_id, tag_id, user_id, collectivite_id)
    select i.id, t.id, u.id, v_petr
    from (values ('Haies bocagères plantées', 'Chambre d''agriculture de l''Aude', null),
                 ('Ménages accompagnés par le guichet rénovation', null, 'supra@dodo.com'),
                 ('cae_1.a', null, 'supra@dodo.com'),
                 ('cae_3.a', 'Service Transition écologique', null))
        as v (indicateur, tag, email)
    join r_indicateur i on i.cle = v.indicateur
    left join public.personne_tag t on t.collectivite_id = v_petr and t.nom = v.tag
    left join auth.users u on u.email = v.email
    on conflict do nothing;
    insert into public.indicateur_service_tag (indicateur_id, service_tag_id, collectivite_id)
    select i.id, t.id, v_petr
    from (values ('Produits durables servis en restauration collective', 'Service Agriculture et alimentation'),
                 ('cae_2.a', 'Pôle Aménagement'))
        as v (indicateur, service)
    join r_indicateur i on i.cle = v.indicateur
    join public.service_tag t on t.collectivite_id = v_petr and t.nom = v.service
    on conflict do nothing;

    insert into public.indicateur_collectivite (collectivite_id, indicateur_id, favoris, confidentiel, commentaire)
    select v_petr, i.id, v.favoris, v.confidentiel, v.commentaire
    from (values ('cae_1.a', true, false, 'Inventaire OREC, hors séquestration.'),
                 ('cae_2.a', true, false, null),
                 ('cae_3.a', true, false, null),
                 ('cae_8', true, false, null),
                 ('Haies bocagères plantées', true, false, null),
                 ('cae_6.a', false, true, 'Données 2024 provisoires.'))
        as v (indicateur, favoris, confidentiel, commentaire)
    join r_indicateur i on i.cle = v.indicateur
    on conflict (collectivite_id, indicateur_id)
        do update set favoris = excluded.favoris, confidentiel = excluded.confidentiel, commentaire = excluded.commentaire;

    insert into public.indicateur_valeur (indicateur_id, collectivite_id, date_valeur, periodicite, resultat)
    select i.id, v_petr, make_date(y, 1, 1), 'annuelle', round((v.base * power(v.taux, y - 2015))::numeric, 1)
    from (values ('cae_1.a', 520.0, 0.975), ('cae_2.a', 2300.0, 0.985), ('cae_3.a', 310.0, 1.07),
                 ('cae_6.a', 560.0, 1.01), ('cae_1.b', 5.4, 0.975), ('cae_2.b', 23.5, 0.985))
        as v (indicateur, base, taux)
    cross join generate_series(2015, 2024) y
    join r_indicateur i on i.cle = v.indicateur
    on conflict do nothing;
    insert into public.indicateur_valeur (indicateur_id, collectivite_id, date_valeur, periodicite, resultat)
    select i.id, v_petr, make_date(y, 1, 1), 'annuelle', round((v.part * 520 * power(0.975, y - 2015))::numeric, 1)
    from (values ('cae_1.c', 0.14), ('cae_1.d', 0.06), ('cae_1.e', 0.32), ('cae_1.f', 0.01),
                 ('cae_1.g', 0.38), ('cae_1.h', 0.03), ('cae_1.i', 0.06))
        as v (indicateur, part)
    cross join (values (2018), (2021), (2023)) as a (y)
    join r_indicateur i on i.cle = v.indicateur
    on conflict do nothing;
    insert into public.indicateur_valeur (indicateur_id, collectivite_id, date_valeur, periodicite, resultat)
    select i.id, v_petr, make_date(y, 1, 1), 'annuelle', round((v.part * 2300 * power(0.985, y - 2015))::numeric, 1)
    from (values ('cae_2.e', 0.33), ('cae_2.f', 0.12), ('cae_2.g', 0.36), ('cae_2.h', 0.01),
                 ('cae_2.i', 0.10), ('cae_2.k', 0.08))
        as v (indicateur, part)
    cross join (values (2018), (2021), (2023)) as a (y)
    join r_indicateur i on i.cle = v.indicateur
    on conflict do nothing;
    insert into public.indicateur_valeur (indicateur_id, collectivite_id, date_valeur, periodicite,
                                          resultat, resultat_commentaire, objectif, objectif_commentaire)
    select i.id, v_petr, make_date(v.annee, 1, 1), 'annuelle', v.resultat, v.resultat_commentaire,
           v.objectif, v.objectif_commentaire
    from (values
        ('cae_1.a', 2030, null::float8, null, 380::float8, 'Objectif de la stratégie du PCAET.'),
        ('cae_1.a', 2036, null, null, 300, null),
        ('cae_1.a', 2050, null, null, 130, 'Neutralité carbone avec la séquestration.'),
        ('cae_2.a', 2030, null, null, 1900, null),
        ('cae_2.a', 2050, null, null, 1200, null),
        ('cae_3.a', 2030, null, null, 700, null),
        ('cae_3.a', 2050, null, null, 1300, null),
        ('cae_6.a', 2030, null, null, 480, null),
        ('cae_4.a', 2018, 610, null, null, null),
        ('cae_4.a', 2022, 540, null, 420, null),
        ('cae_4.b', 2018, 180, null, null, null),
        ('cae_4.b', 2022, 165, null, null, null),
        ('cae_4.c', 2018, 120, null, null, null),
        ('cae_4.c', 2022, 104, null, null, null),
        ('cae_4.d', 2018, 890, null, null, null),
        ('cae_4.e', 2018, 25, null, null, null),
        ('cae_4.f', 2018, 1450, 'Ammoniac d''origine agricole à 97 %.', null, null),
        ('cae_4.f', 2022, 1390, null, 1200, null),
        ('cae_8', 2020, 0.4, null, null, null),
        ('cae_8', 2022, 0.7, null, null, null),
        ('cae_8', 2024, 1.1, 'Effet du guichet unique.', 1.5, null),
        ('cae_63.a', 2018, -95, null, null, null),
        ('cae_63.a', 2022, -88, 'Baisse liée aux sécheresses.', null, null),
        ('Haies bocagères plantées', 2021, 6, null, null, null),
        ('Haies bocagères plantées', 2022, 11, null, null, null),
        ('Haies bocagères plantées', 2023, 18, null, null, null),
        ('Haies bocagères plantées', 2024, 27, null, 50, null),
        ('Ménages accompagnés par le guichet rénovation', 2021, 310, null, null, null),
        ('Ménages accompagnés par le guichet rénovation', 2022, 420, null, null, null),
        ('Ménages accompagnés par le guichet rénovation', 2023, 480, null, null, null),
        ('Ménages accompagnés par le guichet rénovation', 2024, 540, null, 600, null),
        ('Produits durables servis en restauration collective', 2023, 31, null, null, null),
        ('Produits durables servis en restauration collective', 2024, 38, null, 50, 'Seuil de la loi EGalim.')
    ) as v (indicateur, annee, resultat, resultat_commentaire, objectif, objectif_commentaire)
    join r_indicateur i on i.cle = v.indicateur
    on conflict do nothing;
    update public.indicateur_valeur iv
    set resultat_commentaire = 'Baisse ponctuelle liée aux confinements.'
    from r_indicateur i
    where i.cle = 'cae_1.a' and iv.indicateur_id = i.id and iv.collectivite_id = v_petr
      and iv.metadonnee_id is null and iv.date_valeur = '2020-01-01';

    select id into v_rare from public.indicateur_source_metadonnee
    where source_id = 'rare' order by date_version desc limit 1;
    if v_rare is not null then
        insert into public.indicateur_valeur (indicateur_id, collectivite_id, date_valeur, periodicite,
                                              metadonnee_id, resultat)
        select i.id, v_petr, make_date(y, 1, 1), 'annuelle', v_rare,
               round((v.base * power(v.taux, y - 2012))::numeric, 1)
        from (values ('cae_1.a', 545.0, 0.978), ('cae_2.a', 2380.0, 0.987), ('cae_3.a', 250.0, 1.08),
                     ('cae_1.c', 80.0, 0.97), ('cae_1.e', 170.0, 0.985), ('cae_1.g', 205.0, 0.99))
            as v (indicateur, base, taux)
        cross join generate_series(2012, 2022, 2) y
        join r_indicateur i on i.cle = v.indicateur
        on conflict do nothing;
    end if;
    select id into v_insee from public.indicateur_source_metadonnee
    where source_id = 'insee' order by date_version desc limit 1;
    if v_insee is not null then
        insert into public.indicateur_valeur (indicateur_id, collectivite_id, date_valeur, periodicite,
                                              metadonnee_id, resultat)
        select i.id, v_petr, make_date(y, 1, 1), 'annuelle', v_insee, 96000 + (y - 2015) * 650
        from generate_series(2015, 2022) y
        join r_indicateur i on i.cle = 'terr_1'
        on conflict do nothing;
    end if;

    create temporary table r_action on commit drop as
    select action_id, referentiel_id,
           row_number() over (partition by referentiel_id order by action_id) as n
    from (
        select distinct action_id, referentiel_id
        from public.action_definition
        where referentiel_id in ('cae', 'eci')
          and length(action_id) - length(replace(action_id, '.', '')) = 3
    ) a;

    insert into public.action_statut (collectivite_id, action_id, avancement, avancement_detaille, concerne, modified_by)
    select v_petr, a.action_id,
           (case when a.n % 31 = 0 then 'non_renseigne'
                 when a.n % 7 in (0, 1, 5) then 'fait'
                 when a.n % 7 = 2 then 'programme'
                 when a.n % 7 = 3 then 'pas_fait'
                 when a.n % 7 = 4 then 'detaille'
                 else 'non_renseigne' end)::public.avancement,
           case when a.n % 31 <> 0 and a.n % 7 = 4 then array[0.5, 0.3, 0.2]::float8[] end,
           a.n % 31 <> 0,
           supra
    from r_action a
    where (a.referentiel_id = 'cae' and a.action_id not like 'cae_6.5%')
       or (a.referentiel_id = 'eci' and a.n % 3 <> 2)
    on conflict do nothing;

    insert into public.action_commentaire (collectivite_id, action_id, commentaire, modified_by)
    select v_petr, a.action_id,
           (array['Réalisé dans le cadre du PCAET 2020-2026, voir le bilan à mi-parcours.',
                  'Délibération prise en conseil syndical, mise en œuvre par les CC.',
                  'En cours : le marché est attribué, les travaux démarrent au printemps.',
                  'Pas de moyens humains dédiés à ce jour.',
                  'Action portée par le SYADEN pour le compte des communes.',
                  'À compléter après le comité de pilotage.'])[1 + (a.n % 6)::integer],
           supra
    from r_action a
    where a.n % 9 = 0
    on conflict do nothing;

    insert into public.preuve_complementaire (collectivite_id, action_id, url, titre, commentaire, modified_by)
    select v_petr, a.action_id, v.url, v.titre, 'Lien ajouté pour la recette.', supra
    from r_action a
    join (values (0, 'https://www.ademe.fr/', 'Rapport annuel de l''ADEME'),
                 (1, 'https://agirpourlatransition.ademe.fr/collectivites/', 'Fiche Agir pour la transition'),
                 (2, 'https://www.territoiresentransitions.fr/', 'Page Territoires en Transitions'))
        as v (k, url, titre) on v.k = (a.n / 25) % 3
    where a.n % 25 = 0;

    insert into public.action_pilote (collectivite_id, action_id, user_id, tag_id)
    select v_petr, m.action_id,
           case when m.n % 2 = 0 then supra end,
           case when m.n % 2 = 1 then (select id from public.personne_tag t
                                       where t.collectivite_id = v_petr and t.nom = 'Service Transition écologique') end
    from (
        select action_id, row_number() over (order by action_id) as n
        from (select distinct action_id from public.action_definition
              where referentiel_id = 'cae' and length(action_id) - length(replace(action_id, '.', '')) = 2) d
    ) m
    where m.n % 4 = 0
    on conflict do nothing;
    insert into public.action_service (collectivite_id, action_id, service_tag_id)
    select v_petr, m.action_id, t.id
    from (
        select action_id, row_number() over (order by action_id) as n
        from (select distinct action_id from public.action_definition
              where referentiel_id = 'cae' and length(action_id) - length(replace(action_id, '.', '')) = 2) d
    ) m
    join public.service_tag t on t.collectivite_id = v_petr and t.nom = 'Pôle Aménagement'
    where m.n % 5 = 0
    on conflict do nothing;

    insert into public.reponse_binaire (collectivite_id, question_id, reponse)
    select v_petr, q.id, row_number() over (order by q.id) % 4 <> 0
    from public.question q
    where q.type = 'binaire'
      and (q.types_collectivites_concernees is null or 'epci' = any(q.types_collectivites_concernees::text[]))
    on conflict do nothing;
    insert into public.reponse_choix (collectivite_id, question_id, reponse)
    select v_petr, c.question_id, min(c.id)
    from public.question_choix c
    join public.question q on q.id = c.question_id
    where q.types_collectivites_concernees is null or 'epci' = any(q.types_collectivites_concernees::text[])
    group by c.question_id
    on conflict do nothing;
    insert into public.reponse_proportion (collectivite_id, question_id, reponse)
    select v_petr, q.id, 0.6
    from public.question q
    where q.type = 'proportion'
      and (q.types_collectivites_concernees is null or 'epci' = any(q.types_collectivites_concernees::text[]))
    on conflict do nothing;
    insert into public.justification (collectivite_id, question_id, texte, modified_by, modified_at)
    select v_petr, q.id, 'Réponse validée en comité de pilotage du 14 mars 2025.', supra, now()
    from public.question q
    where q.type = 'binaire'
      and (q.types_collectivites_concernees is null or 'epci' = any(q.types_collectivites_concernees::text[]))
    order by q.id
    limit 5
    on conflict do nothing;

    delete from public.score_snapshot where collectivite_id = v_petr and ref = 'score-courant';
end;
$$;

do $$
declare
    supra uuid;
    edith constant uuid := '44444444-5a9a-4bfc-a000-000000000001';
    v_petr integer;
begin
    select id into v_petr from public.collectivite where siren = '200050938' and type = 'epci';
    select id into supra from auth.users where email = 'supra@dodo.com';
    if v_petr is null or supra is null then
        return;
    end if;

    update public.axe a
    set type = t.id
    from public.plan_action_type t
    where t.type = 'Autre thématique'
      and a.collectivite_id = v_petr and a.parent is null
      and a.nom = 'Plan d''adaptation au changement climatique'
      and a.type is distinct from t.id;

    if exists (
        select 1 from public.fiche_action
        where collectivite_id = v_petr
          and participation_citoyenne_type is not null
          and participation_citoyenne is distinct from participation_citoyenne_type
    ) then
        alter table public.fiche_action disable trigger save_history;
        update public.fiche_action
        set participation_citoyenne = participation_citoyenne_type
        where collectivite_id = v_petr
          and participation_citoyenne_type is not null
          and participation_citoyenne is distinct from participation_citoyenne_type;
        alter table public.fiche_action enable trigger save_history;
    end if;

    insert into public.fiche_action_thematique (fiche_id, thematique_id, created_by)
    select f.id, t.id, supra
    from (values
        ('Généraliser le savoir rouler à vélo dans les écoles', 'Mobilité et transport'),
        ('Convertir la flotte de véhicules des collectivités', 'Stratégie, organisation, coopération et valorisation'),
        ('Lancer une campagne de communication sur le PCAET', 'Stratégie, organisation, coopération et valorisation'),
        ('Animer un défi Familles à alimentation positive', 'Agriculture et alimentation'),
        ('Réduire le gaspillage alimentaire dans les cantines', 'Économie circulaire et déchets'),
        ('Faciliter l''installation de maraîchers en agriculture biologique', 'Nature, environnement, air')
    ) as v (titre, thematique)
    join public.fiche_action f on f.collectivite_id = v_petr and f.titre = v.titre
    join public.thematique t on t.nom = v.thematique
    on conflict do nothing;

    insert into public.fiche_action_sous_thematique (fiche_id, thematique_id, created_by)
    select f.id, s.id, supra
    from (values
        ('Déployer le transport à la demande sur les quatre communautés de communes',
         'Transports collectifs et optimisation des trafics routiers'),
        ('Déployer le transport à la demande sur les quatre communautés de communes', 'Mobilité pour tous'),
        ('Aménager la véloroute du canal du Midi entre les bourgs',
         'Modes actifs : vélo, marche et aménagements associés'),
        ('Replanter 50 km de haies bocagères', 'Biodiversité'),
        ('Faciliter l''installation de maraîchers en agriculture biologique', 'Qualité des sols'),
        ('Désimperméabiliser et végétaliser les cours d''école', 'Solutions d’adaptation fondées sur la nature')
    ) as v (titre, sous_thematique)
    join public.fiche_action f on f.collectivite_id = v_petr and f.titre = v.titre
    join public.sous_thematique s on s.sous_thematique = v.sous_thematique
    on conflict do nothing;

    if exists (select 1 from auth.users where id = edith) then
        insert into public.fiche_action_pilote (fiche_id, user_id, created_by)
        select f.id, edith, supra
        from public.fiche_action f
        where f.collectivite_id = v_petr
          and f.titre in ('Moderniser l''éclairage public en LED',
                          'Aménager la véloroute du canal du Midi entre les bourgs')
        on conflict do nothing;

        insert into public.indicateur_pilote (indicateur_id, user_id, collectivite_id)
        select d.id, edith, v_petr
        from public.indicateur_definition d
        where d.identifiant_referentiel = 'cae_2.a' and d.collectivite_id is null
          and not exists (
              select 1 from public.indicateur_pilote p
              where p.indicateur_id = d.id and p.user_id = edith and p.collectivite_id = v_petr
          );

        insert into public.action_pilote (collectivite_id, action_id, user_id)
        select v_petr, a.id, edith
        from public.action_relation a
        where a.id in ('cae_1.1.1', 'cae_6.2.3')
        on conflict do nothing;
    end if;
end;
$$;

do $$
declare
    supra uuid;
    v_petr integer;
    v_citepa integer;
begin
    select id into v_petr from public.collectivite where siren = '200050938' and type = 'epci';
    select id into supra from auth.users where email = 'supra@dodo.com';
    if v_petr is null or supra is null then
        return;
    end if;
    perform set_config('request.jwt.claim.sub', supra::text, true);
    perform set_config('request.jwt.claims', json_build_object('sub', supra)::text, true);

    insert into public.labellisation (collectivite_id, referentiel, obtenue_le, etoiles,
                                      score_realise, score_programme)
    select v_petr, l.referentiel::public.referentiel, l.obtenue_le::timestamp, l.etoiles,
           l.score_realise, l.score_programme
    from (values ('cae', '2017-06-15', 1, 33.4, 12.0),
                 ('cae', '2021-11-23', 2, 45.8, 14.2),
                 ('cae', '2025-10-07', 3, 52.4, 9.1),
                 ('eci', '2019-05-20', 1, 31.0, 18.0),
                 ('eci', '2023-12-12', 2, 49.5, 12.4))
        as l (referentiel, obtenue_le, etoiles, score_realise, score_programme)
    on conflict (collectivite_id, annee, referentiel) do nothing;

    select id into v_citepa from public.indicateur_source_metadonnee
    where source_id = 'citepa' order by date_version desc limit 1;
    if v_citepa is not null then
        insert into public.indicateur_valeur (indicateur_id, collectivite_id, date_valeur, periodicite,
                                              metadonnee_id, resultat)
        select d.id, v_petr, make_date(a.annee, 1, 1), 'annuelle', v_citepa,
               round((v.valeur * a.facteur)::numeric, 1)
        from (values ('cae_1.c', 52.0), ('cae_1.d', 27.0), ('cae_1.e', 490.0), ('cae_1.f', 1.1),
                     ('cae_1.g', 155.0), ('cae_1.h', 0.5), ('cae_1.i', 96.0), ('cae_1.j', 0.5),
                     ('cae_1.a', 822.1))
            as v (identifiant, valeur)
        cross join (values (2016, 1.06), (2018, 1.03), (2021, 1.0)) as a (annee, facteur)
        join public.indicateur_definition d on d.identifiant_referentiel = v.identifiant
        where not exists (select 1 from public.indicateur_valeur iv
                          where iv.indicateur_id = d.id and iv.collectivite_id = v_petr
                            and iv.date_valeur = make_date(a.annee, 1, 1)
                            and iv.metadonnee_id = v_citepa);
    end if;

    insert into public.indicateur_artificialisation (collectivite_id, total, activite, habitat, mixte,
                                                     routiere, ferroviaire, inconnue)
    values (v_petr, 1480.0, 250.0, 1095.0, 26.0, 64.0, 0, 45.0)
    on conflict (collectivite_id) do nothing;
end;
$$;

do $$
declare
    supra uuid;
    v_bdx integer;
    v_demarche integer;
    v_plan integer;
    v_type integer;
    v_metadonnee_demo integer;
    v_metadonnee integer;
    v_citepa integer;
begin
    select id into v_bdx from public.collectivite where siren = '243300316' and type = 'epci';
    select id into supra from auth.users where email = 'supra@dodo.com';
    if v_bdx is null or supra is null then
        return;
    end if;
    perform set_config('request.jwt.claim.sub', supra::text, true);
    perform set_config('request.jwt.claims', json_build_object('sub', supra)::text, true);

    if not exists (select 1 from public.demarche
                   where collectivite_id = v_bdx and type = 'pcaet'
                     and titre = 'PCAET de Bordeaux Métropole 2022-2028') then
        insert into public.demarche (collectivite_id, type, titre, status, obligation, launched_at,
                                     adopted_at, published_at, created_by)
        values (v_bdx, 'pcaet', 'PCAET de Bordeaux Métropole 2022-2028', 'publie', 'obligatoire',
                '2019-09-02', '2022-07-08', '2022-09-01', supra)
        returning id into v_demarche;

        select id into v_type from public.plan_action_type
        where type = 'Plan Climat Air Énergie Territorial' order by id limit 1;

        insert into public.axe (nom, collectivite_id, parent, modified_by, type, date_debut, date_fin)
        values ('Plan Climat de Bordeaux Métropole 2022-2028', v_bdx, null, supra, v_type,
                '2022-07-08', '2028-12-31')
        returning id into v_plan;
        update public.axe set plan = v_plan where id = v_plan;

        insert into public.axe (nom, collectivite_id, parent, plan, modified_by)
        select a.nom, v_bdx, v_plan, v_plan, supra
        from (values ('1 - Sobriété et rénovation des bâtiments'),
                     ('2 - Mobilités décarbonées'),
                     ('3 - Énergies renouvelables et réseaux de chaleur'),
                     ('4 - Adaptation et nature en ville')) as a (nom);

        insert into public.demarche_plan_action (demarche_id, plan_action_id, created_by)
        values (v_demarche, v_plan, supra);

        insert into public.personne_tag (nom, collectivite_id, created_by)
        values ('Direction énergie écologie et développement durable', v_bdx, supra),
               ('Direction des mobilités', v_bdx, supra),
               ('Direction de la nature', v_bdx, supra)
        on conflict do nothing;

        alter table public.fiche_action disable trigger save_history;
        with v (titre, axe_nom, pilote, statut, priorite, jauge, debut, fin) as (
            values
            ('Rénover 11 500 logements avec la plateforme de la rénovation', '1 - Sobriété et rénovation des bâtiments',
             'Direction énergie écologie et développement durable', 'En cours', 'Élevé', 60, '2022-09-01', '2026-12-31'),
            ('Atteindre les objectifs du décret tertiaire sur le patrimoine métropolitain', '1 - Sobriété et rénovation des bâtiments',
             'Direction énergie écologie et développement durable', 'En cours', 'Moyen', 35, '2023-01-01', '2030-12-31'),
            ('Déployer le Réseau Vélo Express', '2 - Mobilités décarbonées',
             'Direction des mobilités', 'En cours', 'Élevé', 45, '2022-03-01', '2028-12-31'),
            ('Lancer les lignes de bus express', '2 - Mobilités décarbonées',
             'Direction des mobilités', 'En retard', 'Élevé', 25, '2023-01-01', '2026-06-30'),
            ('Mettre en place la zone à faibles émissions', '2 - Mobilités décarbonées',
             'Direction des mobilités', 'Réalisé', 'Moyen', 100, '2022-01-01', '2025-01-01'),
            ('Étendre les réseaux de chaleur urbains', '3 - Énergies renouvelables et réseaux de chaleur',
             'Direction énergie écologie et développement durable', 'En cours', 'Élevé', 50, '2022-09-01', '2028-12-31'),
            ('Équiper 100 toitures publiques en photovoltaïque', '3 - Énergies renouvelables et réseaux de chaleur',
             'Direction énergie écologie et développement durable', 'À venir', 'Moyen', 0, '2026-01-01', '2028-12-31'),
            ('Végétaliser les cours d''écoles et de crèches', '4 - Adaptation et nature en ville',
             'Direction de la nature', 'Réalisé', 'Moyen', 100, '2021-09-01', '2024-08-31'),
            ('Réduire l''éclairage nocturne avec la trame noire', '4 - Adaptation et nature en ville',
             'Direction de la nature', 'En pause', 'Bas', 20, '2023-03-01', '2027-12-31'),
            ('Étudier la renaturation des berges de la Garonne', '4 - Adaptation et nature en ville',
             'Direction de la nature', 'A discuter', 'Bas', 5, null, null)
        ),
        f as (
            insert into public.fiche_action (titre, collectivite_id, statut, niveau_priorite, jauge, restreint,
                                             date_debut, date_fin_provisoire, created_by, modified_by)
            select v.titre, v_bdx, v.statut::public.fiche_action_statuts,
                   v.priorite::public.fiche_action_niveaux_priorite, v.jauge, false,
                   v.debut::timestamptz, v.fin::timestamptz, supra, supra
            from v
            returning id, titre
        ),
        fa as (
            insert into public.fiche_action_axe (fiche_id, axe_id, created_by)
            select f.id, a.id, supra
            from f
            join v on v.titre = f.titre
            join public.axe a on a.plan = v_plan and a.nom = v.axe_nom
            returning fiche_id
        )
        insert into public.fiche_action_pilote (fiche_id, tag_id, created_by)
        select f.id, t.id, supra
        from f
        join v on v.titre = f.titre
        join public.personne_tag t on t.nom = v.pilote and t.collectivite_id = v_bdx;
        alter table public.fiche_action enable trigger save_history;

        select m.metadonnee_id into v_metadonnee_demo
        from public.demarche_pcaet_source_metadonnee m
        join public.demarche d on d.id = m.demarche_id
        where d.collectivite_id = 1 and d.type = 'pcaet' and m.collectivite_id = 1
        limit 1;
        if v_metadonnee_demo is not null then
            insert into public.indicateur_source_metadonnee (source_id, date_version, diffuseur)
            values ('pcaet-collectivite', '2022-07-08', 'Territoires en Transitions')
            returning id into v_metadonnee;
            insert into public.demarche_pcaet_source_metadonnee (demarche_id, collectivite_id, metadonnee_id)
            values (v_demarche, v_bdx, v_metadonnee)
            on conflict (demarche_id, collectivite_id) do update set metadonnee_id = excluded.metadonnee_id;
            insert into public.indicateur_valeur (indicateur_id, collectivite_id, date_valeur, periodicite,
                                                  metadonnee_id, resultat, resultat_commentaire,
                                                  objectif, objectif_commentaire)
            select indicateur_id, v_bdx, date_valeur, periodicite, v_metadonnee, resultat,
                   resultat_commentaire, objectif, objectif_commentaire
            from public.indicateur_valeur
            where collectivite_id = 1 and metadonnee_id = v_metadonnee_demo;
        end if;

        insert into labellisation.bibliotheque_fichier (collectivite_id, hash, filename)
        select v_bdx, 'recette-pcaet-bdx-' || p.document_id, p.filename
        from (values
            ('pcaet_deliberation_engagement', 'deliberation-engagement-2019.pdf'),
            ('pcaet_diagnostic', 'diagnostic-territorial.pdf'),
            ('pcaet_strategie_territoriale', 'strategie-territoriale.pdf'),
            ('pcaet_plan_actions', 'programme-actions.pdf'),
            ('pcaet_ees', 'evaluation-environnementale-strategique.pdf'),
            ('pcaet_deliberation_adoption', 'deliberation-adoption-2022.pdf')
        ) as p (document_id, filename)
        on conflict do nothing;

        insert into public.demarche_document (collectivite_id, demarche_id, document_id, etape, fichier_id, modified_by)
        select v_bdx, v_demarche, p.document_id, p.etape, f.id, supra
        from (values
            ('pcaet_deliberation_engagement', 'amont'),
            ('pcaet_diagnostic', 'amont'),
            ('pcaet_strategie_territoriale', 'amont'),
            ('pcaet_plan_actions', 'amont'),
            ('pcaet_ees', 'amont'),
            ('pcaet_deliberation_adoption', 'aval')
        ) as p (document_id, etape)
        join labellisation.bibliotheque_fichier f
            on f.collectivite_id = v_bdx and f.hash = 'recette-pcaet-bdx-' || p.document_id
        on conflict do nothing;
    end if;

    insert into public.labellisation (collectivite_id, referentiel, obtenue_le, etoiles,
                                      score_realise, score_programme)
    select v_bdx, l.referentiel::public.referentiel, l.obtenue_le::timestamp, l.etoiles,
           l.score_realise, l.score_programme
    from (values ('cae', '2018-06-12', 2, 44.2, 11.0),
                 ('cae', '2022-11-29', 3, 58.7, 9.4),
                 ('eci', '2021-04-14', 2, 47.5, 15.2),
                 ('eci', '2025-06-03', 3, 61.0, 8.3))
        as l (referentiel, obtenue_le, etoiles, score_realise, score_programme)
    on conflict (collectivite_id, annee, referentiel) do nothing;

    select id into v_citepa from public.indicateur_source_metadonnee
    where source_id = 'citepa' order by date_version desc limit 1;
    if v_citepa is not null then
        insert into public.indicateur_valeur (indicateur_id, collectivite_id, date_valeur, periodicite,
                                              metadonnee_id, resultat)
        select d.id, v_bdx, make_date(a.annee, 1, 1), 'annuelle', v_citepa,
               round((v.valeur * a.facteur)::numeric, 1)
        from (values ('cae_1.c', 620.0), ('cae_1.d', 410.0), ('cae_1.e', 1650.0), ('cae_1.f', 90.0),
                     ('cae_1.g', 25.0), ('cae_1.h', 45.0), ('cae_1.i', 380.0), ('cae_1.j', 140.0),
                     ('cae_1.a', 3360.0))
            as v (identifiant, valeur)
        cross join (values (2016, 1.08), (2018, 1.04), (2021, 1.0)) as a (annee, facteur)
        join public.indicateur_definition d on d.identifiant_referentiel = v.identifiant
        where not exists (select 1 from public.indicateur_valeur iv
                          where iv.indicateur_id = d.id and iv.collectivite_id = v_bdx
                            and iv.date_valeur = make_date(a.annee, 1, 1)
                            and iv.metadonnee_id = v_citepa);
    end if;

    insert into public.indicateur_artificialisation (collectivite_id, total, activite, habitat, mixte,
                                                     routiere, ferroviaire, inconnue)
    values (v_bdx, 1850.0, 620.0, 890.0, 70.0, 180.0, 15.0, 75.0)
    on conflict (collectivite_id) do nothing;
end;
$$;
