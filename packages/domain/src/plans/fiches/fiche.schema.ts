import { z } from 'zod';
import {
  collectiviteSchema,
  financeurTagSchema,
  personneTagOrUserSchemaWithContacts,
  tagSchema,
  tagWithCollectiviteIdSchema,
} from '../../collectivites';
import {
  effetAttenduSchema,
  idNameSchema,
  sousThematiqueSchema,
  tempsDeMiseEnOeuvreSchema,
  thematiqueSchema,
} from '../../shared';
import { cibleEnumValues } from './cible.enum.schema';
import { budgetTypes, budgetUnites } from './fiche-budget.schema';
import { ficheNoteSchema } from './fiche-note.schema';
import { participationCitoyenneEnumValues } from './participation-citoyenne.enum.schema';
import { piliersEciEnumSchema } from './pilier-eci.enum.schema';
import { prioriteEnumValues } from './priorite.enum.schema';
import { secteurReglementaireEnumValues } from './secteur-reglementaire.enum.schema';
import { statutEnumValues } from './statut.enum.schema';

export const fichePlanSchema = z.object({
  id: z.number(),
  nom: z.string(),
  collectiviteId: z.number(),
  type: z.string().nullable(),
});

export type FichePlan = z.infer<typeof fichePlanSchema>;

export const FICHE_TITRE_MAX_LENGTH = 300;

export const ficheSchema = z.object({
  id: z.number(),
  collectiviteId: z.number(),
  parentId: z.number().nullable(),
  titre: z
    .string()
    .max(
      FICHE_TITRE_MAX_LENGTH,
      `Le titre ne doit pas dépasser ${FICHE_TITRE_MAX_LENGTH} caractères`
    )
    .nullable()
    .describe('Titre'),
  description: z
    .string()
    .max(20000, 'La description ne doit pas dépasser 20 000 caractères')
    .nullable()
    .describe('Description'),
  piliersEci: z.array(piliersEciEnumSchema).nullable().describe('Piliers ECI'),
  objectifs: z
    .string()
    .max(10000, 'Les objectifs ne doivent pas dépasser 10 000 caractères')
    .nullable()
    .describe('Objectifs'),
  cibles: z.array(z.enum(cibleEnumValues)).nullable().describe('Cibles'),
  ressources: z
    .string()
    .max(10000, 'Les ressources ne doivent pas dépasser 10 000 caractères')
    .nullable()
    .describe('Ressources'),
  financements: z.string().nullable().describe('Financements'),
  // numeric(12, 0) mapped as string by Drizzle
  budgetPrevisionnel: z
    .string()
    .refine(
      (val) => {
        const num = Number(val);
        return !isNaN(num) && num >= 0 && num < 1e12;
      },
      {
        message:
          'Le budget prévisionnel doit être un nombre positif inférieur à 999 999 999 999',
      }
    )
    .nullable()
    .describe('Budget prévisionnel total'),
  statut: z.enum(statutEnumValues).nullable().describe('Statut'),
  jauge: z.number().int().describe('Progression'),
  priorite: z.enum(prioriteEnumValues).nullable().describe('Priorité'),
  dateDebut: z.string().nullable().describe('Date de début'),
  dateFin: z.string().nullable().describe('Date de fin prévisionnelle'),
  ameliorationContinue: z
    .boolean()
    .nullable()
    .describe('Action se répète tous les ans'),
  participationCitoyenne: z
    .string()
    .nullable()
    .describe('Participation citoyenne'),
  participationCitoyenneType: z
    .enum(participationCitoyenneEnumValues)
    .nullable()
    .describe('Participation citoyenne'),
  tempsDeMiseEnOeuvre: z.number().nullable(),
  majTermine: z.boolean().nullable(),
  createdAt: z.iso.datetime().describe('Date de création'),
  createdBy: z.nullable(z.uuid()),
  modifiedAt: z.string().describe('Date de modification'),
  modifiedBy: z.nullable(z.uuid()),
  restreint: z.boolean().nullable().describe('Confidentialité'),
});

export type Fiche = z.infer<typeof ficheSchema>;

export const ficheSchemaCreate = ficheSchema
  .omit({
    id: true,
    createdAt: true,
    createdBy: true,
    modifiedAt: true,
    modifiedBy: true,
  })
  .partial()
  .extend({
    collectiviteId: z.number(),
  });

export type FicheCreate = z.infer<typeof ficheSchemaCreate>;

export const ficheSchemaUpdate = ficheSchemaCreate
  .omit({
    collectiviteId: true,
    tempsDeMiseEnOeuvre: true,
  })
  .partial();

const financeurSchema = z.object({
  ficheId: z.number(),
  montantTtc: z.nullable(z.number()),
  financeurTagId: z.number(),
  financeurTag: financeurTagSchema,
});

export type Financeur = z.infer<typeof financeurSchema>;

