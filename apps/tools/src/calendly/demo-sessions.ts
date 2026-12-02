// Correspondances entre les id Calendly et les données à insérer dans Airtable

import { keyBy } from 'es-toolkit';
import { z } from 'zod';

export const demoSessionSchema = z.object({
  slug: z.string().min(1).describe("Slug de l'événement Calendly"),
  source: z
    .string()
    .min(1)
    .describe('Valeur à insérer dans la colonne Source dans Airtable'),
  origin: z
    .string()
    .min(1)
    .describe(
      `Valeur à insérer dans la colonne "Origine de l'échange" dans Airtable`
    ),
});

type DemoSession = z.infer<typeof demoSessionSchema>;

// Feedback dans Airtable
export const DemoSessions: DemoSession[] = [
  {
    slug: 'session-accueil',
    source: 'Démo Accueil',
    origin: 'Activation',
  },
  {
    slug: 'demo-fonctionnalite-plans-d-action',
    source: 'Démo Pilotage (1/2)',
    origin: 'Activation',
  },
  {
    slug: 'demo-optimisation-pilotage-actions',
    source: 'Démo pilotage (2/2)',
    origin: 'Activation',
  },
  {
    slug: 'entretien-support-plan-d-action',
    source: 'Entretien support',
    origin: 'Support',
  },
  {
    slug: 'suivi-super-utilisateurs-3-mois-de-pilotage',
    source: 'Visio ou échange suivi',
    origin: 'Rétention',
  },
  {
    slug: 'les-rdv-territoires-en-transitions',
    source: 'RDV Territoires en Transitions',
    origin: 'Rétention',
  },
];

export const DemoSessionSlugs = DemoSessions.map((s) => s.slug);
export const DemoSessionBySlug = keyBy(DemoSessions, (ds) => ds.slug);
