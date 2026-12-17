import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import ConfigurationService from '@tet/backend/utils/config/configuration.service';
import { parseArgs } from 'node:util';
import { z } from 'zod';
import { electrificationDataKindSchema } from '../publish-electrification-data/publish-electrification-data.input';
import { SyncElectrificationDataModule } from './sync-electrification-data.module';
import { SyncElectrificationDataService } from './sync-electrification-data.service';

const logger = new Logger('sync-electrification-data.script');
const usage = `node dist/plans/plans/electrification/sync-electrification-data/sync-electrification-data.script.js
  --kind <catalogue|laureats> --actor <prenom.nom> [--mode verify|publish]

Lit Grist et vérifie les références dans la base du backend courant.
Par défaut, verify ne publie rien. Seul --mode publish active une version.
Aucun import de plan, appel IA ou modification de Grist.`;

async function main() {
  const { values } = parseArgs({
    options: {
      kind: { type: 'string' },
      mode: { type: 'string', default: 'verify' },
      actor: { type: 'string' },
      help: { type: 'boolean', default: false },
    },
  });
  if (values.help) {
    process.stdout.write(`${usage}\n`);
    return;
  }
  const mode = z.enum(['verify', 'publish']).parse(values.mode);
  const actor = z
    .string()
    .regex(/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/)
    .parse(values.actor);
  const kind = electrificationDataKindSchema.parse(values.kind);
  const app = await NestFactory.createApplicationContext(
    SyncElectrificationDataModule
  );
  try {
    const config = app.get(ConfigurationService);
    for (const key of ['SUPABASE_DATABASE_URL', 'GRIST_API_KEY'] as const) {
      if (!config.get(key)?.trim()) {
        logger.error(`Variable manquante dans le backend : ${key}`);
        process.exitCode = 1;
        return;
      }
    }
    const result = await app
      .get(SyncElectrificationDataService)
      .sync(kind, mode === 'publish', {
        publishedBy: `coolify:${actor}`,
      });
    if (!result.success) {
      // Ne pas journaliser le contenu de l'annuaire.
      logger.error(
        `Synchronisation refusée : ${result.error}. Consulter le guide de publication.`
      );
      process.exitCode = 1;
      return;
    }
    logger.log(
      JSON.stringify({ environment: config.get('ENV_NAME'), ...result.data })
    );
  } finally {
    await app.close();
  }
}

main().catch(() => {
  logger.error(
    'Commande impossible : vérifier les arguments (--help), les accès Grist et les secrets de l’environnement cible.'
  );
  process.exitCode = 1;
});
