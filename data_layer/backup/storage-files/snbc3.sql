-- Chaque import complet remplace la release précédente aux mêmes chemins.
INSERT INTO restored_buckets(bucket_id) VALUES ('trajectoires-snbc3');
\copy verified_storage(bucket_id, name, storage_version, etag) FROM 'snbc3/verified.tsv'
