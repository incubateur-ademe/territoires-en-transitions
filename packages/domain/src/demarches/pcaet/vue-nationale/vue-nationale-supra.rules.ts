import {
  collectiviteNature,
  type CollectiviteNatureType,
} from '../../../collectivites/collectivite-banatic-type.enum';
import {
  estNatureSupraPcaet,
  getTypePorteurSupra,
  TypePorteurSupraEnum,
  type TypePorteurSupra,
} from '../pcaet-porteur-supra.rules';
import type { VueNationaleContour } from './vue-nationale-carte.rules';

type Position = [number, number];

export type VueNationaleContourSupra = {
  type: 'MultiLineString';
  coordinates: Position[][];
};

export const NATURES_SUPRA_PCAET = collectiviteNature.filter((nature) =>
  estNatureSupraPcaet(nature)
);

export const natureSupraPcaetLabels: Partial<
  Record<CollectiviteNatureType, string>
> = {
  PETR: 'Pôle d’équilibre territorial rural',
  POLEM: 'Pôle métropolitain',
  SMF: 'Syndicat mixte fermé',
  SMO: 'Syndicat mixte ouvert',
  SIVU: 'Syndicat intercommunal à vocation unique',
  SIVOM: 'Syndicat intercommunal à vocation multiple',
};

const DESIGNATIONS_PORTEUR_SUPRA: Record<TypePorteurSupra, string> = {
  [TypePorteurSupraEnum.PETR]: 'du PETR',
  [TypePorteurSupraEnum.POLE_METROPOLITAIN]: 'du pôle métropolitain',
  [TypePorteurSupraEnum.SYNDICAT_MIXTE]: 'du syndicat mixte',
  [TypePorteurSupraEnum.SYNDICAT_INTERCOMMUNAL]: 'du syndicat intercommunal',
};

export const getLibelleLienPcaet = (
  porteur: { nature: CollectiviteNatureType | null } | null
): string => {
  const type = porteur ? getTypePorteurSupra(porteur.nature) : null;
  return type
    ? `Voir le PCAET ${DESIGNATIONS_PORTEUR_SUPRA[type]}`
    : 'Voir le PCAET';
};

export const getMentionCouverture = (
  epciCouvertes: unknown[] | null
): string | null => {
  if (!epciCouvertes || epciCouvertes.length === 0) return null;
  return `Couvre ${epciCouvertes.length} EPCI`;
};

const cle = ([longitude, latitude]: Position) => `${longitude},${latitude}`;

const listAnneaux = (contour: VueNationaleContour): Position[][] =>
  contour.type === 'Polygon' ? contour.coordinates : contour.coordinates.flat();

const listAretes = (anneau: Position[]): [Position, Position][] => {
  const ferme =
    anneau.length > 1 && cle(anneau[0]) !== cle(anneau[anneau.length - 1])
      ? [...anneau, anneau[0]]
      : anneau;
  return ferme.slice(1).map((position, i) => [ferme[i], position]);
};

const chainer = (segments: [Position, Position][]): Position[][] => {
  const segmentsParPoint = new Map<string, number[]>();
  segments.forEach((segment, i) => {
    for (const position of segment) {
      const indices = segmentsParPoint.get(cle(position));
      if (indices) indices.push(i);
      else segmentsParPoint.set(cle(position), [i]);
    }
  });

  const utilises = new Set<number>();
  const lignes: Position[][] = [];
  segments.forEach((segment, depart) => {
    if (utilises.has(depart)) return;
    utilises.add(depart);
    const ligne = [...segment];
    for (;;) {
      const fin = ligne[ligne.length - 1];
      const suivant = segmentsParPoint
        .get(cle(fin))
        ?.find((i) => !utilises.has(i));
      if (suivant === undefined) break;
      utilises.add(suivant);
      const [a, b] = segments[suivant];
      ligne.push(cle(a) === cle(fin) ? b : a);
    }
    lignes.push(ligne);
  });
  return lignes;
};

export const getContourSupra = (
  contours: VueNationaleContour[]
): VueNationaleContourSupra | null => {
  const aretes = new Map<
    string,
    { segment: [Position, Position]; n: number }
  >();
  for (const contour of contours) {
    for (const anneau of listAnneaux(contour)) {
      for (const [a, b] of listAretes(anneau)) {
        const [ka, kb] = [cle(a), cle(b)];
        if (ka === kb) continue;
        const k = ka < kb ? `${ka}|${kb}` : `${kb}|${ka}`;
        const arete = aretes.get(k);
        if (arete) arete.n += 1;
        else aretes.set(k, { segment: [a, b], n: 1 });
      }
    }
  }

  const bordure = [...aretes.values()].flatMap(({ segment, n }) =>
    n === 1 ? [segment] : []
  );
  return bordure.length === 0
    ? null
    : { type: 'MultiLineString', coordinates: chainer(bordure) };
};
