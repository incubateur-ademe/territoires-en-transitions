import { appLabels } from '@/app/labels/catalog';
import { toLocaleFixed } from '@/app/utils/to-locale-fixed';
import { ColorVariant } from '@tet/design-tokens';
import { AvancementObjectif, computeEcartRythme } from '@tet/domain/plans';
import { Badge, Tooltip } from '@tet/ui';
import { cn } from '@tet/ui/utils/cn';

const NBSP = ' ';

export const formatPourcentage = (ratio: number) =>
  `${toLocaleFixed(Math.round(ratio * 100), 0)}${NBSP}%`;

export const formatEvolution = (ratio: number) => {
  const signe = ratio > 0 ? '+' : ratio < 0 ? '−' : '';
  return `${signe}${toLocaleFixed(Math.abs(ratio * 100), 1)}${NBSP}%`;
};

// depuis un départ nul, l'évolution se dit en valeur et non en pourcentage
const formatEcart = (ecart: number, formatValeur: (valeur: number) => string) =>
  `${ecart > 0 ? '+' : '−'}${formatValeur(Math.abs(ecart))}`;

// sous ce temps écoulé (ou au-delà de son complément), le libellé
// « aujourd'hui » recouvrirait l'année de départ (ou celle de l'objectif)
const MARGE_LIBELLES = 0.2;

const formatEvolutionDepuisDepart = (
  { evolutionDepuisDepart, dernier, depart }: AvancementObjectif,
  formatValeur: (valeur: number) => string
) =>
  evolutionDepuisDepart === null
    ? formatEcart(dernier.valeur - depart.valeur, formatValeur)
    : formatEvolution(evolutionDepuisDepart);

const getBadge = (
  avancement: AvancementObjectif,
  formatValeur: (valeur: number) => string
): { variant: ColorVariant; libelle: string } => {
  const { etat, cible, dernier, depart } = avancement;
  switch (etat) {
    case 'atteint':
      return {
        variant: 'success',
        libelle: appLabels.indicateursObjectifsAtteint,
      };
    case 'echeance-atteinte':
      return {
        variant: 'success',
        libelle: appLabels.indicateursObjectifsEcheanceAtteinte(cible.annee),
      };
    case 'echeance-manquee':
      return {
        variant: 'error',
        libelle: appLabels.indicateursObjectifsEcheanceManquee(
          cible.annee,
          formatValeur(dernier.valeur),
          formatValeur(cible.valeur)
        ),
      };
    case 'en-recul':
      return {
        variant: 'error',
        libelle: appLabels.indicateursObjectifsEnRecul(
          formatEvolutionDepuisDepart(avancement, formatValeur),
          depart.annee
        ),
      };
    default: {
      const ecart = computeEcartRythme(avancement);
      if (Math.round(ecart * 100) === 0) {
        return {
          variant: 'success',
          libelle: appLabels.indicateursObjectifsRythmeDans,
        };
      }
      return ecart > 0
        ? {
            variant: 'success',
            libelle: appLabels.indicateursObjectifsRythmeAuDessus(
              formatPourcentage(ecart)
            ),
          }
        : {
            variant: 'warning',
            libelle: appLabels.indicateursObjectifsRythmeSous(
              formatPourcentage(-ecart)
            ),
          };
    }
  }
};

type LigneInfobulle = { libelle: string; pastille: string; texte?: string };

const getLignesInfobulle = (
  avancement: AvancementObjectif,
  formatValeur: (valeur: number) => string
): LigneInfobulle[] => {
  const { etat, chemin, tempsEcoule, depart, dernier } = avancement;
  const parcouru = Math.min(1, Math.max(0, chemin));
  const attendu: LigneInfobulle = {
    libelle: appLabels.indicateursObjectifsInfobulleAttendu(
      dernier.annee,
      formatPourcentage(tempsEcoule)
    ),
    pastille: 'bg-grey-8',
  };
  const lignes: LigneInfobulle[] = [
    {
      libelle: appLabels.indicateursObjectifsInfobulleChemin(
        formatPourcentage(parcouru)
      ),
      pastille: 'bg-primary-9',
    },
    attendu,
  ];
  if (etat === 'en-recul') {
    return [
      {
        libelle: appLabels.indicateursObjectifsInfobulleEvolution(
          depart.annee,
          formatEvolutionDepuisDepart(avancement, formatValeur)
        ),
        pastille: 'bg-error-1',
        texte: 'text-error-1 font-bold',
      },
      ...lignes,
    ];
  }
  return [
    ...lignes,
    {
      libelle: appLabels.indicateursObjectifsInfobulleReste(
        formatPourcentage(1 - parcouru)
      ),
      pastille: 'bg-primary-3',
    },
  ];
};

