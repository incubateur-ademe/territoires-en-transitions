-- Le PCAET importé dans Paris 4e appartient à la Ville (arbitrage TET-6518).
-- Les blobs restent gérés par l'API Storage, jamais par un UPDATE storage.objects.
CREATE OR REPLACE FUNCTION pg_temp.arrondissements_paris_pcaet_files(paris_id integer, city_id integer)
RETURNS TABLE(source_bucket text, target_bucket text, name text, filename text, size bigint, issue text)
LANGUAGE plpgsql AS $$
BEGIN
    RETURN QUERY
    -- fichier_id n'a pas de FK. Plusieurs liens vers le même fichier sont permis,
    -- à condition qu'il figure parmi les pièces additionnelles du PCAET.
    WITH links AS (
        SELECT doc.fichier_id, d.collectivite_id = paris_id AND d.type = 'pcaet' AS additional
        FROM public.demarche_document_additional doc
        JOIN public.demarche d ON d.id = doc.demarche_id
        WHERE doc.collectivite_id = paris_id
        UNION ALL
        SELECT fichier_id, false FROM public.demarche_document WHERE collectivite_id = paris_id
        UNION ALL
        SELECT fichier_id, false FROM public.annexe WHERE collectivite_id = paris_id
    ), documents AS (
        SELECT fichier_id, bool_or(additional) AS pcaet
        FROM links WHERE fichier_id IS NOT NULL GROUP BY fichier_id
    ), library AS (
        SELECT f.id, f.hash, f.filename FROM labellisation.bibliotheque_fichier f
        WHERE f.collectivite_id = paris_id
    ), sources AS (
        SELECT o.bucket_id, o.name, (o.metadata->>'size')::bigint AS size,
            count(*) OVER (PARTITION BY o.name) AS source_count
        FROM public.collectivite_bucket cb
        JOIN storage.objects o ON o.bucket_id = cb.bucket_id
        WHERE cb.collectivite_id = paris_id
    )
    -- Conserver aussi les références orphelines et les objets non identifiés.
    SELECT s.bucket_id, destination.bucket_id, s.name, f.filename, s.size,
        CASE
            WHEN f.id IS NULL AND doc.fichier_id IS NOT NULL
                THEN format('Fichier #%s absent de la bibliothèque de Paris 4e', doc.fichier_id)
            WHEN f.id IS NULL THEN format('Objet inconnu dans le bucket %s : %s', s.bucket_id, s.name)
            WHEN doc.pcaet IS NOT TRUE THEN format('Fichier hors dossier PCAET : %s', f.filename)
            WHEN s.bucket_id IS NULL THEN format('Objet source absent : %s', f.filename)
            WHEN s.source_count > 1 THEN format('Objet présent dans plusieurs buckets sources : %s', f.filename)
            WHEN s.size IS NULL THEN format('Taille source absente : %s', f.filename)
            WHEN destination.bucket_id IS NULL THEN 'Bucket principal de Paris introuvable'
        END
    FROM documents doc
    FULL JOIN library f ON f.id = doc.fichier_id
    FULL JOIN sources s ON s.name = f.hash
    LEFT JOIN (
        -- Même choix que CollectiviteBucketRepository.findBucketId.
        SELECT b.bucket_id FROM public.collectivite_bucket b
        WHERE b.collectivite_id = city_id ORDER BY b.bucket_id LIMIT 1
    ) destination ON true
    ORDER BY s.bucket_id, s.name;
END;
$$;

CREATE OR REPLACE FUNCTION pg_temp.arrondissements_check_paris_pcaet(paris_id integer, city_id integer)
RETURNS boolean LANGUAGE plpgsql AS $$
DECLARE
    blocked boolean := false;
    selected_plan_id integer;
    selected_demarche_id integer;
    file record;
