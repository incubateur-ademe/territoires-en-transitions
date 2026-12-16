LOCK TABLE storage.buckets, storage.objects IN ACCESS EXCLUSIVE MODE;

TRUNCATE storage.buckets, storage.objects CASCADE;
ALTER TABLE storage.buckets DISABLE TRIGGER USER;
ALTER TABLE storage.objects DISABLE TRIGGER USER;
\i storage.sql

-- Chaque fichier doit correspondre à un unique objet privé et réciproquement.
DO $$
BEGIN
    IF EXISTS (
        SELECT FROM verified_storage v
        FULL JOIN (
            SELECT o.bucket_id, o.name, o.version, o.metadata, b.public
            FROM storage.objects o JOIN storage.buckets b ON b.id = o.bucket_id
            WHERE b.id IN (SELECT bucket_id FROM restored_buckets)
        ) o USING (bucket_id, name)
        WHERE v.name IS NULL OR o.public IS NOT FALSE
           OR o.version IS DISTINCT FROM v.storage_version
           OR trim(both '"' from o.metadata->>'eTag') IS DISTINCT FROM v.etag
    ) THEN
        RAISE EXCEPTION 'Métadonnées incompatibles avec les fichiers Storage vérifiés';
    END IF;
END $$;

ALTER TABLE storage.objects ENABLE TRIGGER USER;
ALTER TABLE storage.buckets ENABLE TRIGGER USER;
