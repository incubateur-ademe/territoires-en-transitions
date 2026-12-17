import { appLabels } from '@/app/labels/catalog';
import {
  INDICATEURS_OBJECTIFS_HORIZONS,
  IndicateurObjectifHorizon,
  IndicateurResultat,
  IndicateurResultatsSource,
  IndicateurValeurAnnee,
} from '@tet/domain/plans';
import { cn } from '@tet/ui/utils/cn';
import { PointerEvent, useRef, useState } from 'react';

const WIDTH = 320;
const HEIGHT = 120;
// la marge gauche loge la pastille de la valeur survolée
const PADDING = { left: 30, right: 28, top: 16, bottom: 22 };
const MIN_TICK_GAP = 32;

type Point = {
  x: number;
  valeur: number;
  /** La source d'un résultat ; absente pour un objectif ou un départ de dépôt */
  source?: IndicateurResultatsSource;
};

/** Le nom d'un résultat dans l'infobulle, selon sa source */
export const getLibelleSourceResultat = (
  source: IndicateurResultatsSource
): string =>
  source.type === 'open-data'
    ? source.libelle
    : source.type === 'depot-pcaet'
    ? appLabels.indicateursObjectifsResultatsDepot
    : appLabels.indicateursObjectifsResultatsCollectivite;

const isOpenData = (point: Point) => point.source?.type === 'open-data';

/** La valeur projetée à l'échéance si le rythme récent se poursuit */
export type TendanceProjetee = IndicateurObjectifHorizon & {
  rythmeAnnuel: number;
};

// détache une valeur des pointillés qui passent dessous
const CONTOUR_VALEUR = {
  stroke: 'white',
  strokeWidth: 3,
  paintOrder: 'stroke',
} as const;

// plus l'horizon est lointain, plus la projection est théorique : les
// pointillés s'espacent et s'estompent à chaque horizon franchi
const TENDANCE_TIRET = 4;
const TENDANCE_STYLES = [
  { espace: 4, opacite: 1 },
  { espace: 5.5, opacite: 0.7 },
  { espace: 7, opacite: 0.45 },
];

const getTendanceStyle = (debut: number) => {
  const nbHorizonsFranchis = INDICATEURS_OBJECTIFS_HORIZONS.filter(
    (horizon) => horizon <= debut
  ).length;
  return TENDANCE_STYLES[
    Math.min(nbHorizonsFranchis, TENDANCE_STYLES.length - 1)
  ];
};

const getLongueur = (points: { x: number; y: number }[]): number =>
  points
    .slice(1)
    .reduce(
      (total, { x, y }, index) =>
        total + Math.hypot(x - points[index].x, y - points[index].y),
      0
    );

/**
 * Les pointillés de chaque segment. Le décalage reprend le motif là où le
 * segment précédent l'a laissé : pas de raccord visible à l'horizon.
 */
const getTendanceTraits = (
  segments: { debut: number; points: { x: number; y: number }[] }[]
) => {
  let decalage = 0;
  return segments.map(({ debut, points }) => {
    const { espace, opacite } = getTendanceStyle(debut);
    const trait = { debut, points, espace, opacite, decalage };
    decalage = (decalage + getLongueur(points)) % (TENDANCE_TIRET + espace);
    return trait;
  });
};

/**
 * La projection découpée aux horizons. Elle suit le rythme récent et non la
 * droite vers la valeur finale : une baisse arrêtée à zéro avant l'échéance
 * garde sa pente, puis reste à plat.
 */
