import { appLabels } from '@/app/labels/catalog';
import { ColorVariant } from '@tet/design-tokens';
import {
  IndicateurObjectifHorizon,
  IndicateurValeurAnnee,
  TENDANCE_FENETRE_ANNEES,
  TendanceObjectif,
} from '@tet/domain/plans';
import { Badge, Tooltip } from '@tet/ui';
import { cn } from '@tet/ui/utils/cn';
import { formatPourcentage } from './indicateur-objectif.format';

// la place de l'année de départ et de celle de l'objectif, de part et d'autre
// du libellé « aujourd'hui »
const LARGEUR_DEPART = '32px';
const LARGEUR_OBJECTIF = '58px';

/**
 * Suit le repère de la jauge sans recouvrir les années aux deux bouts. Dans un
 * `translateX`, `cqw` mesure la jauge et `%` le libellé lui-même.
 */
const getAujourdhuiTransform = (chemin: number) => {
  const position = chemin * 100;
  return `translateX(clamp(${LARGEUR_DEPART}, ${position}cqw - ${position}%, 100cqw - 100% - ${LARGEUR_OBJECTIF}))`;
};

const HACHURES =
  'repeating-linear-gradient(135deg, currentColor 0 3px, transparent 3px 6px)';

const getBadge = (
  tendance: TendanceObjectif | null
): { variant: ColorVariant; libelle: string } => {
  if (!tendance) {
    return {
      variant: 'grey',
      libelle: appLabels.indicateursObjectifsTendanceIndisponible,
    };
  }
  const { etat, cible, part } = tendance;
  switch (etat) {
    case 'atteint':
      return {
        variant: 'success',
        libelle: appLabels.indicateursObjectifsAtteint,
      };
    case 'en-bonne-voie':
      return {
        variant: 'success',
        libelle: appLabels.indicateursObjectifsTendanceBonneVoie(cible.annee),
      };
    case 'eloigne':
      return {
        variant: 'error',
        libelle: appLabels.indicateursObjectifsTendanceEloigne,
      };
    default:
      return {
        variant: 'warning',
        libelle: appLabels.indicateursObjectifsTendanceInsuffisante(
          formatPourcentage(part),
          cible.annee
        ),
      };
  }
};

// « logements/an » ne se dit pas « logements/an/an », ni « % » « %/an »
const formatRythme = (
  rythme: number,
  unite: string,
  precision: number,
  formatNombre: (valeur: number) => string
) => {
  const signe = rythme > 0 ? '+' : rythme < 0 ? '−' : '';
  const valeur = Math.abs(rythme);
  // arrondi à la précision de l'indicateur, un rythme faible s'écrirait « +0 »
  const nombre =
    valeur > 0 && Math.round(valeur * 10 ** precision) === 0
      ? valeur.toLocaleString('fr-FR', { maximumSignificantDigits: 1 })
      : formatNombre(valeur);
  const uniteAnnuelle =
    unite === '%'
      ? appLabels.indicateursObjectifsTendancePoint
      : unite.replace(/\s*\/\s*an$/, '');
  return `${signe}${nombre} ${uniteAnnuelle}`.trim();
};

/**
 * Où mène le rythme récent : la part du chemin déjà faite en plein, celle que
 * ce rythme ajouterait d'ici l'échéance en hachures, et un verdict. Sans
 * tendance calculable, il reste le chemin parcouru et la raison.
 */
