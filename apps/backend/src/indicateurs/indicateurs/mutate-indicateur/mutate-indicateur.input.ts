import { serviceTagSchema } from '@tet/domain/collectivites';
import {
  IndicateurPeriodiciteEnum,
  indicateurCommonSchema,
  indicateurPeriodiciteValues,
} from '@tet/domain/indicateurs';
import { thematiqueSchema } from '@tet/domain/shared';
import z from 'zod';
import * as zm from 'zod/mini';
import { upsertIndicateurPilotesInputSchema } from '../upsert-indicateur-pilotes/upsert-indicateur-pilotes.input';

const createIndicateurCommonFieldsSchema = z.object({
  titre: indicateurCommonSchema.shape.titre,
  isApplicable: z.boolean().optional().default(true),
  collectiviteId: z.number(),
  thematiques: z
    .array(z.object({ id: thematiqueSchema.shape.id }))
    .optional()
    .default([]),
  commentaire: z
    .string()
    .optional()
    .describe('Correspond au champ "description et méthodologie de calcul"'),
  estFavori: z
    .boolean()
    .optional()
    .default(false)
    .describe(
      "Si l'indicateur doit faire parti des indicateurs favoris de la collectivité"
    ),
  estConfidentiel: z
    .boolean()
    .optional()
    .default(false)
    .describe(
      "Si true, la valeur associée à l'indicateur la plus récente n'est pas consultable en mode visite."
    ),
  ficheId: z
    .number()
    .int()
    .optional()
    .describe('Action à laquelle rattacher le nouvel indicateur'),
});

const createIndicateurPersoInputSchema =
  createIndicateurCommonFieldsSchema.extend({
    unite: z.optional(indicateurCommonSchema.shape.unite),
    // Compatibilité de l'API historique : l'absence de périodicité est
    // interprétée une seule fois à la frontière d'entrée. Le service reçoit
    // toujours une périodicité explicite.
    periodicite: z
      .enum(indicateurPeriodiciteValues)
      .optional()
      .default(IndicateurPeriodiciteEnum.ANNUELLE),
    parentId: z.never().optional(),
  });

const createSousIndicateurPersoInputSchema =
  createIndicateurCommonFieldsSchema.extend({
    parentId: z
      .number()
      .int()
      .positive()
      .describe(
        "Indicateur personnalisé auquel rattacher le nouvel indicateur. L'unité et la périodicité sont reprises du parent."
      ),
    estConfidentiel: z
      .boolean()
      .optional()
      .describe(
        "Si absent, le sous-indicateur qui reprend les valeurs de son parent reprend aussi sa confidentialité ; sinon il n'est pas confidentiel."
      ),
    titreSecondSousIndicateur: z
      .optional(indicateurCommonSchema.shape.titre)
      .describe(
        'Si présent, un second sous-indicateur vide est créé dans la même transaction. Les valeurs du parent vont au premier.'
      ),
    unite: z.never().optional(),
    periodicite: z.never().optional(),
  });

export const createIndicateurInputSchema = z.union([
  createIndicateurPersoInputSchema,
  createSousIndicateurPersoInputSchema,
]);

export type CreateIndicateurInput = z.infer<typeof createIndicateurInputSchema>;

export const updateIndicateurInputSchema = z.object({
  indicateurId: z.number(),
  collectiviteId: z.number(),
  indicateurFields: z
    .object({
      ...createIndicateurCommonFieldsSchema.omit({
        collectiviteId: true,
        ficheId: true,
        thematiques: true,
        estFavori: true,
        estConfidentiel: true,
        isApplicable: true,
      }).shape,
      unite: z.optional(indicateurCommonSchema.shape.unite),
      totalEstCumulDesSousIndicateurs: z
        .boolean()
        .optional()
        .describe(
          'Si true, le total des sous-indicateurs est la somme de leurs valeurs. Indicateurs personnalisés uniquement.'
        ),

      // La périodicité appartient uniquement au contrat de création.
      // Refuser aussi sa présence dans un payload externe de mise à jour.
      periodicite: z.never().optional(),
      // Redéfinis sans valeurs par défaut pour que le service puisse distinguer
      // "absent du payload" d'une mise à jour explicite.
      isApplicable: z.boolean().optional(),
      estFavori: z.boolean().optional(),
      estConfidentiel: z.boolean().optional(),
      isSuivi: z.boolean().optional(),
      ficheIds: z.array(z.number()).optional(),
      pilotes: z.array(upsertIndicateurPilotesInputSchema).optional(),
      services: z.array(zm.pick(serviceTagSchema, { id: true })).optional(),
      thematiques: z
        .array(z.object({ id: thematiqueSchema.shape.id }))
        .optional(),
    })
    .partial(),
});

export type UpdateIndicateurInput = z.infer<typeof updateIndicateurInputSchema>;

export const listSousIndicateursBecomingAutonomousInputSchema = z.object({
  indicateurId: z.number().int().positive(),
  collectiviteId: z.number().int().positive(),
});

export type ListSousIndicateursBecomingAutonomousInput = z.infer<
  typeof listSousIndicateursBecomingAutonomousInputSchema
>;

export const deleteIndicateurInputSchema =
  listSousIndicateursBecomingAutonomousInputSchema.extend({
    sousIndicateurs: z.enum(['conserver', 'supprimer']).default('conserver'),
  });

export type DeleteIndicateurInput = z.input<typeof deleteIndicateurInputSchema>;

export const detachIndicateurInputSchema = z.object({
  indicateurId: z
    .number()
    .int()
    .positive()
    .describe('Sous-indicateur à dissocier de son parent'),
  collectiviteId: z.number().int().positive(),
});

export type DetachIndicateurInput = z.infer<typeof detachIndicateurInputSchema>;
