-- Le PCAET importé dans Paris 4e appartient à la Ville (arbitrage TET-6518).
-- Les blobs restent gérés par l'API Storage, jamais par un UPDATE storage.objects.
CREATE OR REPLACE FUNCTION pg_temp.arrondissements_paris_pcaet_files(paris_id integer, city_id integer)
RETURNS TABLE(source_bucket text, target_bucket text, name text, filename text, size bigint)
LANGUAGE plpgsql AS $$
BEGIN
    RETURN QUERY
    SELECT cb.bucket_id, destination.bucket_id, o.name, f.filename, (o.metadata->>'size')::bigint
    FROM public.collectivite_bucket cb
    JOIN storage.objects o ON o.bucket_id = cb.bucket_id
    JOIN labellisation.bibliotheque_fichier f ON f.collectivite_id = paris_id AND f.hash::text = o.name
    CROSS JOIN LATERAL (
        -- Même choix que CollectiviteBucketRepository.findBucketId.
        SELECT b.bucket_id FROM public.collectivite_bucket b
        WHERE b.collectivite_id = city_id ORDER BY b.bucket_id LIMIT 1
    ) destination
    WHERE cb.collectivite_id = paris_id AND EXISTS (
        SELECT 1 FROM public.demarche_document_additional doc
        JOIN public.demarche d ON d.id = doc.demarche_id
        WHERE doc.fichier_id = f.id AND doc.collectivite_id = paris_id
            AND d.collectivite_id = paris_id AND d.type = 'pcaet'
    )
    ORDER BY cb.bucket_id, o.name;
END;
$$;

CREATE OR REPLACE FUNCTION pg_temp.arrondissements_check_paris_pcaet(paris_id integer, city_id integer)
RETURNS boolean LANGUAGE plpgsql AS $$
DECLARE
    blocked boolean := false;
    selected_plan_id integer;
    selected_demarche_id integer;
    source_files bigint;
    expected_files bigint;
BEGIN
    SELECT count(*) INTO source_files FROM storage.objects o
    JOIN public.collectivite_bucket cb ON cb.bucket_id = o.bucket_id
    WHERE cb.collectivite_id = paris_id;

    -- Bases antérieures à l'import du PCAET et fixtures minimales : aucun
    -- changement de comportement si les tables métier ne sont pas présentes.
    IF to_regclass('public.axe') IS NULL OR to_regclass('public.demarche') IS NULL THEN
        IF source_files > 0 THEN RAISE NOTICE 'BLOCAGE : fichiers Paris 4e sans dossier PCAET identifiable'; END IF;
        RETURN source_files > 0;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.axe WHERE collectivite_id = paris_id)
       AND NOT EXISTS (SELECT 1 FROM public.demarche WHERE collectivite_id = paris_id) THEN
        IF source_files > 0 THEN RAISE NOTICE 'BLOCAGE : fichiers Paris 4e sans dossier PCAET identifiable'; END IF;
        RETURN source_files > 0;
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
    SELECT count(*) INTO expected_files FROM pg_temp.arrondissements_paris_pcaet_files(paris_id, city_id);
    IF expected_files <> source_files
       OR expected_files <> (SELECT count(*) FROM labellisation.bibliotheque_fichier WHERE collectivite_id = paris_id)
       OR EXISTS (
        SELECT 1 FROM pg_temp.arrondissements_paris_pcaet_files(paris_id, city_id) f
        WHERE f.size IS NULL OR NOT EXISTS (
            SELECT 1 FROM storage.objects copied
            WHERE copied.bucket_id = f.target_bucket AND copied.name = f.name
                AND (copied.metadata->>'size')::bigint = f.size
        )
    ) THEN
        RAISE NOTICE 'BLOCAGE : pièces PCAET non identifiées ou non copiées dans le bucket principal de Paris ; exécuter copy-paris-pcaet-files.mts';
        blocked := true;
    END IF;
    RETURN blocked;
END;
$$;
