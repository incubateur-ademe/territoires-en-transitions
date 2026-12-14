import type {
  VueNationaleContour,
  VueNationaleContourSupra,
  VueNationaleEmprise,
} from '@tet/domain/demarches';

const RAYON = 63_781.37;
const PRECISION = 10;

export type PointPlan = { x: number; y: number };

export type CadrePlan = {
  x: number;
  y: number;
  largeur: number;
  hauteur: number;
};

const versRadians = (degres: number) => (degres * Math.PI) / 180;

const versDegres = (radians: number) => (radians * 180) / Math.PI;

export const projeter = ([longitude, latitude]: number[]): PointPlan => ({
  x: RAYON * versRadians(longitude),
  y: -RAYON * Math.log(Math.tan(Math.PI / 4 + versRadians(latitude) / 2)),
});

const deprojeter = ({ x, y }: PointPlan): [number, number] => [
  versDegres(x / RAYON),
  versDegres(2 * Math.atan(Math.exp(-y / RAYON)) - Math.PI / 2),
];

export const toCadrePlan = ({
  ouest,
  sud,
  est,
  nord,
}: VueNationaleEmprise): CadrePlan => {
  const hautGauche = projeter([ouest, nord]);
  const basDroite = projeter([est, sud]);
  return {
    x: hautGauche.x,
    y: hautGauche.y,
    largeur: basDroite.x - hautGauche.x,
    hauteur: basDroite.y - hautGauche.y,
  };
};

export const toEmprise = ({
  x,
  y,
  largeur,
  hauteur,
}: CadrePlan): VueNationaleEmprise => {
  const [ouest, nord] = deprojeter({ x, y });
  const [est, sud] = deprojeter({ x: x + largeur, y: y + hauteur });
  return { ouest, sud, est, nord };
};

const arrondir = (valeur: number) => Math.round(valeur * PRECISION) / PRECISION;

const toTraceLigne = (positions: number[][], fermee: boolean) => {
  let trace = '';
  let precedent: PointPlan | null = null;
  for (const position of positions) {
    const projete = projeter(position);
    const point = { x: arrondir(projete.x), y: arrondir(projete.y) };
    trace += precedent
      ? `l${arrondir(point.x - precedent.x)} ${arrondir(point.y - precedent.y)}`
      : `M${point.x} ${point.y}`;
    precedent = point;
  }
  return fermee ? `${trace}z` : trace;
};

const traces = new WeakMap<object, string>();

export const getTraceContour = (
  contour: VueNationaleContour | VueNationaleContourSupra
): string => {
  const enCache = traces.get(contour);
  if (enCache !== undefined) return enCache;
  const trace =
    contour.type === 'MultiLineString'
      ? contour.coordinates.map((ligne) => toTraceLigne(ligne, false)).join('')
      : (contour.type === 'Polygon'
          ? [contour.coordinates]
          : contour.coordinates
        )
          .flatMap((anneaux) =>
            anneaux.map((anneau) => toTraceLigne(anneau, true))
          )
          .join('');
  traces.set(contour, trace);
  return trace;
};