export const userSchema = z.object({
  id: z.uuid(),
  prenom: z.string(),
  nom: z.string(),
});

const completionFields = ['titre', 'description', 'statut', 'pilotes'] as const;
export const completionSchema = z.object({
  ficheId: z.number(),
  fields: z.array(
    z.object({
      field: z.enum(completionFields),
      isCompleted: z.boolean(),
    })
  ),
  isCompleted: z.boolean(),
});

export const ficheWithRelationsSchema = ficheSchema.extend({
  collectiviteNom: z.string().nullable(),
  createdBy: userSchema.nullish(),
  modifiedBy: userSchema.nullish(),
  tempsDeMiseEnOeuvre: tempsDeMiseEnOeuvreSchema.nullish(),
  partenaires: idNameSchema.array().nullable().describe('Partenaires'),
  pilotes: z
    .array(personneTagOrUserSchemaWithContacts)
    .nullable()
    .describe('Personnes pilote'),
  referents: z
    .array(personneTagOrUserSchemaWithContacts)
    .nullable()
    .describe('Élu·e référent·e'),
  libreTags: z.array(tagSchema).nullable().describe('Tags personnalisés'),
  instanceGouvernance: z
    .array(tagSchema)
    .nullable()
    .describe('Instance de gouvernance'),
  financeurs: financeurSchema.array().nullable().describe('Financeurs'),
  sousThematiques: sousThematiqueSchema
    .array()
    .nullable()
    .describe('Sous-thématiques'),
  thematiques: z.array(thematiqueSchema).nullable().describe('Thématiques'),
  secteurs: z
    .array(z.enum(secteurReglementaireEnumValues))
    .nullish()
    .describe('Secteurs réglementaires'),
  structures: z.array(tagSchema).nullable().describe('Structure pilote'),
  sharedWithCollectivites: idNameSchema
    .array()
    .nullable()
    .describe("Collectivités avec lesquelles l'action est partagée"),
  indicateurs: z
    .object({
      id: z.number(),
      nom: z.string(),
      unite: z.string(),
    })
    .array()
    .nullable()
    .describe('Indicateurs associés'),
  services: z
    .array(tagWithCollectiviteIdSchema)
    .nullable()
    .describe('Directions ou services pilote'),
  effetsAttendus: z
    .array(effetAttenduSchema)
    .nullable()
    .describe('Effets attendus'),
  axes: z
    .object({
      id: z.number(),
      nom: z.string(),
      collectiviteId: z.number(),
      parentId: z.number().nullable(),
      planId: z.number().nullable(),
    })
    .array()
    .nullable()
    .describe('Axes'),
  plans: z.array(fichePlanSchema).nullable().describe('Plans'),
  etapes: z
    .object({
      nom: z.string(),
      realise: z.boolean(),
      ordre: z.number(),
    })
    .array()
    .nullable()
    .describe('Etapes'),
  notes: z.array(ficheNoteSchema).nullable().describe('Notes'),
  mesures: z
    .object({
      id: z.string(),
      identifiant: z.string(),
      nom: z.string(),
      referentiel: z.string(),
    })
    .array()
    .nullable()
    .describe('Mesures des référentiels'),
  fichesLiees: z.array(tagSchema).nullable().describe('Actions'),
  docs: z
    .object({
      id: z.number(),
      filename: z.string().optional(),
      url: z.string().optional(),
    })
    .array()
    .nullable()
    .describe('Documents liés'),
  budgets: z
    .object({
      id: z.number(),
      ficheId: z.number(),
      type: z.enum(budgetTypes),
      unite: z.enum(budgetUnites),
      annee: z.number().nullable().optional(),
      budgetPrevisionnel: z.number().nullable().optional(),
      budgetReel: z.number().nullable().optional(),
      estEtale: z.boolean().optional(),
    })
    .array()
    .nullable()
    .describe(`Budgets de l'action`),
  actionImpactId: z.number().nullish(),
  jaugeModifiedAt: z.string().nullish(),
  sousActionsCount: z
    .number()
    .optional()
    .describe(
      "Nombre de sous-actions de l'action ; avec `withSousActionsMatches`, seulement celles qui satisfont les filtres appliqués aux sous-actions"
    ),
  completion: completionSchema.describe('Données de completion de la fiche'),
});

export type FicheWithRelations = z.infer<typeof ficheWithRelationsSchema>;
export type Completion = z.infer<typeof completionSchema>;
export type CompletionField = (typeof completionFields)[number];

export const ficheWithRelationsAndCollectiviteSchema =
  ficheWithRelationsSchema.extend({
    collectivite: collectiviteSchema
      .optional()
      .describe("Collectivité à laquelle l'action est rattachée"),
  });
export type FicheWithRelationsAndCollectivite = z.infer<
  typeof ficheWithRelationsAndCollectiviteSchema
>;