/**
 * Le chemin parcouru vers l'objectif : une barre de l'année de départ à celle
 * de l'objectif, un repère « aujourd'hui » au temps écoulé, et un badge qui dit
 * l'écart au rythme linéaire. Le détail se lit au survol de la barre. Après
 * l'échéance, seul le verdict reste.
 */
export const IndicateurObjectifAvancement = ({
  avancement,
  formatValeur,
}: {
  avancement: AvancementObjectif;
  formatValeur: (valeur: number) => string;
}) => {
  const { etat, chemin, tempsEcoule, depart, cible } = avancement;
  const isEcheancePassee =
    etat === 'echeance-atteinte' || etat === 'echeance-manquee';
  const badge = getBadge(avancement, formatValeur);
  const lignes = getLignesInfobulle(avancement, formatValeur);
  const largeur = Math.min(1, Math.max(0, chemin)) * 100;
  const repere = `${tempsEcoule * 100}%`;

  return (
    <div
      className="flex flex-col gap-2 -mx-3 px-3 py-2.5 rounded-md border border-primary-3 bg-primary-0"
      data-test="plans.suivi.indicateurs-objectifs.avancement"
    >
      {!isEcheancePassee && (
        <div className="flex flex-col gap-1">
          <Tooltip
            openingDelay={0}
            label={
              <div
                className="flex flex-col gap-1 text-xs"
                data-test="plans.suivi.indicateurs-objectifs.avancement-infobulle"
              >
                {lignes.map(({ libelle, pastille, texte }) => (
                  <span
                    key={libelle}
                    className={cn(
                      'flex items-center gap-2 text-primary-9',
                      texte
                    )}
                  >
                    <span
                      className={cn('size-2.5 shrink-0 rounded-sm', pastille)}
                      aria-hidden
                    />
                    {libelle}
                  </span>
                ))}
                <span className="max-w-64 pt-1 text-grey-8 whitespace-normal">
                  {appLabels.indicateursObjectifsFormule}
                </span>
              </div>
            }
          >
            <div
              role="progressbar"
              tabIndex={0}
              aria-label={appLabels.indicateursObjectifsAvancement}
              aria-valuenow={Math.round(largeur)}
              aria-valuetext={lignes.map(({ libelle }) => libelle).join(', ')}
              className="relative h-3.5 cursor-help rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-7"
            >
              <div className="absolute inset-x-0 top-0.5 h-2.5 rounded-full bg-primary-2" />
              <div
                className="absolute left-0 top-0.5 h-2.5 rounded-full bg-primary-9"
                style={{ width: `${largeur}%` }}
              />
              <div
                className="absolute -top-0.5 h-[18px] -ml-px border-l-2 border-dashed border-grey-8"
                style={{ left: repere }}
                data-test="plans.suivi.indicateurs-objectifs.avancement-repere"
              />
            </div>
          </Tooltip>
          <div className="relative h-4 text-[11px] leading-[14px] text-grey-8">
            {tempsEcoule >= MARGE_LIBELLES && (
              <span className="absolute left-0">{depart.annee}</span>
            )}
            <span
              className="absolute -translate-x-1/2 whitespace-nowrap font-bold text-grey-9"
              style={{ left: repere }}
            >
              {appLabels.indicateursObjectifsAujourdhui}
            </span>
            {tempsEcoule <= 1 - MARGE_LIBELLES && (
              <span className="absolute right-0">
                {appLabels.indicateursObjectifsObjectifCourt(cible.annee)}
              </span>
            )}
          </div>
        </div>
      )}
      <Badge
        title={badge.libelle}
        variant={badge.variant}
        type="solid"
        size="sm"
        uppercase={false}
        trim={false}
        dataTest="plans.suivi.indicateurs-objectifs.avancement-rythme"
      />
    </div>
  );
};
