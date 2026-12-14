'use client';

import {
  unirEmprises,
  VueNationaleModeEnum,
  type ReferentielLabel,
  type VueNationaleContourSupra,
  type VueNationaleEmprise,
  type VueNationaleLigneCarte,
  type VueNationaleMode,
} from '@tet/domain/demarches';
import { Button } from '@tet/ui';
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent,
  type ReactNode,
} from 'react';
import { VueNationaleCarteAncrage } from './vue-nationale-carte.ancrage';
import {
  useCadrageCarte,
  type MargesCadrage,
  type OptionsCadrage,
} from './vue-nationale-carte.cadrage';
import {
  getTraceContour,
  toCadrePlan,
  toEmprise,
} from './vue-nationale-carte.projection';
import {
  COULEUR_FOND_CARTE,
  COULEUR_SELECTION,
  getStyleHorsFiltres,
  getStyleLigne,
  STYLE_CONTOUR_SUPRA,
} from './vue-nationale-carte.styles';

export type SelectionCarte = Pick<
  VueNationaleLigneCarte,
  'code' | 'contour' | 'contourSupra' | 'emprise'
> &
  Partial<Pick<VueNationaleLigneCarte, 'porteur'>>;

type Props = {
  mode: VueNationaleMode;
  referentiel: ReferentielLabel | null;
  actives: VueNationaleLigneCarte[];
  horsFiltres: VueNationaleLigneCarte[];
  selection: SelectionCarte | null;
  contoursSupra: Map<string, VueNationaleContourSupra>;
  empriseInitiale: VueNationaleEmprise | null;
  empriseCible: { emprise: VueNationaleEmprise; demande: number } | null;
  resume: ReactNode;
  recentrage: number;
  onSelect: (code: string) => void;
  onZoneVisibleChange: (zone: VueNationaleEmprise) => void;
};

const PLACE_RESUME = 240;
const DUREE_VOL = 500;

const MARGES_ENSEMBLE: MargesCadrage = {
  haut: 16,
  droite: 16,
  bas: 16,
  gauche: 16,
};

const OPTIONS_ENSEMBLE: OptionsCadrage = { marges: MARGES_ENSEMBLE };

const OPTIONS_SELECTION: OptionsCadrage = {
  marges: { haut: 40 + PLACE_RESUME, droite: 40, bas: 40, gauche: 40 },
  zoomMax: 16,
};

const getCode = (cible: EventTarget | null) =>
  cible instanceof Element
    ? cible.closest('[data-code]')?.getAttribute('data-code') ?? null
    : null;

