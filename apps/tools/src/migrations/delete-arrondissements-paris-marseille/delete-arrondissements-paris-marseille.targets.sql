-- Même périmètre avant la copie des PDF et, sous verrou, avant le nettoyage.
CREATE OR REPLACE FUNCTION pg_temp.arrondissements_target_ids(apply boolean)
RETURNS integer[] LANGUAGE plpgsql AS $$
DECLARE
    target_ids integer[];
    code_count integer;
BEGIN
    SELECT coalesce(array_agg(id ORDER BY id), ARRAY[]::integer[]), count(DISTINCT commune_code)
    INTO target_ids, code_count FROM public.collectivite
    WHERE type = 'commune' AND commune_code::text IN (
        SELECT code::text FROM generate_series(13201, 13216) AS code
        UNION ALL SELECT code::text FROM generate_series(75101, 75120) AS code
    );

    IF cardinality(target_ids) <> code_count THEN
        RAISE EXCEPTION 'Plusieurs espaces portent le même code arrondissement : arbitrage requis';
    END IF;
    -- Après succès, le rejeu sans cible est sans effet.
    IF apply AND code_count NOT IN (0, 36) THEN
        RAISE EXCEPTION 'Périmètre incomplet : % arrondissements sur 36', code_count;
    END IF;
    RETURN target_ids;
END;
$$;