const splitTendanceParHorizon = (
  dernier: Point,
  { annee, valeur, rythmeAnnuel }: TendanceProjetee
): Point[][] => {
  const palier =
    rythmeAnnuel === 0
      ? annee
      : Math.min(annee, dernier.x + (valeur - dernier.valeur) / rythmeAnnuel);
  const toPoint = (x: number): Point => ({
    x,
    valeur:
      x >= palier ? valeur : dernier.valeur + rythmeAnnuel * (x - dernier.x),
  });
  const bornes = [
    dernier.x,
    ...INDICATEURS_OBJECTIFS_HORIZONS.filter(
      (horizon) => horizon > dernier.x && horizon < annee
    ),
    annee,
  ];
  return bornes.slice(1).map((fin, index) => {
    const debut = bornes[index];
    return [
      debut,
      ...(palier > debut && palier < fin ? [palier] : []),
      fin,
    ].map(toPoint);
  });
};

type TickKind = 'cible' | 'depart' | 'resultat';

const TICK_CLASSNAMES: Record<TickKind, string> = {
  cible: 'fill-primary-9 font-bold',
  depart: 'fill-primary-9 font-bold',
  resultat: 'fill-grey-8',
};

// les séries dans l'ordre de l'infobulle ; le premier présent guide le survol
const SERIES = ['resultat', 'depart', 'objectif', 'tendance'] as const;
type Serie = (typeof SERIES)[number];

// Une date de valeur en année décimale : les périodicités infra-annuelles se
// placent entre deux années.
const toAnnee = (dateValeur: string) => {
  const [annee, mois] = dateValeur.split('-').map(Number);
  return annee + ((mois || 1) - 1) / 12;
};

const toPath = (points: { x: number; y: number }[]) =>
  points
    .map(
      ({ x, y }, index) => `${index ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`
    )
    .join(' ');

/**
 * La mini-courbe d'une carte, aux couleurs des graphes de la page indicateur :
 * les résultats en trait plein primaire, chaque point dans la couleur de sa
 * source (info pour une donnée open data) ; les objectifs en orange, en trait plein jusqu'à
 * l'année en cours puis en pointillés ; l'année de référence en point blanc
 * cerclé. Le survol désigne une année et liste chaque série qui y a un point.
 * Une `tendance` prolonge la courbe en pointillés jusqu'à sa valeur projetée,
 * de plus en plus espacés et pâles à mesure que l'horizon s'éloigne.
 */
