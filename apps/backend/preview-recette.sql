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
