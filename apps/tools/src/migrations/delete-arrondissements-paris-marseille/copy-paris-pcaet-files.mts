import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import pg from 'pg';

export type PcaetFile = {
  source_bucket: string;
  target_bucket: string;
  name: string;
  filename: string;
  size: string;
  target_exists: boolean;
};

// La copie est volontairement séparée de la transaction SQL : les blobs ne
// sont pas transactionnels. Aucun fichier existant n'est écrasé ou supprimé.
export async function copyParisPcaetFiles(
  files: PcaetFile[],
  storage: SupabaseClient['storage'],
  apply: boolean
): Promise<number> {
  if (!apply) return 0;
  let copied = 0;
  for (const file of files) {
    const source = await storage.from(file.source_bucket).download(file.name);
    if (source.error)
      throw new Error(`Lecture source impossible : ${file.filename}`, {
        cause: source.error,
      });
    if (source.data.size !== Number(file.size)) {
      throw new Error(
        `La taille du fichier source a changé : ${file.filename}`
      );
    }
    const sourceHash = createHash('sha256')
      .update(Buffer.from(await source.data.arrayBuffer()))
      .digest('hex');
    if (!file.target_exists) {
      const upload = await storage
        .from(file.target_bucket)
        .upload(file.name, source.data, {
          upsert: false,
          contentType: source.data.type || 'application/octet-stream',
        });
      if (upload.error)
        throw new Error(`Copie impossible : ${file.filename}`, {
          cause: upload.error,
        });
      copied += 1;
    }
    const target = await storage.from(file.target_bucket).download(file.name);
    if (target.error)
      throw new Error(`Relecture de la copie impossible : ${file.filename}`, {
        cause: target.error,
      });
    const targetHash = createHash('sha256')
      .update(Buffer.from(await target.data.arrayBuffer()))
      .digest('hex');
    if (targetHash !== sourceHash)
      throw new Error(`Contenu différent dans Paris : ${file.filename}`);
  }
  return copied;
}

async function main() {
  if (process.argv.slice(2).some((arg) => arg !== '--apply')) {
    throw new Error('Usage : node copy-paris-pcaet-files.mts [--apply]');
  }
  const apply = process.argv.includes('--apply');
  const databaseUrl = process.env.ARRONDISSEMENTS_DATABASE_URL;
  if (!databaseUrl) throw new Error('ARRONDISSEMENTS_DATABASE_URL est requis');
  const client = new pg.Client({
    connectionString: databaseUrl,
    application_name: 'arrondissements-pcaet-files',
  });
  await client.connect();
  let files: PcaetFile[];
  try {
    await client.query(
      await readFile(
        new URL(
          './delete-arrondissements-paris-marseille.pcaet.sql',
          import.meta.url
        ),
        'utf8'
      )
    );
    await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    const { rows: cities } = await client.query<{
      id: number;
      commune_code: string;
    }>(
      "SELECT id, commune_code::text FROM public.collectivite WHERE type = 'commune' AND commune_code::text IN ('75104', '75056')"
    );
    const source = cities.filter((row) => row.commune_code === '75104');
    const target = cities.filter((row) => row.commune_code === '75056');
    if (source.length === 0) {
      console.log('Paris 4e absent : aucune copie nécessaire.');
      return;
    }
    if (source.length !== 1 || target.length !== 1)
      throw new Error('Un unique espace Paris 4e et Ville de Paris est requis');
    const result = await client.query<PcaetFile>(
      `SELECT f.*, EXISTS (SELECT 1 FROM storage.objects o
         WHERE o.bucket_id = f.target_bucket AND o.name = f.name) AS target_exists
       FROM pg_temp.arrondissements_paris_pcaet_files($1, $2) f`,
      [source[0].id, target[0].id]
    );
    files = result.rows;
    const count = await client.query<{ count: string }>(
      `SELECT count(*) FROM storage.objects o JOIN public.collectivite_bucket cb ON cb.bucket_id = o.bucket_id
       WHERE cb.collectivite_id = $1`,
      [source[0].id]
    );
    if (
      Number(count.rows[0].count) !== files.length ||
      files.some((file) => !file.size)
    ) {
      throw new Error(
        'Fichiers hors du dossier PCAET, taille absente ou bucket destination introuvable'
      );
    }
    await client.query('COMMIT');
  } finally {
    await client.end();
  }
  console.table(
    files.map(({ filename, size, target_exists }) => ({
      filename,
      size,
      copie_existante: target_exists,
    }))
  );
  if (!apply) {
    console.log(
      'Inventaire uniquement. --apply copie les fichiers et vérifie leur contenu.'
    );
    return;
  }
  const url = process.env.ARRONDISSEMENTS_SUPABASE_URL;
  const key = process.env.ARRONDISSEMENTS_SERVICE_ROLE_KEY;
  if (!url || !key)
    throw new Error(
      'ARRONDISSEMENTS_SUPABASE_URL et ARRONDISSEMENTS_SERVICE_ROLE_KEY sont requis pour copier'
    );
  const supabase = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const copied = await copyParisPcaetFiles(files, supabase.storage, true);
  console.log(
    `${copied} fichier(s) copié(s), ${files.length} contenu(s) vérifié(s). Sources conservées.`
  );
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : 'Échec de la copie');
    process.exitCode = 1;
  });
}