export const IndicateurObjectifSparkline = ({
  resultats,
  objectifs,
  cible,
  depart = null,
  tendance = null,
  formatValeur,
  anneeCourante = new Date().getFullYear(),
}: {
  resultats: IndicateurResultat[];
  objectifs: IndicateurObjectifHorizon[];
  cible: IndicateurObjectifHorizon | null;
  depart?: IndicateurValeurAnnee | null;
  tendance?: TendanceProjetee | null;
  formatValeur: (valeur: number) => string;
  /** Les objectifs jusqu'à cette année sont reliés en trait plein */
  anneeCourante?: number;
}) => {
  const svgRef = useRef<SVGSVGElement>(null);
  const [survolX, setSurvolX] = useState<number | null>(null);

  const serie: Point[] = resultats.map(({ dateValeur, valeur, source }) => ({
    x: toAnnee(dateValeur),
    valeur,
    source,
  }));
  const projection: Point[] = objectifs
    .map(({ annee, valeur }) => ({ x: annee, valeur }))
    .toSorted((a, b) => a.x - b.x);
  // Le départ est un point de la série, ou celui du dépôt PCAET s'il n'en est
  // pas un (année de référence absente des résultats de la collectivité).
  const departPoint: Point | null = depart
    ? serie.find(
        ({ x, valeur }) =>
          Math.floor(x) === depart.annee && valeur === depart.valeur
      ) ?? { x: depart.annee, valeur: depart.valeur }
    : null;
  const tendancePoint: Point | null = tendance
    ? { x: tendance.annee, valeur: tendance.valeur }
    : null;
  const tous = [
    ...serie,
    ...projection,
    ...(departPoint ? [departPoint] : []),
    ...(tendancePoint ? [tendancePoint] : []),
  ];
  if (!serie.length) {
    return null;
  }

  const xMin = Math.min(...tous.map(({ x }) => x));
  const xMax = Math.max(Math.max(...tous.map(({ x }) => x)), xMin + 1);
  let yMin = Math.min(...tous.map(({ valeur }) => valeur));
  let yMax = Math.max(...tous.map(({ valeur }) => valeur));
  if (yMin === yMax) {
    yMin -= 1;
    yMax += 1;
  }
  const marge = (yMax - yMin) * 0.08;
  yMin -= marge;
  yMax += marge;

  const scaleX = (x: number) =>
    PADDING.left +
    ((x - xMin) / (xMax - xMin)) * (WIDTH - PADDING.left - PADDING.right);
  const scaleY = (valeur: number) =>
    PADDING.top +
    (1 - (valeur - yMin) / (yMax - yMin)) *
      (HEIGHT - PADDING.top - PADDING.bottom);
  const toXY = ({ x, valeur }: Point) => ({ x: scaleX(x), y: scaleY(valeur) });

  const dernier = serie[serie.length - 1];
  const baseline = HEIGHT - PADDING.bottom;
  const ligneResultats = serie.length > 1 ? toPath(serie.map(toXY)) : '';
  const aire =
    serie.length > 1
      ? `${ligneResultats} L${scaleX(dernier.x).toFixed(
          1
        )},${baseline} L${scaleX(serie[0].x).toFixed(1)},${baseline} Z`
      : '';

  // Les objectifs ont leur propre ligne : pleine entre ceux déjà échus,
  // pointillée vers ceux à venir. Sans objectif échu, les pointillés partent
  // du dernier résultat : la carte garde sa trajectoire vers la cible.
  const objectifsPasses = projection.filter(({ x }) => x <= anneeCourante);
  const objectifsAVenir = projection.filter(({ x }) => x > anneeCourante);
  const ligneObjectifsPasses =
    objectifsPasses.length > 1 ? toPath(objectifsPasses.map(toXY)) : '';
  const departProjection = objectifsPasses.at(-1) ?? dernier;
  const ligneObjectifsAVenir = objectifsAVenir.length
    ? toPath([departProjection, ...objectifsAVenir].map(toXY))
    : '';

  // Les années de l'axe : l'objectif retenu d'abord, puis le départ, le premier
  // et le dernier résultat s'il reste de la place. Un repère se place sous son
  // point et seul son libellé est arrondi à l'année : un résultat d'octobre placé
  // au 1er janvier sortirait du dessin.
  const ticks: { x: number; annee: number; kind: TickKind }[] = [];
  const addTick = (position: number, kind: TickKind) => {
    const x = scaleX(position);
    if (ticks.every((tick) => Math.abs(tick.x - x) >= MIN_TICK_GAP)) {
      ticks.push({ x, annee: Math.floor(position), kind });
    }
  };
  if (cible) {
    addTick(cible.annee, 'cible');
  }
  if (departPoint) {
    addTick(departPoint.x, 'depart');
  }
  addTick(serie[0].x, 'resultat');
  addTick(dernier.x, 'resultat');

  const cibleXY = cible ? toXY({ x: cible.annee, valeur: cible.valeur }) : null;
  const tendanceXY = tendancePoint ? toXY(tendancePoint) : null;
  // la valeur projetée s'écrit du côté opposé à celle de l'objectif
  const isTendanceAuDessus =
    !!tendanceXY && (!cibleXY || tendanceXY.y <= cibleXY.y);
  // Sous un point proche de l'axe, la valeur recouvrirait l'année : elle passe
  // alors à sa gauche.
  const placerValeur = (
    { x, y }: { x: number; y: number },
    auDessus: boolean
  ) =>
    auDessus
      ? { x, y: y - 8, textAnchor: 'middle' as const }
      : y + 16 > baseline - 4
      ? { x: x - 10, y: y + 3, textAnchor: 'end' as const }
      : { x, y: y + 16, textAnchor: 'middle' as const };
  const departXY = departPoint ? toXY(departPoint) : null;

  // un résultat qui est aussi l'année de référence se survole comme référence
  const pointsParSerie: Record<Serie, Point[]> = {
    resultat: serie.filter((point) => point !== departPoint),
    depart: departPoint ? [departPoint] : [],
    objectif: projection,
    tendance: tendancePoint ? [tendancePoint] : [],
  };

  // le point le plus proche du curseur, toutes séries confondues, en
  // coordonnées du dessin
  const onPointerMove = (event: PointerEvent<SVGSVGElement>) => {
    const rect = svgRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) {
      return;
    }
    const x = ((event.clientX - rect.left) / rect.width) * WIDTH;
    const plusProche = tous.reduce((meilleur, point) =>
      Math.abs(scaleX(point.x) - x) < Math.abs(scaleX(meilleur.x) - x)
        ? point
        : meilleur
    );
    setSurvolX(plusProche.x);
  };

  // L'année survolée regroupe, par série, son point le plus proche
  const survolAnnee = survolX !== null ? Math.floor(survolX) : null;
  const survols =
    survolX === null || survolAnnee === null
      ? []
      : SERIES.flatMap((kind) => {
          const candidats = pointsParSerie[kind].filter(
            ({ x }) => Math.floor(x) === survolAnnee
          );
          if (!candidats.length) {
            return [];
          }
          const point = candidats.reduce((meilleur, candidat) =>
            Math.abs(candidat.x - survolX) < Math.abs(meilleur.x - survolX)
              ? candidat
              : meilleur
          );
          return [{ kind, point, xy: toXY(point) }];
        });
  const principal = survols[0] ?? null;
  const survolValeur = principal ? formatValeur(principal.point.valeur) : null;
  const premierXY = toXY(serie[0]);
  // la valeur du premier point passe sous lui si elle sortirait du dessin
  const premierValeurY =
    premierXY.y - 7 > 8 ? premierXY.y - 7 : premierXY.y + 14;

  // un résultat qui sert de référence garde sa provenance
  const getLibelle = (kind: Serie, point: Point) =>
    kind === 'tendance'
      ? appLabels.indicateursObjectifsSurvolTendance
      : kind === 'objectif'
      ? appLabels.indicateursObjectifsSurvolObjectif
      : kind === 'depart'
      ? point.source
        ? appLabels.indicateursObjectifsSurvolReferenceSource(
            getLibelleSourceResultat(point.source)
          )
        : appLabels.indicateursObjectifsSurvolReference
      : point.source
      ? getLibelleSourceResultat(point.source)
      : appLabels.indicateursObjectifsSurvolReference;
  const getPastille = (kind: Serie, point: Point) =>
    kind === 'objectif'
      ? 'bg-orange-1'
      : kind === 'tendance'
      ? 'bg-white border-2 border-dashed border-primary-9'
      : kind === 'depart'
      ? cn(
          'bg-white border-2',
          isOpenData(point) ? 'border-info-1' : 'border-primary-9'
        )
      : isOpenData(point)
      ? 'bg-info-1'
      : 'bg-primary-9';

  return (
    <div className="relative w-full">
      <svg
        ref={svgRef}
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        className="w-full h-auto text-primary-9"
        aria-hidden
        onPointerMove={onPointerMove}
        onPointerLeave={() => setSurvolX(null)}
      >
        {[PADDING.top, (PADDING.top + baseline) / 2, baseline].map((y) => (
          <line
            key={y}
            x1={PADDING.left}
            x2={WIDTH - PADDING.right}
            y1={y}
            y2={y}
            className="stroke-grey-3"
            strokeWidth={1}
            data-test="plans.suivi.indicateurs-objectifs.grille"
          />
        ))}
        {aire && <path d={aire} fill="currentColor" fillOpacity={0.08} />}
        {ligneResultats && (
          <path
            d={ligneResultats}
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
          />
        )}
        {ligneObjectifsPasses && (
          <path
            d={ligneObjectifsPasses}
            fill="none"
            className="stroke-orange-1"
            strokeWidth={1.5}
            data-test="plans.suivi.indicateurs-objectifs.objectifs-passes"
          />
        )}
        {ligneObjectifsAVenir && (
          <path
            d={ligneObjectifsAVenir}
            fill="none"
            className="stroke-orange-1"
            strokeWidth={1.5}
            strokeDasharray="4 4"
            data-test="plans.suivi.indicateurs-objectifs.objectifs-a-venir"
          />
        )}
        {tendance &&
          getTendanceTraits(
            splitTendanceParHorizon(dernier, tendance).map((segment) => ({
              debut: segment[0].x,
              points: segment.map(toXY),
            }))
          ).map(({ debut, points, espace, opacite, decalage }) => (
            <path
              key={debut}
              d={toPath(points)}
              fill="none"
              stroke="currentColor"
              strokeWidth={1.5}
              strokeOpacity={opacite}
              strokeDasharray={`${TENDANCE_TIRET} ${espace}`}
              strokeDashoffset={decalage.toFixed(2)}
              data-test="plans.suivi.indicateurs-objectifs.tendance-ligne"
            />
          ))}
        {serie.map((point, index) => {
          const { x, y } = toXY(point);
          return (
            <circle
              key={`r-${index}`}
              cx={x}
              cy={y}
              r={3}
              className={isOpenData(point) ? 'fill-info-1' : 'fill-current'}
              data-test={`plans.suivi.indicateurs-objectifs.resultat-${
                point.source?.type ?? 'collectivite'
              }`}
            />
          );
        })}
        {projection.map((point, index) => {
          const { x, y } = toXY(point);
          return (
            <circle
              key={`o-${index}`}
              cx={x}
              cy={y}
              r={3.5}
              className="fill-white stroke-orange-1"
              strokeWidth={1.5}
              data-test="plans.suivi.indicateurs-objectifs.objectif"
            />
          );
        })}
        {departXY && (
          <circle
            cx={departXY.x}
            cy={departXY.y}
            r={4}
            className="fill-white"
            stroke="currentColor"
            strokeWidth={1.5}
            data-test="plans.suivi.indicateurs-objectifs.depart"
          />
        )}
        {tendance && tendanceXY && (
          <>
            <circle
              cx={tendanceXY.x}
              cy={tendanceXY.y}
              r={3.5}
              className="fill-white"
              stroke="currentColor"
              strokeWidth={1.5}
              data-test="plans.suivi.indicateurs-objectifs.tendance-point"
            />
            <text
              {...placerValeur(tendanceXY, isTendanceAuDessus)}
              {...CONTOUR_VALEUR}
              className="fill-current text-[10px]"
            >
              {formatValeur(tendance.valeur)}
            </text>
          </>
        )}
        {cible && cibleXY && (
          <text
            {...(tendanceXY
              ? placerValeur(cibleXY, !isTendanceAuDessus)
              : {
                  x: cibleXY.x,
                  y: cibleXY.y > HEIGHT / 2 ? cibleXY.y - 8 : cibleXY.y + 16,
                  textAnchor: 'middle' as const,
                })}
            {...CONTOUR_VALEUR}
            className="fill-current text-[10px] font-bold"
          >
            {formatValeur(cible.valeur)}
          </text>
        )}
        <text
          x={premierXY.x}
          y={premierValeurY}
          textAnchor="middle"
          className="fill-current text-[10px] font-bold"
          data-test="plans.suivi.indicateurs-objectifs.valeur-depart"
        >
          {formatValeur(serie[0].valeur)}
        </text>
        {ticks.map(({ x, annee, kind }) => (
          <text
            key={x}
            x={x}
            y={HEIGHT - 6}
            textAnchor="middle"
            className={cn('text-[10px]', TICK_CLASSNAMES[kind])}
          >
            {annee}
          </text>
        ))}
        {principal && survolAnnee !== null && survolValeur !== null && (
          <g data-test="plans.suivi.indicateurs-objectifs.survol">
            <line
              x1={principal.xy.x}
              x2={principal.xy.x}
              y1={PADDING.top}
              y2={baseline}
              stroke="currentColor"
              strokeOpacity={0.5}
              strokeDasharray="3 3"
            />
            <line
              x1={PADDING.left}
              x2={principal.xy.x}
              y1={principal.xy.y}
              y2={principal.xy.y}
              stroke="currentColor"
              strokeOpacity={0.5}
              strokeDasharray="3 3"
            />
            {survols.map(({ kind, point, xy }) => (
              <circle
                key={kind}
                cx={xy.x}
                cy={xy.y}
                r={kind === 'resultat' ? 4.5 : 5}
                className={cn(
                  kind === 'resultat' && 'stroke-white',
                  kind === 'resultat' &&
                    (isOpenData(point) ? 'fill-info-1' : 'fill-current'),
                  (kind === 'depart' || kind === 'tendance') && 'fill-white',
                  kind === 'objectif' && 'fill-white stroke-orange-1'
                )}
                stroke={
                  kind === 'depart' || kind === 'tendance'
                    ? 'currentColor'
                    : undefined
                }
                strokeWidth={2}
                data-test={`plans.suivi.indicateurs-objectifs.survol-${kind}`}
              />
            ))}
            <rect
              x={Math.max(0, PADDING.left - 4 - (survolValeur.length * 6 + 8))}
              y={principal.xy.y - 7}
              width={survolValeur.length * 6 + 8}
              height={14}
              rx={3}
              className="fill-grey-8"
            />
            <text
              x={
                Math.max(0, PADDING.left - 4 - (survolValeur.length * 6 + 8)) +
                (survolValeur.length * 6 + 8) / 2
              }
              y={principal.xy.y + 3}
              textAnchor="middle"
              className="fill-white text-[10px] font-bold"
            >
              {survolValeur}
            </text>
            <rect
              x={principal.xy.x - 17}
              y={HEIGHT - 19}
              width={34}
              height={15}
              rx={3}
              className="fill-grey-8"
            />
            <text
              x={principal.xy.x}
              y={HEIGHT - 8}
              textAnchor="middle"
              className="fill-white text-[10px] font-bold"
            >
              {survolAnnee}
            </text>
          </g>
        )}
      </svg>
      {principal && survolAnnee !== null && (
        <div
          className="pointer-events-none absolute top-0 flex flex-col gap-0.5 rounded border border-grey-3 bg-white px-2 py-1.5 text-xs shadow-md whitespace-nowrap"
          style={{
            left: `${(principal.xy.x / WIDTH) * 100}%`,
            transform:
              principal.xy.x / WIDTH > 0.55
                ? 'translateX(calc(-100% - 10px))'
                : 'translateX(10px)',
          }}
          data-test="plans.suivi.indicateurs-objectifs.infobulle"
        >
          <span className="font-bold text-primary-9">{survolAnnee}</span>
          {survols.map(({ kind, point }) => (
            <span key={kind} className="flex items-center gap-1.5 text-grey-8">
              <span
                className={cn(
                  'inline-block size-2 rounded-full',
                  getPastille(kind, point)
                )}
                aria-hidden
              />
              {getLibelle(kind, point)}
              <b className="text-primary-9">{formatValeur(point.valeur)}</b>
            </span>
          ))}
        </div>
      )}
      <ul
        className="sr-only"
        data-test="plans.suivi.indicateurs-objectifs.resultats-texte"
      >
        {SERIES.flatMap((kind) =>
          pointsParSerie[kind].map((point) => ({ kind, point }))
        )
          .sort((a, b) => a.point.x - b.point.x)
          .map(({ kind, point }) => (
            <li key={`${kind}-${point.x}`}>
              {`${Math.floor(point.x)} : ${getLibelle(
                kind,
                point
              )} ${formatValeur(point.valeur)}`}
            </li>
          ))}
      </ul>
    </div>
  );
};