BEGIN
    -- Bases antérieures à l'import du PCAET et fixtures minimales : aucun
    -- changement de comportement si les tables métier ne sont pas présentes.
    IF to_regclass('public.axe') IS NULL OR to_regclass('public.demarche') IS NULL THEN
        IF EXISTS (
            SELECT 1 FROM storage.objects o JOIN public.collectivite_bucket cb ON cb.bucket_id = o.bucket_id
            WHERE cb.collectivite_id = paris_id
        ) THEN
            RAISE NOTICE 'BLOCAGE : fichiers Paris 4e sans dossier PCAET identifiable';
            RETURN true;
        END IF;
        RETURN false;
    END IF;
    FOR file IN SELECT * FROM pg_temp.arrondissements_paris_pcaet_files(paris_id, city_id)
    LOOP
        IF file.issue IS NOT NULL THEN
            RAISE NOTICE 'BLOCAGE : %', file.issue;
            blocked := true;
        ELSIF NOT EXISTS (
            SELECT 1 FROM storage.objects copied
            WHERE copied.bucket_id = file.target_bucket AND copied.name = file.name
                AND (copied.metadata->>'size')::bigint = file.size
        ) THEN
            RAISE NOTICE 'BLOCAGE : copie absente ou taille différente dans Paris pour %', file.filename;
            blocked := true;
        END IF;
    END LOOP;
    IF NOT EXISTS (SELECT 1 FROM public.axe WHERE collectivite_id = paris_id)
       AND NOT EXISTS (SELECT 1 FROM public.demarche WHERE collectivite_id = paris_id) THEN
        RETURN blocked;
    END IF;

    IF (SELECT count(*) FROM public.axe WHERE collectivite_id = paris_id AND parent IS NULL) <> 1
       OR (SELECT count(*) FROM public.demarche WHERE collectivite_id = paris_id) <> 1 THEN
        RAISE NOTICE 'BLOCAGE : un seul plan et une seule démarche PCAET attendus dans Paris 4e';
        RETURN true;
    END IF;
    SELECT id INTO selected_plan_id FROM public.axe
    WHERE collectivite_id = paris_id AND parent IS NULL AND source = 'reprise_tec';
    SELECT id INTO selected_demarche_id FROM public.demarche WHERE collectivite_id = paris_id AND type = 'pcaet';
    IF selected_plan_id IS NULL OR selected_demarche_id IS NULL OR NOT EXISTS (
        SELECT 1 FROM public.demarche_plan_action link
        WHERE link.demarche_id = selected_demarche_id AND link.plan_action_id = selected_plan_id
    ) THEN
        RAISE NOTICE 'BLOCAGE : rattachement du plan PCAET importé à sa démarche non confirmé';
        RETURN true;
    END IF;

    IF EXISTS (SELECT 1 FROM public.demarche WHERE collectivite_id = city_id AND type = 'pcaet')
       OR EXISTS (SELECT 1 FROM public.axe WHERE collectivite_id = city_id AND parent IS NULL AND source = 'reprise_tec') THEN
        RAISE NOTICE 'BLOCAGE : Paris possède déjà un dossier ou plan PCAET importé, arbitrage requis';
        blocked := true;
    END IF;

    IF EXISTS (SELECT 1 FROM public.axe WHERE collectivite_id = paris_id AND plan IS DISTINCT FROM selected_plan_id)
       OR EXISTS (
        SELECT 1 FROM public.fiche_action f WHERE f.collectivite_id = paris_id AND NOT EXISTS (
            SELECT 1 FROM public.fiche_action_axe link JOIN public.axe a ON a.id = link.axe_id
            WHERE link.fiche_id = f.id AND a.collectivite_id = paris_id AND a.plan = selected_plan_id
        )
    ) THEN
        RAISE NOTICE 'BLOCAGE : axes ou fiches de Paris 4e hors du plan PCAET identifié';
        blocked := true;
    END IF;

    IF EXISTS (
        SELECT 1 FROM public.fiche_action_axe link JOIN public.axe a ON a.id = link.axe_id
        JOIN public.fiche_action f ON f.id = link.fiche_id
        WHERE a.collectivite_id = paris_id AND f.collectivite_id <> paris_id
        UNION ALL
        SELECT 1 FROM public.fiche_action_structure_tag link JOIN public.structure_tag t ON t.id = link.structure_tag_id
        JOIN public.fiche_action f ON f.id = link.fiche_id
        WHERE t.collectivite_id = paris_id AND f.collectivite_id <> paris_id
        UNION ALL
        SELECT 1 FROM public.fiche_action_libre_tag link JOIN public.libre_tag t ON t.id = link.libre_tag_id
        JOIN public.fiche_action f ON f.id = link.fiche_id
        WHERE t.collectivite_id = paris_id AND f.collectivite_id <> paris_id
    ) THEN
        RAISE NOTICE 'BLOCAGE : plan ou tags du PCAET utilisés par des fiches hors de Paris 4e';
        blocked := true;
    END IF;

    IF EXISTS (
        SELECT 1 FROM public.indicateur_valeur v
        JOIN public.indicateur_source_metadonnee m ON m.id = v.metadonnee_id
        WHERE v.collectivite_id = paris_id AND m.source_id = 'pcaet-collectivite'
            AND NOT EXISTS (SELECT 1 FROM public.demarche_pcaet_source_metadonnee dm
                WHERE dm.demarche_id = selected_demarche_id AND dm.metadonnee_id = m.id
                    AND dm.collectivite_id = paris_id)
    ) OR EXISTS (
        SELECT 1 FROM public.indicateur_valeur incoming
        JOIN public.indicateur_source_metadonnee im ON im.id = incoming.metadonnee_id
        JOIN public.indicateur_valeur existing ON existing.collectivite_id = city_id
            AND existing.indicateur_id = incoming.indicateur_id AND existing.date_valeur = incoming.date_valeur
            AND existing.periodicite = incoming.periodicite
        JOIN public.indicateur_source_metadonnee em ON em.id = existing.metadonnee_id
        WHERE incoming.collectivite_id = paris_id AND im.source_id = 'pcaet-collectivite'
            AND em.source_id = 'pcaet-collectivite'
    ) THEN
        RAISE NOTICE 'BLOCAGE : source des valeurs PCAET ambiguë ou valeurs PCAET déjà présentes dans Paris';
        blocked := true;
    END IF;

    IF EXISTS (
        SELECT 1 FROM labellisation.bibliotheque_fichier incoming
        JOIN labellisation.bibliotheque_fichier existing ON existing.hash = incoming.hash AND existing.collectivite_id = city_id
        WHERE incoming.collectivite_id = paris_id
    ) THEN
        RAISE NOTICE 'BLOCAGE : document du PCAET déjà référencé dans la bibliothèque de Paris';
        blocked := true;
    END IF;
    RETURN blocked;
END;
$$;
