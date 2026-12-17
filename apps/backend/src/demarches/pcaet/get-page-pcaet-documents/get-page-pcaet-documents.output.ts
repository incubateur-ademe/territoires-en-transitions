import {
  demarcheDocumentEtapeValues,
  demarcheDocumentPorteeValues,
  pcaetAvisAuTitreDeValues,
  type PagePcaetDocuments,
} from '@tet/domain/demarches';
import { z } from 'zod';

const fichierSchema = z.object({
  id: z.number(),
  filename: z.string(),
  filesize: z.number().nullable(),
});

const etapeSchema = z.enum(demarcheDocumentEtapeValues);

export const pagePcaetDocumentsSchema = z.object({
  horsPlateforme: z.boolean(),
  definitions: z.array(
    z.object({
      id: z.string(),
      nom: z.string(),
      description: z.string(),
      requis: z.boolean(),
      ordre: z.number(),
      etape: z.enum(demarcheDocumentPorteeValues),
      substituts: z.array(z.string()),
      substitutsDeclarables: z.array(z.string()),
    })
  ),
  pieces: z.array(
    z.object({
      id: z.number(),
      documentId: z.string(),
      etape: etapeSchema,
      ajouteLe: z.string(),
      fichier: fichierSchema.nullable(),
    })
  ),
  piecesAdditionnelles: z.array(
    z.object({
      id: z.number(),
      etape: etapeSchema,
      titre: z.string(),
      ajouteLe: z.string(),
      fichier: fichierSchema.nullable(),
    })
  ),
  avis: z.array(
    z.object({
      id: z.string(),
      auTitreDe: z.enum(pcaetAvisAuTitreDeValues),
      emetteur: z.string(),
      renduLe: z.string(),
      pieces: z.array(fichierSchema),
    })
  ),
}) satisfies z.ZodType<PagePcaetDocuments>;

export const pagePcaetDocumentUrlSchema = z.object({
  url: z.string(),
  filename: z.string(),
});

export type PagePcaetDocumentUrl = z.infer<typeof pagePcaetDocumentUrlSchema>;
