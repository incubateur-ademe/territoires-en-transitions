import * as z from 'zod/mini';
import { demarchePcaetVulnerabiliteNiveauSchema } from './demarche-pcaet-vulnerabilite-niveau.enum.schema';

/**
 * Les données du diagnostic d'un dépôt, figées à la soumission (transmission
 * pour avis, publication). Elles sont la seule source des classeurs
 * d'indicateurs : le fichier est rendu à la demande, jamais stocké.
 *
 * Tout ce que le rendu affiche y figure, libellés compris : un renommage
 * ultérieur dans la configuration de l'écran ne change pas un dépôt passé.
 *
 * Toute évolution de forme incrémente `version` : les données déjà figées
 * restent lisibles par leur version.
 */
export const PCAET_DIAGNOSTIC_EXPORT_VERSION = 1;

export const pcaetDiagnosticExportValeurSchema = z.object({
  annee: z.number(),
  resultat: z.nullable(z.number()),
  objectif: z.nullable(z.number()),
});

export type PcaetDiagnosticExportValeur = z.infer<
  typeof pcaetDiagnosticExportValeurSchema
>;

/**
 * Une ligne saisissable du diagnostic, telle que l'écran la présente. Les
 * agrégats (indicateur du volet, d'un polluant) ne sont pas des lignes de
 * l'écran : ils n'y figurent pas.
 */
export const pcaetDiagnosticExportIndicateurSchema = z.object({
  /** Identifiant référentiel de l'indicateur (ex. `cae_4.aa`). */
  identifiant: z.string(),
  /** Libellé de la ligne à l'écran (ex. « Résidentiel »). */
  label: z.string(),
  /** Onglet de l'écran (ex. « Polluants atmosphériques »). */
  volet: z.string(),
  /** Intertitre de la table, `null` hors section. */
  section: z.nullable(z.string()),
  /** Titre de la table (ex. « NOx »). */
  table: z.string(),
  unite: z.string(),
  /**
   * `false` : déclaré non applicable par la collectivité. Ses valeurs, saisies
   * avant la déclaration, ne sont pas reprises.
   */
  applicable: z.boolean(),
  /** Une entrée par année renseignée, dans l'ordre des années. */
  valeurs: z.array(pcaetDiagnosticExportValeurSchema),
});

export type PcaetDiagnosticExportIndicateur = z.infer<
  typeof pcaetDiagnosticExportIndicateurSchema
>;

/**
 * Une ligne du volet vulnérabilité, dans l'ordre de l'écran : chaque
 * sous-thématique derrière sa parente. Chaque thématique a sa ligne, même
 * vierge.
 */
export const pcaetDiagnosticExportVulnerabiliteSchema = z.object({
  /**
   * Code du socle de la thématique de la ligne, `null` pour une thématique
   * ajoutée par la collectivité : rapproche les lignes de plusieurs dépôts
   * sans dépendre du libellé.
   */
  code: z.nullable(z.string()),
  thematique: z.string(),
  sousThematique: z.nullable(z.string()),
  niveauActuel: z.nullable(demarchePcaetVulnerabiliteNiveauSchema),
  niveau2050: z.nullable(demarchePcaetVulnerabiliteNiveauSchema),
  niveau2100: z.nullable(demarchePcaetVulnerabiliteNiveauSchema),
  objectifs2050: z.nullable(z.string()),
  objectifs2100: z.nullable(z.string()),
});

export type PcaetDiagnosticExportVulnerabilite = z.infer<
  typeof pcaetDiagnosticExportVulnerabiliteSchema
>;

export const pcaetDiagnosticExportSchema = z.object({
  version: z.literal(PCAET_DIAGNOSTIC_EXPORT_VERSION),
  indicateurs: z.array(pcaetDiagnosticExportIndicateurSchema),
  vulnerabilite: z.array(pcaetDiagnosticExportVulnerabiliteSchema),
});

export type PcaetDiagnosticExport = z.infer<typeof pcaetDiagnosticExportSchema>;