export const IndicateurObjectifTendance = ({
  depart,
  cible,
  chemin,
  tendance,
  unite,
  precision,
  formatNombre,
}: {
  depart: IndicateurValeurAnnee;
  cible: IndicateurObjectifHorizon;
  /** Part du chemin déjà parcourue, de 0 à 1 */
  chemin: number;
  tendance: TendanceObjectif | null;
  unite: string;
  /** Nombre de décimales de l'indicateur */
  precision: number;
  formatNombre: (valeur: number) => string;
}) => {
  const badge = getBadge(tendance);
  const projete = Math.max(chemin, tendance?.part ?? 0);
  const lignes = [
    {
      libelle: appLabels.indicateursObjectifsInfobulleFait(
        formatPourcentage(chemin)
      ),
      pastille: 'bg-primary-9',
      isVisible: true,
    },
    {
      libelle: appLabels.indicateursObjectifsInfobulleProjete(
        cible.annee,
        formatPourcentage(projete - chemin)
      ),
      pastille: 'bg-primary-6',
      isVisible: projete > chemin,
    },
    {
      libelle: appLabels.indicateursObjectifsInfobulleRestant(
        cible.annee,
        formatPourcentage(1 - projete)
      ),
      pastille: 'bg-primary-3',
      isVisible: projete < 1,
    },
  ].filter(({ isVisible }) => isVisible);
  const repere = `${chemin * 100}%`;

  return (
    <div
      className="flex flex-col gap-2 px-3 py-2.5 rounded-md border border-primary-3 bg-primary-0"
      data-test="plans.suivi.indicateurs-objectifs.tendance"
    >
      <div className="flex flex-col gap-1">
        <Tooltip
          openingDelay={0}
          label={
            <div
              className="flex flex-col gap-1 text-xs"
              data-test="plans.suivi.indicateurs-objectifs.tendance-infobulle"
            >
              {lignes.map(({ libelle, pastille }) => (
                <span
                  key={libelle}
                  className="flex items-center gap-2 text-primary-9"
                >
                  <span
                    className={cn('size-2.5 shrink-0 rounded-sm', pastille)}
                    aria-hidden
                  />
                  {libelle}
                </span>
              ))}
              {tendance && (
                <span className="max-w-64 pt-1 text-grey-8 whitespace-normal">
                  {appLabels.indicateursObjectifsTendanceFormule(
                    TENDANCE_FENETRE_ANNEES
                  )}
                </span>
              )}
            </div>
          }
        >
          <div
            role="progressbar"
            tabIndex={0}
            aria-label={appLabels.indicateursObjectifsAvancement}
            aria-valuenow={Math.round(chemin * 100)}
            aria-valuetext={lignes.map(({ libelle }) => libelle).join(', ')}
            className="relative h-3.5 cursor-help rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary-7"
            data-test="plans.suivi.indicateurs-objectifs.tendance-jauge"
          >
            <div className="absolute inset-x-0 top-0.5 h-2.5 overflow-hidden rounded-full bg-primary-2">
              <div
                className="absolute inset-y-0 left-0 text-primary-6"
                style={{
                  width: `${projete * 100}%`,
                  backgroundImage: HACHURES,
                }}
                data-test="plans.suivi.indicateurs-objectifs.tendance-projete"
              />
              <div
                className="absolute inset-y-0 left-0 rounded-full bg-primary-9"
                style={{ width: repere }}
              />
            </div>
            <div
              className="absolute -top-0.5 h-[18px] -ml-px border-l-2 border-primary-9"
              style={{ left: repere }}
            />
          </div>
        </Tooltip>
        <div
          className="relative h-4 text-[11px] leading-[14px] text-grey-8"
          style={{ containerType: 'inline-size' }}
        >
          <span className="absolute left-0">{depart.annee}</span>
          <span
            className="absolute left-0 whitespace-nowrap font-bold text-grey-9"
            style={{ transform: getAujourdhuiTransform(chemin) }}
          >
            {appLabels.indicateursObjectifsAujourdhuiPart(
              formatPourcentage(chemin)
            )}
          </span>
          <span className="absolute right-0">
            {appLabels.indicateursObjectifsObjectifCourt(cible.annee)}
          </span>
        </div>
      </div>
      <Badge
        title={badge.libelle}
        variant={badge.variant}
        type="solid"
        size="sm"
        uppercase={false}
        trim={false}
        dataTest="plans.suivi.indicateurs-objectifs.tendance-verdict"
      />
      {tendance && tendance.etat !== 'atteint' && (
        <span
          className="text-xs text-grey-8"
          data-test="plans.suivi.indicateurs-objectifs.tendance-detail"
        >
          {appLabels.indicateursObjectifsTendanceDetail(
            tendance.depuis.annee,
            tendance.dernier.annee,
            formatRythme(tendance.rythmeAnnuel, unite, precision, formatNombre)
          )}
        </span>
      )}
    </div>
  );
};