const VueNationaleCarte = ({
  mode,
  referentiel,
  actives,
  horsFiltres,
  selection,
  contoursSupra,
  empriseInitiale,
  empriseCible,
  resume,
  recentrage,
  onSelect,
  onZoneVisibleChange,
}: Props) => {
  const [codeSupraSurvole, setCodeSupraSurvole] = useState<string | null>(null);

  const lignesParCode = useMemo(
    () => new Map(actives.map((ligne) => [ligne.code, ligne])),
    [actives]
  );

  const cadreEnsemble = useMemo(
    () => (empriseInitiale ? toCadrePlan(empriseInitiale) : null),
    [empriseInitiale]
  );

  const cadreLimites = useMemo(() => {
    const emprise = unirEmprises(
      [...actives, ...horsFiltres].flatMap((ligne) =>
        ligne.emprise ? [ligne.emprise] : []
      )
    );
    return emprise ? toCadrePlan(emprise) : null;
  }, [actives, horsFiltres]);

  const { cadrage, pret, conteneurRef, svgRef } = useCadrageCarte({
    cadreEnsemble,
    margesEnsemble: MARGES_ENSEMBLE,
    cadreLimites,
    onFinMouvement: (cadre) => onZoneVisibleChange(toEmprise(cadre)),
    onClic: (cible) => {
      const code = getCode(cible);
      if (code && lignesParCode.has(code)) onSelect(code);
    },
  });

  const tracesHorsFiltres = useMemo(
    () =>
      horsFiltres.flatMap((ligne) =>
        ligne.contour
          ? [<path key={ligne.code} d={getTraceContour(ligne.contour)} />]
          : []
      ),
    [horsFiltres]
  );

  const tracesActives = useMemo(
    () =>
      actives
        .flatMap((ligne) =>
          ligne.contour
            ? [
                {
                  code: ligne.code,
                  trace: getTraceContour(ligne.contour),
                  style: getStyleLigne(ligne, mode, referentiel),
                },
              ]
            : []
        )
        .sort(
          (a, b) => Number(!!a.style.pointilles) - Number(!!b.style.pointilles)
        )
        .map(({ code, trace, style }) => (
          <path
            key={code}
            data-code={code}
            d={trace}
            fill={style.remplissage}
            stroke={style.contour}
            strokeDasharray={style.pointilles}
          />
        )),
    [actives, mode, referentiel]
  );

  const vueInitialePosee = useRef(false);
  const empriseSelection = selection?.emprise ?? null;
  useEffect(() => {
    if (!pret) return;
    if (!vueInitialePosee.current) {
      const emprise = empriseSelection ?? empriseInitiale;
      if (!emprise) return;
      vueInitialePosee.current = true;
      cadrage.cadrerSur(
        toCadrePlan(emprise),
        empriseSelection ? OPTIONS_SELECTION : OPTIONS_ENSEMBLE,
        0
      );
      return;
    }
    if (empriseSelection) {
      cadrage.cadrerSur(
        toCadrePlan(empriseSelection),
        OPTIONS_SELECTION,
        DUREE_VOL
      );
    }
  }, [cadrage, pret, empriseInitiale, empriseSelection, recentrage]);

  useEffect(() => {
    if (!pret || !empriseCible) return;
    cadrage.cadrerSur(
      toCadrePlan(empriseCible.emprise),
      OPTIONS_ENSEMBLE,
      DUREE_VOL
    );
  }, [cadrage, pret, empriseCible]);

  const survolerActive = (evenement: PointerEvent<SVGGElement>) => {
    const code = getCode(evenement.target);
    setCodeSupraSurvole(
      code ? lignesParCode.get(code)?.porteur?.code ?? null : null
    );
  };

  const estModePcaet = mode === VueNationaleModeEnum.PCAET;
  const codeSupraSelection = selection?.contourSupra
    ? selection.code
    : estModePcaet
    ? selection?.porteur?.code ?? null
    : null;
  const codeSupraAffiche =
    (estModePcaet ? codeSupraSurvole : null) ?? codeSupraSelection;
  const styleHorsFiltres = getStyleHorsFiltres(mode);
  const contourSupra = codeSupraAffiche
    ? contoursSupra.get(codeSupraAffiche) ?? null
    : null;

  const controles = [
    { icon: 'add-line', libelle: 'Zoomer', action: () => cadrage.zoomer(2) },
    {
      icon: 'subtract-line',
      libelle: 'Dézoomer',
      action: () => cadrage.zoomer(0.5),
    },
    {
      icon: 'focus-3-line',
      libelle: 'Recentrer la carte',
      action: () =>
        cadreEnsemble &&
        cadrage.cadrerSur(cadreEnsemble, OPTIONS_ENSEMBLE, DUREE_VOL),
    },
  ];

  return (
    <div className="relative size-full">
      <div
        ref={conteneurRef}
        tabIndex={0}
        aria-label="Carte des collectivités. Flèches pour la déplacer, + et − pour zoomer."
        className="size-full overflow-hidden touch-none select-none cursor-grab data-[glisse=true]:cursor-grabbing data-[glisse=true]:[&_*]:cursor-grabbing focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary-7"
        style={{ background: COULEUR_FOND_CARTE }}
      >
        <svg
          ref={svgRef}
          aria-hidden
          className="block size-full [&_path]:[vector-effect:non-scaling-stroke]"
        >
          <g
            fill={styleHorsFiltres.remplissage}
            stroke={styleHorsFiltres.contour}
            strokeWidth={0.4}
            pointerEvents="none"
          >
            {tracesHorsFiltres}
          </g>
          <g
            strokeWidth={1}
            className="cursor-pointer"
            onPointerOver={survolerActive}
            onPointerLeave={() => setCodeSupraSurvole(null)}
          >
            {tracesActives}
          </g>
          {contourSupra && (
            <g fill="none" strokeLinejoin="round" pointerEvents="none">
              <path
                d={getTraceContour(contourSupra)}
                stroke={STYLE_CONTOUR_SUPRA.halo}
                strokeWidth={5}
              />
              <path
                d={getTraceContour(contourSupra)}
                stroke={STYLE_CONTOUR_SUPRA.couleur}
                strokeWidth={2.5}
                strokeDasharray={STYLE_CONTOUR_SUPRA.pointilles}
              />
            </g>
          )}
          {selection?.contour && (
            <path
              d={getTraceContour(selection.contour)}
              fill="none"
              stroke={COULEUR_SELECTION}
              strokeWidth={3}
              pointerEvents="none"
            />
          )}
        </svg>
      </div>
      {resume && pret && selection?.emprise && (
        <VueNationaleCarteAncrage cadrage={cadrage} emprise={selection.emprise}>
          {resume}
        </VueNationaleCarteAncrage>
      )}
      {resume && !selection?.emprise && (
        <div className="absolute top-[58px] left-4 z-[1000] max-w-[calc(100%-6rem)]">
          {resume}
        </div>
      )}
      <div className="absolute top-4 right-4 z-[1000] flex flex-col gap-2">
        {controles.map(({ icon, libelle, action }) => (
          <Button
            key={libelle}
            variant="white"
            size="xs"
            icon={icon}
            title={libelle}
            aria-label={libelle}
            disabled={!pret}
            className="shadow-[0_1px_3px_rgba(0,0,0,0.15)]"
            onClick={action}
          />
        ))}
      </div>
    </div>
  );
};

export default VueNationaleCarte;
