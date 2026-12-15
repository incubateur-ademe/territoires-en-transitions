export { viewsLabels, type DemarcheTypeLabels } from './labels/catalog';
export { toLocaleFixed } from './utils/to-locale-fixed';

export { DemarcheSection } from './demarches/section';
export { DocumentsBloc } from './demarches/documents-bloc';
export {
  DemarcheCompletionBadge,
  getDemarcheCompletionBadgeProps,
  type DemarcheCompletionStatut,
} from './demarches/completion.badge';
export {
  DemarcheDocumentsTable,
  type DemarcheDocumentsSection,
} from './demarches/documents.table';
export { MissingFileBadge } from './demarches/missing-file.badge';
export type {
  DemarcheDocumentFollowUpChoice,
  DemarcheDocumentUploadSlotProps,
  RenderDemarcheDocumentUpload,
} from './demarches/document-upload.slot';

export {
  PlansContenu,
  type PlanContenuAffiche,
} from './demarches/pcaet/plans-contenu';

export {
  default as FicheStatutBadge,
  ficheStatutToColorVariant,
} from './plans/fiches/fiche-statut.badge';
export {
  default as FichePrioriteBadge,
  prioriteToColorKey,
  type PrioriteColorKey,
} from './plans/fiches/fiche-priorite.badge';
export { FicheCarte, type FicheCarteData } from './plans/fiches/fiche.carte';
export { JaugeBar } from './plans/jauge/jauge.bar';
export { JaugeBadge } from './plans/jauge/jauge.badge';
export {
  getJaugeColors,
  type JaugeColors,
} from './plans/jauge/get-jauge-colors';

export { DiagnosticTabs } from './demarches/pcaet/diagnostic/diagnostic.tabs';
export {
  listDiagnosticTabs,
  type DiagnosticTab,
} from './demarches/pcaet/diagnostic/diagnostic.tabs.utils';
export type {
  AddThematiqueFailure,
  DiagnosticEdition,
  DiagnosticIndicateurTableEdition,
  DiagnosticVulnerabiliteEdition,
  VulnerabiliteLigneInput,
} from './demarches/pcaet/diagnostic/diagnostic.edition';
export {
  DiagnosticIndicateurValeursTable,
  type DiagnosticIndicateurValeursTableProps,
} from './demarches/pcaet/diagnostic/indicateurs-grid/diagnostic.indicateur-valeurs.table';
export { DEMARCHE_PCAET_VULNERABILITE_NIVEAU_VARIANTS } from './demarches/pcaet/diagnostic/vulnerabilite-niveau.variants';
export { VulnerabiliteTable } from './demarches/pcaet/diagnostic/vulnerabilite-table';

export * from './indicateurs/valeurs-grid';
export { buildIndicateurPeriodeColumns } from './indicateurs/valeurs-grid/indicateur-periode.columns';
export { IndicateurHeaderTitleCell } from './indicateurs/valeurs-grid/indicateur-title.header-cell';
export { IndicateurValeurPeriodeHeaderCell } from './indicateurs/valeurs-grid/indicateur-valeur-periode.header-cell';
export { IndicateurValeursCombinedCell } from './indicateurs/valeurs-grid/indicateur-valeurs-combined.cell';
export { IndicateurValeursTableLegend } from './indicateurs/valeurs-grid/indicateur-valeurs.table-legend';
export { IndicateurValeursTableFrame } from './indicateurs/valeurs-grid/indicateur-valeurs.table-frame';
export { STICKY_RIGHT_SHADOW_CLASSNAME } from './indicateurs/valeurs-grid/scroll-shadow';
export { INDICATEUR_VALEUR_COLORS } from './indicateurs/valeurs-grid/indicateur-valeur.colors';

export {
  ReactECharts,
  type EChartsOption,
  type ReactEChartsProps,
} from './charts/echarts/react-echarts';
export {
  getChartFontFamily,
  PALETTE,
  PALETTE_LIGHT,
} from './charts/echarts/constants';
export {
  getAnnee,
  getYear,
  listYearTickValues,
  makeLegendData,
  makeLegendDataInDatasetOrder,
  makeLineSeries,
  makeOption,
  makeReferenceSeries,
  makeStackedSeries,
  getToolboxBase,
  type Dataset,
  type TimeAxisOptions,
} from './charts/echarts/utils';
export { useResizeGraphOnContainerSizeUpdate } from './charts/echarts/use-resize-graph-on-container-size-update';
export { makeSegmentSeries } from './indicateurs/chart/make-segment-series';
export {
  getIndicateurChartStyle,
  IndicateurValeursChart,
  type IndicateurChartSegment,
  type IndicateurChartVariant,
} from './indicateurs/chart/indicateur-valeurs.chart';
