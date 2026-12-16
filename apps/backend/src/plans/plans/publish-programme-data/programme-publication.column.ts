import { PlanReferenceProgramme } from '@tet/domain/plans';
import { boolean, text, timestamp, uuid } from 'drizzle-orm/pg-core';

/** Audit de la première publication et de la dernière activation de chaque version. */
export const programmePublicationColumns = {
  referenceProgramme: text('reference_programme')
    .$type<PlanReferenceProgramme>()
    .notNull(),
  version: text('version').notNull(),
  active: boolean('active').notNull().default(true),
  revision: uuid('revision').notNull().defaultRandom(),
  publishedAt: timestamp('published_at', { withTimezone: true }).notNull(),
  publishedBy: text('published_by'),
  sourceRevision: text('source_revision'),
  workflowRun: text('workflow_run'),
  activatedAt: timestamp('activated_at', { withTimezone: true }).notNull(),
  activatedBy: text('activated_by'),
  activationSourceRevision: text('activation_source_revision'),
  activationWorkflowRun: text('activation_workflow_run'),
};
