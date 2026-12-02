-- Deploy tet:indicateur/temp_seed_ct4999_enfants_predefinis to pg
-- requires: indicateur/temp_seed_ct4999_iso

BEGIN;

do $ct4999$
begin
if exists (select 1 from public.indicateur_definition where identifiant_referentiel = 'cae_2.a') then
insert into public.indicateur_definition (identifiant_referentiel, groupement_id, titre, titre_long, description, unite, borne_min, borne_max, participation_score, sans_valeur_utilisateur, valeur_calcule, titre_court, version, precision, expr_cible, expr_seuil, libelle_cible_seuil, periodicite, total_est_cumul_des_sous_indicateurs)
select v.identifiant_referentiel, v.groupement_id::integer, v.titre, v.titre_long, v.description, v.unite, v.borne_min::float8, v.borne_max::float8, v.participation_score::boolean, v.sans_valeur_utilisateur::boolean, v.valeur_calcule, v.titre_court, v.version, v.precision::integer, v.expr_cible, v.expr_seuil, v.libelle_cible_seuil, v.periodicite, v.total_est_cumul_des_sous_indicateurs::boolean from (values
('s_66', '1', 'Production d''énergie renouvelable (EnR) par filière', 'Production d''énergie renouvelable (EnR) par filière', 'L''indicateur "Production annuelle d''ENR par vecteur (Éolien, PV, Bois énergie, Hydraulique, Géothermie, Aérothermie, Solaire Thermique, Méthanisation, Réseaux de Chaleurs, Biocarburants, Gaz…) en GWh/an et en %"" représente la quantité d''énergie renouvelable produite annuellement pour chaque type de source d''énergie renouvelable (vecteur) dans un territoire ou un département, exprimée en gigawattheures par an (GWh/an) et en pourcentage du total de la production d''énergie renouvelable. Cet indicateur permet d''évaluer la répartition des différentes sources d''énergie renouvelable sur le territoire et d''identifier les domaines dans lesquels il est possible d''augmenter la production d''ENR.

L''indicateur "Production d''énergie renouvelable - hydraulique (GWh)" est présent sur Territoires en Transitions dans la catégorie "Production d’énergie renouvelable du territoire".', 'GWh', NULL, NULL, 'f', 'f', NULL, NULL, '1.0.1', '2', NULL, NULL, NULL, 'annuelle', 't'),
('s_45.a', '1', 'Distance moyenne domicile-travail par mode de transport', 'Évolution des distances domicile/travail (km)', 'Mesure la distance moyenne entre le lieu de résidence et le lieu de travail des habitants d''une zone donnée. Il peut également inclure des informations sur l''évolution de cette distance au cours du temps. Ces données peuvent être obtenues à partir des PLUi (Plan Local d''Urbanisme intercommunal) qui est un document d''urbanisme qui fixe les règles d''utilisation des sols pour les communes d''une intercommunalité. Pour obtenir cet indicateur, on pourra contacter les organisations locales responsables de l''urbanisme, comme les mairies, les services de l''Etat en charge de l''urbanisme, et les offices de tourisme. On pourra également consulter les rapports et les publications de ces organisations qui peuvent fournir des données sur l''urbanisation dans le département, incluant les distances domicile/travail pour les habitants de la zone. Il est possible que ces sources puissent fournir des données sur les permis de construire, les plans d''urbanisme, les études d''impact environnemental, et les statistiques sur les zones urbanisées pour estimer l''évolution des distances domicile/travail.', 'km', NULL, NULL, 'f', 'f', NULL, 'Distance moyenne domicile-travail', '1.0.1', '2', NULL, NULL, NULL, 'annuelle', 't'),
('cae_47', NULL, 'Maillage du territoire par les transports en commun', 'Nombre moyen d''arrêts par km du réseau de transport en commun', 'L''indicateur a pour objectif de mesurer le maillage du territoire par les transports en commun. L''indicateur est basé sur une moyenne tous modes de TC confondus.

D''autres indicateurs peuvent être utilisés pour suivre le maillage du territoire les transports en commun: nb arrêts/hab, km de réseau/hab ou par ha de territoire, % de population desservie dans un rayon de 300-500 mètres... Il est possible de créer ces autres indicateurs dans les indicateurs personnalisés et de les lier à cet indicateur pour en faciliter le suivi.', 'Nombre d''arrêts/km', NULL, NULL, 'f', 'f', NULL, NULL, '1.0.1', '2', NULL, NULL, NULL, 'annuelle', 't'),
('cae_26', NULL, 'Puissance photovoltaïque installée par habitant', 'Puissance photovoltaïque installée sur le territoire par habitant', 'L''installation de panneaux solaires photovoltaïques est possible dans toutes les collectivités. Un indicateur en puissance installée plutôt qu''en production permet de ne pas prendre en compte les différences d''ensoleillement des territoires. Les valeurs cibles sont établies à partir des données collectées dans le cadre des démarches Territoire Engagé Climat-Air-Energie.

Les valeurs cibles sont les suivantes :

-   pour les collectivités > 100 000 habitants : 40 Wc/hab (Métropole) / 60 Wc/hab (DOM-ROM)

-   pour les collectivités > 50 000 habitants : 90 Wc/hab (Métropole) - 120 Wc/hab (DOM-ROM)

-   pour les collectivités < 50 000 habitants : 45 Wc/hab (Métropole) - 180 Wc/hab (DOM-ROM)', 'Wc/hab', NULL, NULL, 't', 'f', NULL, NULL, '1.0.1', '2', 'si identite(population, plus_de_100000) et identite(localisation, Metropole) alors 40 sinon si identite(population, plus_de_100000) et identite(localisation, DOM) alors 60 sinon si identite(population, plus_de_50000) et identite(localisation, Metropole) alors 90 sinon si identite(population, plus_de_50000) et identite(localisation, DOM) alors 120 sinon si identite(population, moins_de_50000) et identite(localisation, Metropole) alors 45 sinon si identite(population, moins_de_50000) et identite(localisation, DOM) alors 180', NULL, 'Valeur cible définie par le programme T.E.T.E.', 'annuelle', 't'),
('emission_polluants_atmo', NULL, 'Émissions de polluants atmosphériques', 'Quantité totale d''émissions de polluants atmosphériques', 'Ces indicateurs estiment les émissions annuelles des six polluants atmosphériques exigés dans le contenu réglementaire des PCAET (décret n°2016-849 du 28 juin 2016 et arrêté du 4 août 2016 relatifs au plan climat-air-énergie territorial) : oxydes d’azote (NOx), les particules PM 10 et PM 2,5 et les composés organiques volatils (COV), tels que définis au I de l’article R. 221-1 du même code, ainsi que le dioxyde de soufre (SO2) et l’ammoniac (NH3).

Les données peuvent être fournies notamment par les associations agréées pour la surveillance de la qualité de l''air (AASQA).

**Objectif opérationnel national fixé par les documents de référence:**

Plan national de réduction des émissions polluantes (décret n°2017-949 du 10 mai 2017): réduction des polluants par rapport aux émissions de 2005 :

-   SO2 (objectifs : 2020 = -55% / 2025 = -66% / 2030 = -77%)

-   Nox (2020 = -50% /2025 = -60% / 2030 = -69%)

-   COV (2020 = -43% / 2025 = -47% /2030 = -52%)

-   PM2,5 (2020 = -27% /2025 = -42% /2030 = -57%)

-   NH3 (2020 = -4% /2025 = -8% / 2030 = -13%)"', 'tonnes', NULL, NULL, 'f', 't', NULL, NULL, '1.0.1', '2', NULL, NULL, NULL, 'annuelle', 't'),
('cae_9', NULL, 'Compacité des formes urbaines', 'Compacité des formes urbaines', 'Les trois indicateurs permettent d''évaluer la compacité des formes urbaines. Il est conseillé de suivre celui qui a le plus de sens pour la collectivité, si elle ne dispose pas des informations pour renseigner les 3.

-   Rapport annuel entre nouvelle surface construite ou réhabilitée sur des sites en reconversion (sites déjà urbanisés : friches industrielles, dents creuses, habitat insalubre...) / nouvelle surface construite en extension (en limite d''urbanisation ou sur des espaces naturels ou agricoles). La comptabilisation se fait sur la base des permis de construire. Pour une agglomération, le ratio de 2 (soit 1/3 en extension et 2/3 en renouvellement) est une bonne performance ; pour une ville-centre les objectifs visés pourront être plus élevés.

-   Nombre de nouveaux logements collectifs et individuels groupés / nb total de logements autorisés dans l’année (disponibles dans la base SITADEL) la valeur moyenne des régions françaises est indiquée pour information (45 %).

-   Part du foncier en friche : L’indicateur permet d’identifier et caractériser les gisements fonciers locaux qualifiés comme étant « en friche ». Les enjeux sont d’effectuer une veille foncière, d’anticiper la formation de friches et d’étudier la mutabilité des espaces en friche. Compacité des formes urbaines', '%', NULL, NULL, 'f', 't', NULL, NULL, '1.0.1', '2', NULL, NULL, NULL, 'annuelle', 't'),
('s_58', '1', 'Quantité de terres agricoles et naturelles consommées par de l''habitat et des zones d''activités', 'Quantité de terres agricoles et naturelles consommées par de l''habitat et des zones d''activités', 'Mesure la quantité de terres agricoles et naturelles qui ont été consommées pour construire des bâtiments ou pour d''autres usages liés à l''urbanisation. Ces données peuvent être obtenues à partir des PLUi (Plan Local d''Urbanisme intercommunal) qui est un document d''urbanisme qui fixe les règles d''utilisation des sols pour les communes d''une intercommunalité. Pour obtenir cet indicateur, on pourra contacter les organisations locales responsables de l''urbanisme, comme les mairies, les services de l''Etat en charge de l''urbanisme, et les offices de tourisme. On pourra également consulter les rapports et les publications de ces organisations qui peuvent fournir des données sur l''urbanisation dans le département, incluant la quantité de terres agricoles et naturelles consommées pour les projets d''urbanisme. Il est possible que ces sources puissent fournir des données sur les permis de construire, les plans d''urbanisme, les études d''impact environnemental, et les statistiques sur les zones urbanisées pour estimer la quantité de terres agricoles et naturelles consommées.

Est égale à la somme des indicateurs "Artificialisation destinée à l’activité" et "Artificialisation destinée à l’habitat" déjà disponible sur Territoires en Transitions.', 'tonnes', NULL, NULL, 'f', 'f', NULL, NULL, '1.0.1', '2', NULL, NULL, NULL, 'annuelle', 't'),
('cae_2.l_pcaet', NULL, 'Consommation énergétique - industrie branche énergie', 'Consommation énergétique de l''industrie branche énergie', NULL, 'GWh', NULL, NULL, 'f', 'f', NULL, 'Branche énergie', '1.0.1', '2', NULL, NULL, NULL, 'annuelle', 't'),
('cae_2.o', NULL, 'Consommation énergétique - combustible liquide', 'Consommation énergétique annuelle du territoire pour les combustibles liquides', NULL, 'GWh', NULL, NULL, 'f', 'f', NULL, 'Combustible liquide', '1.0.0', '2', NULL, NULL, NULL, 'annuelle', 't'),
('cae_2.q', NULL, 'Consommation énergétique - vapeur', 'Consommation énergétique annuelle du territoire pour la vapeur', NULL, 'GWh', NULL, NULL, 'f', 'f', NULL, 'Vapeur', '1.0.0', '2', NULL, NULL, NULL, 'annuelle', 't'),
('cae_2.r', NULL, 'Consommation énergétique - autre vecteur', 'Consommation énergétique annuelle du territoire pour les vecteurs non identifiés', NULL, 'GWh', NULL, NULL, 'f', 'f', NULL, 'Autre', '1.0.1', '2', NULL, NULL, NULL, 'annuelle', 't'),
('cae_3.aa', NULL, 'Production d’énergie renouvelable - Electrique - Méthanisation', 'Production d’énergie renouvelable électrique filière méthanisation', NULL, 'GWh', NULL, NULL, 'f', 'f', NULL, 'Electrique - Méthanisation', '1.0.1', '2', NULL, NULL, NULL, 'annuelle', 't'),
('cae_3.ab', NULL, 'Production d’énergie renouvelable - Electrique - Biomasse solide', 'Production d’énergie renouvelable électrique filière biomasse solide', NULL, 'GWh', NULL, NULL, 'f', 'f', NULL, 'Electrique - Biomasse solide', '1.0.1', '2', NULL, NULL, NULL, 'annuelle', 't'),
('cae_3.ad', NULL, 'Production d’énergie renouvelable - Electrique - Eolien terrestre', 'Production d’énergie renouvelable électrique filière Eolien terrestre', NULL, 'GWh', NULL, NULL, 'f', 'f', NULL, 'Electrique - Eolien terrestre', '1.0.1', '2', NULL, NULL, NULL, 'annuelle', 't'),
('cae_3.af', NULL, 'Production d’énergie renouvelable - Thermique - Méthanisation', 'Production d’énergie renouvelable thermique filière méthanisation', NULL, 'GWh', NULL, NULL, 'f', 'f', NULL, 'Thermique - Méthanisation', '1.0.1', '2', NULL, NULL, NULL, 'annuelle', 't'),
('cae_3.ah', NULL, 'Production d’énergie renouvelable - Thermique - Chaufferies bois collectives et industrielles', 'Production d’énergie renouvelable thermique filière Chaufferies bois collectives et industrielles', NULL, 'GWh', NULL, NULL, 'f', 'f', NULL, 'Thermique - Chaufferies bois', '1.0.1', '2', NULL, NULL, NULL, 'annuelle', 't'),
('cae_3.ai', NULL, 'Production d’énergie renouvelable - Thermique - Bois domestique', 'Production d’énergie renouvelable thermique filière Bois domestique', NULL, 'GWh', NULL, NULL, 'f', 'f', NULL, 'Thermique - Bois domestique', '1.0.1', '2', NULL, NULL, NULL, 'annuelle', 't'),
('cae_3.ak', NULL, 'Production d’énergie renouvelable - Thermique - Géothermie profonde', 'Production d’énergie renouvelable thermique filière Géothermie profonde', NULL, 'GWh', NULL, NULL, 'f', 'f', NULL, 'Thermique - Géothermie profonde', '1.0.1', '2', NULL, NULL, NULL, 'annuelle', 't'),
('cae_3.al', NULL, 'Production d’énergie renouvelable - Thermique - Géothermie de surface et aérothermie (PAC)', 'Production d’énergie renouvelable thermique filière Géothermie de surface et aérothermie (PAC)', NULL, 'GWh', NULL, NULL, 'f', 'f', NULL, 'Thermique - Géothermie de surface et aérothermie (PAC)', '1.0.1', '2', NULL, NULL, NULL, 'annuelle', 't'),
('cae_4.aa', NULL, 'Emissions de Nox - Résidentiel', 'Quantité totale d''émissions d''Oxyde d''azote - Résidentiel', NULL, 'tonnes', NULL, NULL, 'f', 'f', NULL, 'Résidentiel', '1.0.1', '2', NULL, NULL, NULL, 'annuelle', 't'),
('cae_4.ab', NULL, 'Emissions de Nox - Tertiaire', 'Quantité totale d''émissions d''Oxyde d''azote - Tertiaire', NULL, 'tonnes', NULL, NULL, 'f', 'f', NULL, 'Tertiaire', '1.0.1', '2', NULL, NULL, NULL, 'annuelle', 't'),
('cae_4.ad', NULL, 'Emissions de Nox - Déchets', 'Quantité totale d''émissions d''Oxyde d''azote - Déchets', NULL, 'tonnes', NULL, NULL, 'f', 'f', NULL, 'Déchets', '1.0.1', '2', NULL, NULL, NULL, 'annuelle', 't'),
('cae_4.ae', NULL, 'Emissions de Nox - Industrie hors branche énergie', 'Quantité totale d''émissions d''Oxyde d''azote - Industrie hors branche énergie', NULL, 'tonnes', NULL, NULL, 'f', 'f', NULL, 'Industrie', '1.0.1', '2', NULL, NULL, NULL, 'annuelle', 't'),
('cae_4.af', NULL, 'Emissions de Nox - Industrie branche énergie', 'Quantité totale d''émissions d''Oxyde d''azote - Industrie branche énergie', NULL, 'tonnes', NULL, NULL, 'f', 'f', NULL, 'Branche énergie', '1.0.1', '2', NULL, NULL, NULL, 'annuelle', 't'),
('cae_4.ba', NULL, 'Emissions de PM10 - Résidentiel', 'Quantité totale d''émissions de particules fines PM 10 - Résidentiel', NULL, 'tonnes', NULL, NULL, 'f', 'f', NULL, 'Résidentiel', '1.0.1', '2', NULL, NULL, NULL, 'annuelle', 't'),
('cae_4.bb', NULL, 'Emissions de PM10 - Tertiaire', 'Quantité totale d''émissions de particules fines PM 10 - Tertiaire', NULL, 'tonnes', NULL, NULL, 'f', 'f', NULL, 'Tertiaire', '1.0.1', '2', NULL, NULL, NULL, 'annuelle', 't'),
('cae_4.bd', NULL, 'Emissions de PM10 - Déchets', 'Quantité totale d''émissions de particules fines PM 10 - Déchets', NULL, 'tonnes', NULL, NULL, 'f', 'f', NULL, 'Déchets', '1.0.1', '2', NULL, NULL, NULL, 'annuelle', 't'),
('cae_4.be', NULL, 'Emissions de PM10 - Industrie hors branche énergie', 'Quantité totale d''émissions de particules fines PM 10 - Industrie hors branche énergie', NULL, 'tonnes', NULL, NULL, 'f', 'f', NULL, 'Industrie', '1.0.1', '2', NULL, NULL, NULL, 'annuelle', 't'),
('cae_4.bf', NULL, 'Emissions de PM10 - Industrie branche énergie', 'Quantité totale d''émissions de particules fines PM 10 - Industrie branche énergie', NULL, 'tonnes', NULL, NULL, 'f', 'f', NULL, 'Branche énergie', '1.0.1', '2', NULL, NULL, NULL, 'annuelle', 't'),
('cae_4.ca', NULL, 'Emissions de PM2,5 - Résidentiel', 'Quantité totale d''émissions de particules fines PM 2.5 - Résidentiel', NULL, 'tonnes', NULL, NULL, 'f', 'f', NULL, 'Résidentiel', '1.0.1', '2', NULL, NULL, NULL, 'annuelle', 't'),
('cae_4.cb', NULL, 'Emissions de PM2,5 - Tertiaire', 'Quantité totale d''émissions de particules fines PM 2.5 - Tertiaire', NULL, 'tonnes', NULL, NULL, 'f', 'f', NULL, 'Tertiaire', '1.0.1', '2', NULL, NULL, NULL, 'annuelle', 't'),
('cae_4.cd', NULL, 'Emissions de PM2,5 - Déchets', 'Quantité totale d''émissions de particules fines PM 2.5 - Déchets', NULL, 'tonnes', NULL, NULL, 'f', 'f', NULL, 'Déchets', '1.0.1', '2', NULL, NULL, NULL, 'annuelle', 't'),
('cae_4.ce', NULL, 'Emissions de PM2,5 - Industrie hors branche énergie', 'Quantité totale d''émissions de particules fines PM 2.5 - Industrie hors branche énergie', NULL, 'tonnes', NULL, NULL, 'f', 'f', NULL, 'Industrie', '1.0.1', '2', NULL, NULL, NULL, 'annuelle', 't'),
('cae_4.cf', NULL, 'Emissions de PM2,5 - Industrie branche énergie', 'Quantité totale d''émissions de particules fines PM 2.5 - Industrie branche énergie', NULL, 'tonnes', NULL, NULL, 'f', 'f', NULL, 'Branche énergie', '1.0.1', '2', NULL, NULL, NULL, 'annuelle', 't'),
('cae_4.da', NULL, 'Emissions de COV - Résidentiel', 'Quantité totale d''émissions de Composés organiques volatils non méthaniques - Résidentiel', NULL, 'tonnes', NULL, NULL, 'f', 'f', NULL, 'Résidentiel', '1.0.1', '2', NULL, NULL, NULL, 'annuelle', 't'),
('cae_4.db', NULL, 'Emissions de COV - Tertiaire', 'Quantité totale d''émissions de Composés organiques volatils non méthaniques - Tertiaire', NULL, 'tonnes', NULL, NULL, 'f', 'f', NULL, 'Tertiaire', '1.0.1', '2', NULL, NULL, NULL, 'annuelle', 't'),
('cae_4.dd', NULL, 'Emissions de COV - Déchets', 'Quantité totale d''émissions de Composés organiques volatils non méthaniques - Déchets', NULL, 'tonnes', NULL, NULL, 'f', 'f', NULL, 'Déchets', '1.0.1', '2', NULL, NULL, NULL, 'annuelle', 't'),
('cae_4.de', NULL, 'Emissions de COV - Industrie hors branche énergie', 'Quantité totale d''émissions de Composés organiques volatils non méthaniques - Industrie hors branche énergie', NULL, 'tonnes', NULL, NULL, 'f', 'f', NULL, 'Industrie', '1.0.1', '2', NULL, NULL, NULL, 'annuelle', 't'),
('cae_4.df', NULL, 'Emissions de COV - Industrie branche énergie', 'Quantité totale d''émissions de Composés organiques volatils non méthaniques - Industrie branche énergie', NULL, 'tonnes', NULL, NULL, 'f', 'f', NULL, 'Branche énergie', '1.0.1', '2', NULL, NULL, NULL, 'annuelle', 't'),
('cae_4.ea', NULL, 'Emissions de SO2 - Résidentiel', 'Quantité totale d''émissions de Dioxyde de soufre - Résidentiel', NULL, 'tonnes', NULL, NULL, 'f', 'f', NULL, 'Résidentiel', '1.0.1', '2', NULL, NULL, NULL, 'annuelle', 't'),
('cae_4.eb', NULL, 'Emissions de SO2 - Tertiaire', 'Quantité totale d''émissions de Dioxyde de soufre - Tertiaire', NULL, 'tonnes', NULL, NULL, 'f', 'f', NULL, 'Tertiaire', '1.0.1', '2', NULL, NULL, NULL, 'annuelle', 't'),
('cae_4.ed', NULL, 'Emissions de SO2 - Déchets', 'Quantité totale d''émissions de Dioxyde de soufre - Déchets', NULL, 'tonnes', NULL, NULL, 'f', 'f', NULL, 'Déchets', '1.0.1', '2', NULL, NULL, NULL, 'annuelle', 't'),
('cae_4.ee', NULL, 'Emissions de SO2 - Industrie hors branche énergie', 'Quantité totale d''émissions de Dioxyde de soufre - Industrie hors branche énergie', NULL, 'tonnes', NULL, NULL, 'f', 'f', NULL, 'Industrie', '1.0.1', '2', NULL, NULL, NULL, 'annuelle', 't'),
('cae_4.ef', NULL, 'Emissions de SO2 - Industrie branche énergie', 'Quantité totale d''émissions de Dioxyde de soufre - Industrie branche énergie', NULL, 'tonnes', NULL, NULL, 'f', 'f', NULL, 'Branche énergie', '1.0.1', '2', NULL, NULL, NULL, 'annuelle', 't'),
('cae_4.fa', NULL, 'Emissions de NH3 - Résidentiel', 'Quantité totale d''émissions d''Ammoniac - Résidentiel', NULL, 'tonnes', NULL, NULL, 'f', 'f', NULL, 'Résidentiel', '1.0.1', '2', NULL, NULL, NULL, 'annuelle', 't'),
('cae_4.fb', NULL, 'Emissions de NH3 - Tertiaire', 'Quantité totale d''émissions d''Ammoniac - Tertiaire', NULL, 'tonnes', NULL, NULL, 'f', 'f', NULL, 'Tertiaire', '1.0.1', '2', NULL, NULL, NULL, 'annuelle', 't'),
('cae_4.fd', NULL, 'Emissions de NH3 - Déchets', 'Quantité totale d''émissions d''Ammoniac - Déchets', NULL, 'tonnes', NULL, NULL, 'f', 'f', NULL, 'Déchets', '1.0.1', '2', NULL, NULL, NULL, 'annuelle', 't'),
('cae_4.fe', NULL, 'Emissions de NH3 - Industrie hors branche énergie', 'Quantité totale d''émissions d''Ammoniac - Industrie hors branche énergie', NULL, 'tonnes', NULL, NULL, 'f', 'f', NULL, 'Industrie', '1.0.1', '2', NULL, NULL, NULL, 'annuelle', 't'),
('cae_4.ff', NULL, 'Emissions de NH3 - Industrie branche énergie', 'Quantité totale d''émissions d''Ammoniac - Industrie branche énergie', NULL, 'tonnes', NULL, NULL, 'f', 'f', NULL, 'Branche énergie', '1.0.1', '2', NULL, NULL, NULL, 'annuelle', 't'),
('cae_3.ap', '6', 'Production d’énergie renouvelable - Thermique - Autre filière', 'Production d’énergie renouvelable thermique autre filière', 'Cet indicateur est spécifique à certains EPCIs.', 'GWh', NULL, NULL, 'f', 'f', NULL, 'Thermique - Autre', '1.0.1', '2', NULL, NULL, NULL, 'annuelle', 't'),
('cae_3.aq', '5', 'Production d’énergie renouvelable - Electrique - Hydrolien', 'Production d’énergie renouvelable électrique filière hydrolien', 'Cet indicateur est spécifique à deux EPCIs.', 'GWh', NULL, NULL, 'f', 'f', NULL, 'Electrique - Hydrolien', '1.0.1', '2', NULL, NULL, NULL, 'annuelle', 't'),
('cae_6.cc', NULL, 'Production de biodéchets collectés sélectivement', 'Déchets fermentescibles collectés sélectivement, soit en porte-à-porte, soit en apport volontaire', 'Déchets fermentescibles', 'kg/hab', NULL, NULL, 'f', 'f', NULL, 'Biodéchets', '1.0.1', '2', NULL, NULL, NULL, 'annuelle', 't'),
('cae_26.ab', NULL, 'Puissance photovoltaïque installée - Thermodynamique', 'Puissance photovoltaïque installée - Thermodynamique', NULL, 'MW', NULL, NULL, 'f', 'f', NULL, 'Thermodynamique', '1.0.1', '2', NULL, NULL, NULL, 'annuelle', 't'),
('cae_26.ac', NULL, 'Puissance photovoltaïque installée - Batterie', 'Puissance photovoltaïque installée - Batterie', NULL, 'MW', NULL, NULL, 'f', 'f', NULL, 'Batterie', '1.0.1', '2', NULL, NULL, NULL, 'annuelle', 't'),
('energie.a', NULL, 'Puissance des installations électriques - Eolien', 'Puissance des installations électriques - Eolien', NULL, 'MW', NULL, NULL, 'f', 'f', NULL, 'Eolien', '1.0.1', '2', NULL, NULL, NULL, 'annuelle', 't'),
('energie.d', NULL, 'Puissance des installations électriques - Géothermie', 'Puissance des installations électriques - Géothermie', NULL, 'MW', NULL, NULL, 'f', 'f', NULL, 'Géothermie', '1.0.1', '2', NULL, NULL, NULL, 'annuelle', 't'),
('energie.e', NULL, 'Puissance des installations électriques - Energies Marines', 'Puissance des installations électriques - Energies Marines', NULL, 'MW', NULL, NULL, 'f', 'f', NULL, 'Energies Marines', '1.0.1', '2', NULL, NULL, NULL, 'annuelle', 't'),
('energie.g', NULL, 'Puissance des installations électriques - Thermique non renouvelable', 'Puissance des installations électriques - Thermique non renouvelable', NULL, 'MW', NULL, NULL, 'f', 'f', NULL, 'Thermique non renouvelable', '1.0.1', '2', NULL, NULL, NULL, 'annuelle', 't'),
('eau_1.g', NULL, 'Prélèvements d''eau par usage - Eaux douces souterraines', 'Prélèvements d''eau par usage - Eaux douces souterraines', NULL, 'm3', NULL, NULL, 'f', 'f', NULL, 'Eaux douces souterraines', '1.0.1', '2', NULL, NULL, NULL, 'annuelle', 't'),
('eau_1.h', NULL, 'Prélèvements d''eau par usage - Eaux douces superficielles', 'Prélèvements d''eau par usage - Eaux douces superficielles', NULL, 'm3', NULL, NULL, 'f', 'f', NULL, 'Eaux douces superficielles', '1.0.1', '2', NULL, NULL, NULL, 'annuelle', 't'),
('eau_1.i', NULL, 'Prélèvements d''eau par usage - Eaux saumâtres', 'Prélèvements d''eau par usage - Eaux saumâtres', NULL, 'm3', NULL, NULL, 'f', 'f', NULL, 'Eaux saumâtres', '1.0.1', '2', NULL, NULL, NULL, 'annuelle', 't'),
('dist_dt_co2', NULL, 'Emissions de CO2 moyennes pour les déplacements domicile-travail', 'Emissions de CO2 moyennes par personne et par semaine pour les déplacements domicile-travail', 'L''indicateur représente les émissions de CO2e moyennes hebdomadaires, produites par les déplacements domicile-travail', 'kg', NULL, NULL, 'f', 'f', NULL, NULL, '1.0.1', '2', NULL, NULL, NULL, 'annuelle', 't'),
('cae_4.ai', NULL, 'Emissions de Nox - Chantiers', 'Quantité totale d''émissions d''Oxyde d''azote - Chantiers', NULL, 'tonnes', NULL, NULL, 'f', 'f', NULL, 'Chantiers', '1.0.1', '2', NULL, NULL, NULL, 'annuelle', 't'),
('cae_4.bi', NULL, 'Emissions de PM10 - Chantiers', 'Quantité totale d''émissions de particules fines PM 10 - Chantiers', NULL, 'tonnes', NULL, NULL, 'f', 'f', NULL, 'Chantiers', '1.0.1', '2', NULL, NULL, NULL, 'annuelle', 't'),
('cae_4.ci', NULL, 'Emissions de PM2,5 - Chantiers', 'Quantité totale d''émissions de particules fines PM 2.5 - Chantiers', NULL, 'tonnes', NULL, NULL, 'f', 'f', NULL, 'Chantiers', '1.0.1', '2', NULL, NULL, NULL, 'annuelle', 't'),
('cae_4.di', NULL, 'Emissions de COV - Chantiers', 'Quantité totale d''émissions de Composés organiques volatils non méthaniques - Chantiers', NULL, 'tonnes', NULL, NULL, 'f', 'f', NULL, 'Chantiers', '1.0.1', '2', NULL, NULL, NULL, 'annuelle', 't'),
('cae_4.ei', NULL, 'Emissions de SO2 - Chantiers', 'Quantité totale d''émissions de Dioxyde de soufre - Chantiers', NULL, 'tonnes', NULL, NULL, 'f', 'f', NULL, 'Chantiers', '1.0.1', '2', NULL, NULL, NULL, 'annuelle', 't'),
('cae_4.fi', NULL, 'Emissions de NH3 - Chantiers', 'Quantité totale d''émissions d''Ammoniac - Chantiers', NULL, 'tonnes', NULL, NULL, 'f', 'f', NULL, 'Chantiers', '1.0.1', '2', NULL, NULL, NULL, 'annuelle', 't'),
('cae_3.aw', NULL, 'Production d’énergie renouvelable - Thermique - Froid', 'Production d’énergie renouvelable thermique froid', NULL, 'GWh', NULL, NULL, 'f', 'f', NULL, 'Thermique - Froid', '1.0.1', '2', NULL, NULL, NULL, 'annuelle', 't'),
('cae_3.d', NULL, 'Production d’énergie renouvelable - Gaz - Biocarburant', 'Production d’énergie renouvelable - injection de gaz nette générée par les installations du territoire filière biocarburant', NULL, 'GWh', NULL, NULL, 'f', 'f', NULL, 'Gaz - Biocarburant', '1.0.1', '2', NULL, NULL, NULL, 'annuelle', 't'),
('part_v_h_im', NULL, 'Part de marché des véhicules électriques dans les immatriculations annuelles', NULL, 'L''indicateur représente la part des véhicules électriques parmi les véhicules nouvellement immatriculés cette année là. L''indicateur est disponible selon l''axe suivant : type de véhicule.', '%', NULL, NULL, 'f', 'f', NULL, NULL, '1.0.0', '2', NULL, NULL, NULL, 'annuelle', 't')
) as v(identifiant_referentiel, groupement_id, titre, titre_long, description, unite, borne_min, borne_max, participation_score, sans_valeur_utilisateur, valeur_calcule, titre_court, version, precision, expr_cible, expr_seuil, libelle_cible_seuil, periodicite, total_est_cumul_des_sous_indicateurs)
where not exists (select 1 from public.indicateur_definition e where e.identifiant_referentiel = v.identifiant_referentiel);

insert into public.indicateur_groupe (parent, enfant)
select p.id, e.id from (values
('cae_11', 's_58'),
('cae_2.a', 'cae_2.l_pcaet'),
('cae_2.a', 'cae_2.o'),
('cae_2.a', 'cae_2.q'),
('cae_2.a', 'cae_2.r'),
('cae_26', 'cae_26.a'),
('cae_26.a', 'cae_26.ab'),
('cae_26.a', 'cae_26.ac'),
('cae_3.a', 'cae_3.aa'),
('cae_3.a', 'cae_3.ab'),
('cae_3.a', 'cae_3.ad'),
('cae_3.a', 'cae_3.af'),
('cae_3.a', 'cae_3.ah'),
('cae_3.a', 'cae_3.ai'),
('cae_3.a', 'cae_3.ak'),
('cae_3.a', 'cae_3.al'),
('cae_3.a', 'cae_3.ap'),
('cae_3.a', 'cae_3.aq'),
('cae_3.a', 'cae_3.aw'),
('cae_3.a', 'cae_3.d'),
('cae_4.a', 'cae_4.ai'),
('cae_4.a1', 'cae_4.aa'),
('cae_4.a1', 'cae_4.ab'),
('cae_4.a2', 'cae_4.ad'),
('cae_4.a2', 'cae_4.ae'),
('cae_4.a2', 'cae_4.af'),
('cae_4.b', 'cae_4.bi'),
('cae_4.b1', 'cae_4.ba'),
('cae_4.b1', 'cae_4.bb'),
('cae_4.b2', 'cae_4.bd'),
('cae_4.b2', 'cae_4.be'),
('cae_4.b2', 'cae_4.bf'),
('cae_4.c', 'cae_4.ci'),
('cae_4.c1', 'cae_4.ca'),
('cae_4.c1', 'cae_4.cb'),
('cae_4.c2', 'cae_4.cd'),
('cae_4.c2', 'cae_4.ce'),
('cae_4.c2', 'cae_4.cf'),
('cae_4.d', 'cae_4.di'),
('cae_4.d1', 'cae_4.da'),
('cae_4.d1', 'cae_4.db'),
('cae_4.d2', 'cae_4.dd'),
('cae_4.d2', 'cae_4.de'),
('cae_4.d2', 'cae_4.df'),
('cae_4.e', 'cae_4.ei'),
('cae_4.e1', 'cae_4.ea'),
('cae_4.e1', 'cae_4.eb'),
('cae_4.e2', 'cae_4.ed'),
('cae_4.e2', 'cae_4.ee'),
('cae_4.e2', 'cae_4.ef'),
('cae_4.f', 'cae_4.fi'),
('cae_4.f1', 'cae_4.fa'),
('cae_4.f1', 'cae_4.fb'),
('cae_4.f2', 'cae_4.fd'),
('cae_4.f2', 'cae_4.fe'),
('cae_4.f2', 'cae_4.ff'),
('cae_47', 'cae_47.a'),
('cae_6.c', 'cae_6.cc'),
('cae_9', 'cae_9.a'),
('cae_9', 'cae_9.b'),
('cae_9', 'cae_9.c'),
('dist_dt_co2', 'dist_dt_co2.a'),
('dist_dt_co2', 'dist_dt_co2.b'),
('dist_dt_co2', 'dist_dt_co2.c'),
('eau_1', 'eau_1.g'),
('eau_1', 'eau_1.h'),
('eau_1', 'eau_1.i'),
('emission_polluants_atmo', 'cae_4.a'),
('emission_polluants_atmo', 'cae_4.b'),
('emission_polluants_atmo', 'cae_4.c'),
('emission_polluants_atmo', 'cae_4.d'),
('emission_polluants_atmo', 'cae_4.e'),
('emission_polluants_atmo', 'cae_4.f'),
('emission_polluants_atmo', 'cae_4.g'),
('energie', 'energie.a'),
('energie', 'energie.d'),
('energie', 'energie.e'),
('energie', 'energie.g'),
('part_v_h_im', 'part_v_h_im.a'),
('part_v_h_im', 'part_v_h_im.b'),
('part_v_h_im', 'part_v_h_im.c'),
('part_v_h_im', 'part_v_h_im.d'),
('part_v_h_im', 'part_v_h_im.ef'),
('part_v_h_im', 'part_v_h_im.g'),
('s_45.a', 's_45.aa'),
('s_45.a', 's_45.ab'),
('s_45.a', 's_45.ac'),
('s_45.a', 's_45.ad'),
('s_45.a', 's_45.ae'),
('s_45.a', 's_45.af'),
('s_66', 's_66.a'),
('s_66', 's_66.b'),
('s_66', 's_66.c'),
('s_66', 's_66.d'),
('s_66', 's_66.e'),
('s_66', 's_66.f'),
('s_66', 's_66.g')
) as v(parent, enfant)
join public.indicateur_definition p on p.identifiant_referentiel = v.parent and p.collectivite_id is null
join public.indicateur_definition e on e.identifiant_referentiel = v.enfant and e.collectivite_id is null
on conflict do nothing;
end if;
end
$ct4999$;

COMMIT;
