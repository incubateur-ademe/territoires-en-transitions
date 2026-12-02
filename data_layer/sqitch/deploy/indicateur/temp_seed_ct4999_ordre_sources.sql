-- Deploy tet:indicateur/temp_seed_ct4999_ordre_sources to pg
-- requires: indicateur/temp_seed_ct4999_enfants_predefinis

BEGIN;

update public.indicateur_source s
set libelle = v.libelle, ordre_affichage = v.ordre_affichage::integer
from (values
('agencebio', 'Agence Bio', 1),
('agreste', 'AGRESTE', 1),
('aldo', 'ALDO', 1),
('atmo', 'Atmo', 1),
('cerema', 'Cerema', 1),
('eau_france', 'Eau France', 1),
('ecolab', 'Ecolab', 1),
('geovelo', 'GEOVELO', 1),
('insee', 'INSEE', 1),
('macantine', 'Ma Cantine', 1),
('odre', 'ODRE', 1),
('openstreetmap', 'OpenStreetMap', 1),
('pcaet-collectivite', 'PCAET collectivité', null),
('rare', 'RARE-OREC-AASQA', 0),
('Registre de Preuve de Covoiturage', 'Registre de Preuve de Covoiturage', 1),
('rpc', 'Registre de Preuve de Covoiturage', 1),
('sdes', 'SDES', 1),
('sinoe', 'SINOE-ADEME', 1),
('snbc', 'SNBC', 2),
('snbc3', 'SNBC3', 2),
('transportdatagouv', 'TransportDataGouv', 1)
) as v(id, libelle, ordre_affichage)
where s.id = v.id and (s.libelle, s.ordre_affichage) is distinct from (v.libelle, v.ordre_affichage::integer);

COMMIT;
