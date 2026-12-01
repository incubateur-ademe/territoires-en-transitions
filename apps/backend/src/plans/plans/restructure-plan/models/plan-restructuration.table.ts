import { collectiviteTable } from '@tet/backend/collectivites/shared/models/collectivite.table';
import { demarcheTable } from '@tet/backend/demarches/shared/models/demarche.table';
import { axeTable } from '@tet/backend/plans/fiches/shared/models/axe.table';
import { createdAt, TIMESTAMP_OPTIONS } from '@tet/backend/utils/column.utils';
import { integer, jsonb, pgTable, text, timestamp } from 'drizzle-orm/pg-core';
import {
  AvantFiche,
  PlanRestructurationMotif,
  PlanRestructurationProposition,
  PlanRestructurationStatus,
  StructureAppliquee,
} from './plan-restructuration';

export const planRestructurationTable = pgTable('plan_restructuration', {
  planId: integer('plan_id')
    .primaryKey()
    .references(() => axeTable.id, { onDelete: 'cascade' }),
  demarcheId: integer('demarche_id').references(() => demarcheTable.id, {
    onDelete: 'set null',
  }),
  collectiviteId: integer('collectivite_id')
    .notNull()
    .references(() => collectiviteTable.id, { onDelete: 'cascade' }),
  status: text('status').notNull().$type<PlanRestructurationStatus>(),
  motif: text('motif').$type<PlanRestructurationMotif>(),
  fichierId: integer('fichier_id'),
  proposition: jsonb('proposition').$type<PlanRestructurationProposition>(),
  structureAppliquee: jsonb('structure_appliquee').$type<StructureAppliquee>(),
  avant: jsonb('avant').$type<AvantFiche[]>(),
  fichesRangees: integer('fiches_rangees'),
  fichesEnrichies: integer('fiches_enrichies'),
  secteursPoses: integer('secteurs_poses'),
  titresNumerotes: integer('titres_numerotes'),
  erreur: text('erreur'),
  createdAt,
  proposedAt: timestamp('proposed_at', TIMESTAMP_OPTIONS),
  appliedAt: timestamp('applied_at', TIMESTAMP_OPTIONS),
  revertedAt: timestamp('reverted_at', TIMESTAMP_OPTIONS),
});

export type PlanRestructuration = typeof planRestructurationTable.$inferSelect;
