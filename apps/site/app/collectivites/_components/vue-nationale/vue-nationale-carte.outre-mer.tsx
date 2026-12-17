import {
  estDansTerritoire,
  getEmpriseTerritoire,
  TERRITOIRE_HEXAGONE,
  territoireCarteValues,
  type ReferentielLabel,
  type TerritoireCarte,
  type VueNationaleContour,
  type VueNationaleEmprise,
  type VueNationaleLigneCarte,
  type VueNationaleMode,
} from '@tet/domain/demarches';
import { useMemo } from 'react';
import {
  getStyleLigne,
  getStyleHorsFiltres,
  type StyleCategorie,
} from './vue-nationale-carte.styles';

const LARGEUR = 44;
const HAUTEUR = 40;
const MARGE = 2;

type Trace = { ligne: VueNationaleLigneCarte; d: string };

type Tuile = { territoire: TerritoireCarte; traces: Trace[] };

const getProjection = ({ ouest, sud, est, nord }: VueNationaleEmprise) => {
  const correction = Math.cos((((sud + nord) / 2) * Math.PI) / 180);
  const largeur = Math.max((est - ouest) * correction, 1e-6);
  const hauteur = Math.max(nord - sud, 1e-6);
  const echelle = Math.min(
    (LARGEUR - 2 * MARGE) / largeur,
    (HAUTEUR - 2 * MARGE) / hauteur
  );
  const decalageX = (LARGEUR - largeur * echelle) / 2;
  const decalageY = (HAUTEUR - hauteur * echelle) / 2;
  return ([longitude, latitude]: number[]) => [
    decalageX + (longitude - ouest) * correction * echelle,
    decalageY + (nord - latitude) * echelle,
  ];
};

const ECART_MINIMAL = 0.5;

const toAnneau = (
  anneau: number[][],
  projeter: (position: number[]) => number[]
) => {
  const points: number[][] = [];
  for (const position of anneau) {
    const point = projeter(position);
    const precedent = points.at(-1);
    if (
      !precedent ||
      Math.hypot(point[0] - precedent[0], point[1] - precedent[1]) >=
        ECART_MINIMAL
    ) {
      points.push(point);
    }
  }
  return `M${points
    .map((point) => point.map((valeur) => valeur.toFixed(1)).join(' '))
    .join('L')}Z`;
};

const toTrace = (
  contour: VueNationaleContour,
  projeter: (position: number[]) => number[]
) => {
  const polygones =
    contour.type === 'Polygon' ? [contour.coordinates] : contour.coordinates;
  return polygones
    .flatMap((anneaux) => anneaux.map((anneau) => toAnneau(anneau, projeter)))
    .join('');
};

const getLibelle = (territoire: TerritoireCarte) =>
  territoire === TERRITOIRE_HEXAGONE ? 'Hexagone' : territoire;

const getEpaisseurTrait = (territoire: TerritoireCarte) =>
  territoire === TERRITOIRE_HEXAGONE ? 0.1 : 0.5;

type Props = {
  mode: VueNationaleMode;
  referentiel: ReferentielLabel | null;
  lignes: VueNationaleLigneCarte[];
  codesActifs: Set<string>;
  onSelectTerritoire: (territoire: TerritoireCarte) => void;
};

export const VueNationaleCarteOutreMer = ({
  mode,
  referentiel,
  lignes,
  codesActifs,
  onSelectTerritoire,
}: Props) => {
  const tuiles = useMemo(
    () =>
      territoireCarteValues.flatMap((territoire): Tuile[] => {
        const emprise = getEmpriseTerritoire(lignes, territoire);
        if (!emprise) return [];
        const projeter = getProjection(emprise);
        const traces = lignes.flatMap((ligne): Trace[] =>
          ligne.contour && estDansTerritoire(ligne, territoire)
            ? [{ ligne, d: toTrace(ligne.contour, projeter) }]
            : []
        );
        return [{ territoire, traces }];
      }),
    [lignes]
  );

  const apercus = useMemo(
    () =>
      tuiles.map(({ territoire, traces }) => {
        const epaisseurTrait = getEpaisseurTrait(territoire);
        return (
          <svg
            key={territoire}
            aria-hidden
            width={LARGEUR}
            height={HAUTEUR}
            viewBox={`0 0 ${LARGEUR} ${HAUTEUR}`}
          >
            {traces.map(({ ligne, d }) => {
              const style: StyleCategorie = codesActifs.has(ligne.code)
                ? getStyleLigne(ligne, mode, referentiel)
                : getStyleHorsFiltres(mode);
              return (
                <path
                  key={ligne.code}
                  d={d}
                  fill={style.remplissage}
                  stroke={style.contour}
                  strokeWidth={epaisseurTrait}
                  strokeDasharray={style.pointilles ? '1 0.5' : undefined}
                  fillRule="evenodd"
                />
              );
            })}
          </svg>
        );
      }),
    [tuiles, codesActifs, mode, referentiel]
  );

  if (tuiles.length === 0) return null;

  return (
    <div
      role="group"
      aria-label="Territoires"
      className="absolute left-4 bottom-4 z-[1000] hidden sm:flex flex-col gap-1.5"
    >
      {tuiles.map(({ territoire }, index) => (
        <button
          key={territoire}
          type="button"
          aria-label={`Centrer la carte sur ${territoire}`}
          onClick={() => onSelectTerritoire(territoire)}
          className="flex flex-col items-center gap-0.5 w-[72px] pt-[5px] px-1 pb-1 rounded-lg bg-white/90 shadow-[0_1px_3px_rgba(0,0,0,0.15)] hover:ring-2 hover:ring-primary-5 focus-visible:ring-2 focus-visible:ring-primary-7"
        >
          {apercus[index]}
          <span className="text-[10px] leading-3 font-semibold text-primary-9">
            {getLibelle(territoire)}
          </span>
        </button>
      ))}
    </div>
  );
};
