import { appLabels } from '@/app/labels/catalog';
import { renderToString } from '@/app/ui/charts/echarts/renderToString';
import SpinnerLoader from '@/app/ui/shared/SpinnerLoader';
import {
  getIndicateurPeriodPresentation,
  makeIndicateurPeriodTimeAxis,
} from '@/app/indicateurs/valeurs/indicateur-period-presentation';
import { IndicateurPeriodes } from '@tet/domain/indicateurs';
import {
  type Dataset,
  getAnnee,
  getIndicateurChartStyle,
  type IndicateurChartVariant,
  IndicateurValeursChart,
  useResizeGraphOnContainerSizeUpdate,
} from '@tet/views';
import { useMemo, useRef } from 'react';
import type { GetSourceLabel } from '../data/get-source-label';
import { PreparedData } from '../data/prepare-data';
import { IndicateurChartInfo } from '../data/use-indicateur-chart';
import { GetColorBySourceId } from '../data/use-indicateur-sources';
import { DataSourceTooltipContent } from '../Indicateur/detail/DataSourceTooltip';
import { SourceType } from '../types';
import { LAYERS } from './layer-parameters';
import { prepareReferenceObjectifsDataset } from './prepare-reference-objectifs-dataset';

const TooltipContainerClassname =
  'max-w-80 break-words whitespace-normal text-xs [&_*]:text-xs [&_*]:mb-0';

type IndicateurDataset = Dataset & {
  calculAuto: boolean;
  stackKey?: string;
  metadonnee?: PreparedData['sources'][number]['metadonnees'][number] | null;
  nomSource?: string | null;
};

// prépare les données pour l'affichage des lignes objectifs/résultats pour
// chaque source disponible
const prepareDataset = (
  data: IndicateurChartInfo['data'],
  type: SourceType,
  getColorBySourceId: GetColorBySourceId,
  getSourceLabel: GetSourceLabel
): IndicateurDataset[] =>
  data.valeurs[`${type}s`].sources
    // Une période incomplète reste un trou dans la courbe.
    ?.filter(({ valeurs }) => valeurs.some(({ valeur }) => valeur != null))
    .map(
      ({
        source,
        libelle,
        valeurs,
        metadonnees,
        seriesKey,
        periodiciteSource,
      }) => {
        const metadonnee = metadonnees?.[0];
        const label = getSourceLabel(
          source,
          metadonnee?.producteur || libelle,
          type
        );
        return {
          color: getColorBySourceId(source, type),
          id: `${type}-${seriesKey ?? source}`,
          calculAuto: Boolean(valeurs.some((v) => v.calculAuto)),
          name: periodiciteSource
            ? appLabels.indicateurSourcePeriodicite(
                label,
                [
                  getIndicateurPeriodPresentation(periodiciteSource).label,
                  metadonnee?.nomDonnees,
                  metadonnee?.dateVersion,
                  metadonnee
                    ? appLabels.indicateurSourceVersion(metadonnee.id)
                    : undefined,
                ]
                  .filter(Boolean)
                  .join(' · ')
              )
            : label,
          source: valeurs.map(({ dateValeurISO, valeur }) => ({
            dateValeurISO,
            valeur: valeur ?? null,
          })) as Dataset['source'],
          dimensions: ['dateValeurISO', 'valeur'],
          metadonnee,
          nomSource: libelle,
        };
      }
    ) ?? [];

// prépare les données pour l'affichage des surfaces superposées pour
// les segments (sous-indicateurs d'un indicateur composé avec agrégation)
const prepareSegmentsDataset = (chartInfo: IndicateurChartInfo) => {
  const { data, segmentItemParId } = chartInfo;
  const { segments } = data.valeurs;

  if (!segments?.length) return [];

  const periodes = IndicateurPeriodes.merge(
    ...segments.map(({ source }) =>
      source.valeurs.map(({ periode }) => periode)
    )
  );

  return segments.map(({ definition, source }) => {
    const metadonnee = source.metadonnees?.[0];
    const { id, name, color } = segmentItemParId.get(definition.id) || {};

    return {
      id: `${id}:${source.seriesKey ?? source.source}`,
      // Même clé que `seriesKey` : la version n'y figure que si les versions
      // se chevauchent, pour que les segments fusionnés s'empilent ensemble.
      stackKey: `total:${
        source.seriesKey ??
        `${source.source}:${source.valeurs[0]?.periode.periodicite}`
      }`,
      name: `${name}${
        source.type === 'objectif'
          ? ` (${appLabels.indicateurObjectif({ plural: true })})`
          : ''
      }${
        source.periodiciteSource
          ? ` · ${
              getIndicateurPeriodPresentation(source.periodiciteSource).label
            }${
              metadonnee
                ? ` · ${
                    metadonnee.dateVersion
                  } · ${appLabels.indicateurSourceVersion(metadonnee.id)}`
                : ''
            }`
          : ''
      }`,
      color,
      calculAuto: Boolean(source.valeurs.some((v) => v.calculAuto)),
      source: periodes.map((periode) => {
        const periodKey = IndicateurPeriodes.key(periode);
        const valeur = source.valeurs.find(
          (v) => IndicateurPeriodes.key(v.periode) === periodKey
        );
        // Une période absente reste un trou : 0 est une donnée métier valide.
        return {
          dateValeurISO: `${IndicateurPeriodes.toDateValeur(
            periode
          )}T00:00:00.000Z`,
          valeur: valeur?.valeur ?? null,
        };
      }),
      dimensions: ['dateValeurISO', 'valeur'],
      metadonnee,
      nomSource: source.libelle,
      typeSource: source.type,
    };
  });
};

