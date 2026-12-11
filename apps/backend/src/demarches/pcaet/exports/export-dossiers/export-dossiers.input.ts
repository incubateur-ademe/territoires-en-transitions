import { listDossiersInstructionSelectionSchema } from '../../list-dossiers-instruction/list-dossiers-instruction.input';
import type { z } from 'zod';

/**
 * Les filtres et le tri de la liste des dossiers à instruire, sans la
 * pagination : l'export retient toutes les lignes filtrées, pas la page
 * affichée.
 */
export const exportDossiersInputSchema = listDossiersInstructionSelectionSchema;

export type ExportDossiersInput = z.infer<typeof exportDossiersInputSchema>;
