import {
  categorieCarteLabels,
  categorieCarteValues,
  ETOILES_MAX,
  VueNationaleModeEnum,
  type ReferentielLabel,
  type VueNationaleMode,
} from '@tet/domain/demarches';
import { Button } from '@tet/ui';
import classNames from 'classnames';
import { useState } from 'react';
import {
  STYLE_ACTIVE,
  STYLE_CONTOUR_SUPRA,
  STYLES_CATEGORIES,
  STYLES_NIVEAUX_LABEL,
} from './vue-nationale-carte.styles';

const LEGENDE_ID = 'vue-nationale-carte-legende';

type Entree = {
  cle: string;
  libelle: string;
  remplissage: string;
  contour: string;
  pointilles?: string;
};

const ENTREES_PCAET: Entree[] = categorieCarteValues.map((categorie) => ({
  cle: categorie,
  libelle: categorieCarteLabels[categorie],
  ...STYLES_CATEGORIES[categorie],
}));

const NIVEAUX_DECROISSANTS = Array.from(
  { length: ETOILES_MAX },
  (_, i) => ETOILES_MAX - i
);

const ENTREES_LABELS: Entree[] = [
  ...NIVEAUX_DECROISSANTS.map((niveau) => ({
    cle: `${niveau}`,
    libelle: `${niveau} étoile${niveau > 1 ? 's' : ''}`,
    ...STYLES_NIVEAUX_LABEL[niveau],
  })),
  { cle: '0', libelle: 'Pas de label', ...STYLES_NIVEAUX_LABEL[0] },
];

const ENTREES_ACTIVES: Entree[] = [
  { cle: 'active', libelle: 'Active', ...STYLE_ACTIVE },
];

const ENTREES_PAR_MODE: Record<VueNationaleMode, Entree[]> = {
  pcaet: ENTREES_PCAET,
  labels: ENTREES_LABELS,
  actives: ENTREES_ACTIVES,
};

type Props = {
  mode: VueNationaleMode;
  referentiel: ReferentielLabel | null;
};

const getTitre = (
  mode: VueNationaleMode,
  referentiel: ReferentielLabel | null
) => {
  if (mode === VueNationaleModeEnum.PCAET) {
    return 'Plan Climat-Air-Énergie territorial';
  }
  if (mode === VueNationaleModeEnum.ACTIVES) {
    return 'Collectivités actives';
  }
  return referentiel ? 'Niveau de labellisation' : 'Meilleur label T.E.T.E';
};

export const VueNationaleCarteLegende = ({ mode, referentiel }: Props) => {
  const [ouverte, setOuverte] = useState(false);

  return (
    <div className="group/legende absolute top-4 left-4 z-[1001] flex flex-col items-start gap-2">
      <Button
        variant="white"
        size="xs"
        icon="information-line"
        className="shadow-[0_1px_3px_rgba(0,0,0,0.15)]"
        aria-expanded={ouverte}
        aria-controls={LEGENDE_ID}
        onClick={() => setOuverte((precedente) => !precedente)}
      >
        Légende
      </Button>
      <div
        id={LEGENDE_ID}
        className={classNames(
          'flex-col gap-2 w-[270px] px-4 py-3 rounded-xl bg-white shadow-[0_4px_12px_rgba(0,0,0,0.15)]',
          ouverte ? 'flex' : 'hidden group-hover/legende:flex'
        )}
      >
        <span className="text-xs font-bold uppercase text-primary-9">
          {getTitre(mode, referentiel)}
        </span>
        <ul className="flex flex-col gap-2 m-0 p-0 list-none">
          {ENTREES_PAR_MODE[mode].map(
            ({ cle, libelle, remplissage, contour, pointilles }) => (
              <li
                key={cle}
                className="flex items-center gap-2 p-0 text-xs text-grey-9"
              >
                <span
                  aria-hidden
                  className="shrink-0 size-4 rounded box-border"
                  style={{
                    backgroundColor: remplissage,
                    border: `1.5px ${
                      pointilles ? 'dashed' : 'solid'
                    } ${contour}`,
                  }}
                />
                {libelle}
              </li>
            )
          )}
          {mode === VueNationaleModeEnum.PCAET && (
            <li className="flex items-center gap-2 p-0 text-xs text-grey-9">
              <span
                aria-hidden
                className="shrink-0 size-4 rounded box-border"
                style={{
                  border: `1.5px dashed ${STYLE_CONTOUR_SUPRA.couleur}`,
                }}
              />
              Périmètre du Supra porteur (au survol)
            </li>
          )}
        </ul>
      </div>
    </div>
  );
};