// id des dataser pour les valeurs de référence
const DATASET_REFERENCE = ['cible', 'seuil', 'cible-objectifs'];

const makeReferenceDataset = (
  id: 'cible' | 'seuil',
  valeur: number,
  unite: string,
  dateValeurISO: string,
  libelle: string | null
) => ({
  color: LAYERS[id].color,
  id,
  calculAuto: false,
  name: `Valeur ${id === 'seuil' ? 'limite' : id} : ${valeur} ${unite}`,
  source: [{ dateValeurISO, valeur }],
  dimensions: ['dateValeurISO', 'valeur'],
  metadonnee: null,
  nomSource: libelle,
});

// prépare les données pour l'affichage des valeurs références (cible/seuil)
const prepareReferenceDataset = (chartInfo: IndicateurChartInfo) => {
  const {
    data,
    sourceFilter: { valeursReference },
  } = chartInfo;
  if (!valeursReference) return [];

  const { cible, seuil, objectifs, libelle } = valeursReference;
  const { anneeISO: dateValeurISO } = getAnnee();
  const dataset = [];

  // les valeurs cible/seuil n'ont pas d'année
  // alors on ajoute un point uniquement pour l'année courante
  if (cible !== null) {
    dataset.push(
      makeReferenceDataset(
        'cible',
        cible,
        data.unite ?? '',
        dateValeurISO,
        libelle
      )
    );
  }
  if (seuil !== null) {
    dataset.push(
      makeReferenceDataset(
        'seuil',
        seuil,
        data.unite ?? '',
        dateValeurISO,
        libelle
      )
    );
  }
  if (objectifs?.length) {
    dataset.push(
      prepareReferenceObjectifsDataset({
        valeurs: objectifs,
        unite: data.unite ?? '',
        libelle,
      })
    );
  }
  return dataset;
};

/** Props du graphique générique Indicateur */
type IndicateurChartProps = {
  /** Données pour le graphe */
  chartInfo: IndicateurChartInfo;
  /** Titre du graphe */
  title?: string;
  /** Booléen de chargement des données et infos du graphique */
  isLoading: boolean;
  /** Variant du graphe, en fonction du cas d'utilisation */
  variant?: IndicateurChartVariant;
  /** ClassName du container */
  className?: string;
  /** Appelé quand le graphe a fini de se dessiner */
  onFinished?: () => void;
};

const IndicateurChart = ({
  chartInfo,
  title,
  isLoading,
  variant = 'detail',
  className,
  onFinished,
}: IndicateurChartProps) => {
  const { data } = chartInfo;
  const chartContainerRef = useRef<HTMLDivElement>(null);

  const { getColorBySourceId, getSourceLabel } = chartInfo;
  const preparedDatasets = useMemo(() => {
    const donneesResultatObjectif = [
      ...prepareDataset(data, 'resultat', getColorBySourceId, getSourceLabel),
      ...prepareDataset(data, 'objectif', getColorBySourceId, getSourceLabel),
    ];
    const donneesSegments = prepareSegmentsDataset(chartInfo);
    const references = prepareReferenceDataset(chartInfo);
    return {
      donneesResultatObjectif,
      donneesSegments,
      references,
      count:
        donneesResultatObjectif.length +
        donneesSegments.length +
        references.length,
    };
  }, [chartInfo, data, getColorBySourceId, getSourceLabel]);

  const timeAxis = useMemo(
    () =>
      data.periodicite === undefined
        ? undefined
        : makeIndicateurPeriodTimeAxis(data.periodicite),
    [data.periodicite]
  );

  const getLegendTooltip = useMemo(() => {
    const datasetByName = new Map<
      IndicateurDataset['name'],
      IndicateurDataset
    >();
    for (const item of [
      ...preparedDatasets.donneesResultatObjectif,
      ...preparedDatasets.donneesSegments,
      ...preparedDatasets.references,
    ]) {
      // Conserve le premier élément, comme le `find` historique, si deux
      // sources partagent exceptionnellement le même libellé de légende.
      if (!datasetByName.has(item.name)) datasetByName.set(item.name, item);
    }
    return (name: string) => {
      const item = datasetByName.get(name);
      if (item?.nomSource && DATASET_REFERENCE.includes(item.id as string)) {
        return `<div class="${TooltipContainerClassname}">${item.nomSource}</div>`;
      }

      return item?.metadonnee
        ? renderToString(
            <DataSourceTooltipContent
              calculAuto={item.calculAuto}
              metadonnee={item.metadonnee}
              nomSource={item.nomSource ?? ''}
              className={TooltipContainerClassname}
            />
          )
        : '';
    };
  }, [preparedDatasets]);

  useResizeGraphOnContainerSizeUpdate({
    containerRef: chartContainerRef,
    disabled: isLoading || preparedDatasets.count === 0,
  });

  if (preparedDatasets.count === 0 || data.periodicite === undefined)
    return null;

  return (
    <div
      ref={chartContainerRef}
      className={className}
      style={getIndicateurChartStyle(variant)}
    >
      {isLoading ? (
        <div className="h-full w-full rounded-lg flex justify-center items-center bg-primary-0">
          <SpinnerLoader className="w-8 h-8 fill-primary-5" />
        </div>
      ) : (
        <IndicateurValeursChart
          lignes={preparedDatasets.donneesResultatObjectif}
          segments={preparedDatasets.donneesSegments}
          references={preparedDatasets.references}
          unite={data.unite}
          titre={title}
          timeAxis={timeAxis}
          variant={variant}
          getLegendTooltip={getLegendTooltip}
          onFinished={onFinished}
        />
      )}
    </div>
  );
};

export default IndicateurChart;
