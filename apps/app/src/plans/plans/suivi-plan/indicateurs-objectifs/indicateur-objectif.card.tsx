import { getIndicateurGroup } from '@/app/app/pages/collectivite/Indicateurs/lists/IndicateurCard/utils';
import { makeCollectiviteIndicateursUrl } from '@/app/app/paths';
import { appLabels } from '@/app/labels/catalog';
import { toLocaleFixed } from '@/app/utils/to-locale-fixed';
import { RouterOutput } from '@tet/api';
import { IndicateurPeriodes } from '@tet/domain/indicateurs';
import {
  computeAvancementObjectif,
  computeCheminParcouru,
  computeEvolutionObjectif,
  computeTendanceObjectif,
  getHorizonParDefaut,
  IndicateursObjectifsLecture,
  pickDepart,
  pickDernier,
  pickObjectifAHorizon,
  trimResultatsAvantDepart,
} from '@tet/domain/plans';
import { Badge, Icon, InfoTooltip } from '@tet/ui';
import { cn } from '@tet/ui/utils/cn';
import Link from 'next/link';
import { ReactNode, useRef } from 'react';
import { IndicateurObjectifMenu } from './indicateur-objectif.menu';
import {
  formatEvolution,
  IndicateurObjectifAvancement,
} from './indicateur-objectif.avancement';
import { IndicateurObjectifSparkline } from './indicateur-objectif.sparkline';
import { IndicateurObjectifTendance } from './indicateur-objectif.tendance';

export type IndicateurObjectif =
  RouterOutput['plans']['suivi']['getIndicateursObjectifs'][number];

const SaisirLink = ({
  href,
  children,
  dataTest = 'plans.suivi.indicateurs-objectifs.saisir',
}: {
  href: string;
  children: string;
  dataTest?: string;
}) => (
  <Link
    href={href}
    className="text-sm text-primary-9 underline bg-none hover:text-primary-8"
    data-test={dataTest}
  >
    {children}
  </Link>
);

export const IndicateurObjectifCard = ({
  collectiviteId,
  indicateur,
  horizon,
  lecture = 'rythme-lineaire',
  canMutateValeurs,
  showSources,
  poignee,
}: {
  collectiviteId: number;
  indicateur: IndicateurObjectif;
  horizon: number;
  /** Comment l'avancement se lit : écart au rythme linéaire, ou tendance */
  lecture?: IndicateursObjectifsLecture;
  canMutateValeurs: boolean;
  /** Les badges de source, seulement pour un plan rattaché à un dépôt PCAET */
  showSources: boolean;
  /** La poignée de réordonnancement, quand le bloc permet de déplacer la carte */
  poignee?: ReactNode;
}) => {
  const {
    titre,
    unite,
    precision,
    periodicite,
    favori,
    resultats,
    objectifs,
    sources,
    departDepot,
    hasTrajectoireSnbc,
  } = indicateur;
  const href = makeCollectiviteIndicateursUrl({
    collectiviteId,
    indicateurView: getIndicateurGroup(indicateur.identifiantReferentiel),
    indicateurId: indicateur.id,
    identifiantReferentiel: indicateur.identifiantReferentiel,
  });

  const cardRef = useRef<HTMLElement>(null);
  const formatNombre = (valeur: number) => toLocaleFixed(valeur, precision);
  const formatValeur = (valeur: number) =>
    `${formatNombre(valeur)} ${unite}`.trim();

  const points = resultats?.points ?? [];
  const dernier = points.at(-1);
  const sourceDernier = dernier?.source;
  const isOpenData = sourceDernier?.type === 'open-data';
  const objectifsAHorizon = objectifs.filter(({ annee }) => annee <= horizon);
  const cible = pickObjectifAHorizon(objectifs, horizon);
  const depart = pickDepart(points, departDepot);
  const anneeCourante = new Date().getFullYear();
  const dernierResultat = pickDernier(points);
  const avancement = computeAvancementObjectif({
    depart,
    dernier: dernierResultat,
    cible,
    anneeCourante,
  });
  const evolutionObjectif = computeEvolutionObjectif(depart, cible);

  // Prolonger quelques années de résultats n'a de sens que jusqu'au prochain
  // horizon ; une échéance passée garde son verdict.
  const horizonTendance = getHorizonParDefaut(anneeCourante);
  const isTendanceLisible =
    lecture === 'tendance' &&
    !!depart &&
    !!dernierResultat &&
    !!cible &&
    cible.annee >= anneeCourante &&
    cible.annee > dernierResultat.annee &&
    cible.annee > depart.annee &&
    depart.annee <= dernierResultat.annee &&
    depart.valeur !== cible.valeur;
  const tendance =
    isTendanceLisible && horizon <= horizonTendance
      ? computeTendanceObjectif({ points, depart, cible })
      : null;

  return (
    <article
      ref={cardRef}
      className="group flex flex-col gap-3 p-4 bg-white border border-grey-3 rounded-lg"
      data-test="plans.suivi.indicateurs-objectifs.carte"
    >
      <div className="flex items-start gap-2">
        {favori && (
          <Icon
            icon="star-fill"
            size="sm"
            className="mt-0.5 text-warning-1 shrink-0"
            title={appLabels.indicateursObjectifsFavori}
          />
        )}
        <Link
          href={href}
          className="text-sm font-bold text-primary-9 bg-none hover:underline"
          data-test="plans.suivi.indicateurs-objectifs.lien-indicateur"
        >
          {titre}
        </Link>
        <div
          className="ml-auto flex shrink-0 items-center gap-1"
          data-html2canvas-ignore
        >
          {poignee}
          <IndicateurObjectifMenu
            indicateurId={indicateur.id}
            titre={titre}
            cardRef={cardRef}
          />
        </div>
      </div>

      {showSources && (
        <div className="flex flex-wrap gap-1">
          {sources.includes('reglementaire') && (
            <Badge
              title={appLabels.indicateursObjectifsSourceReglementaire}
              variant="standard"
              type="outlined"
              size="xs"
              uppercase={false}
              dataTest="plans.suivi.indicateurs-objectifs.source-reglementaire"
            />
          )}
          {sources.includes('plan') && (
            <Badge
              title={appLabels.indicateursObjectifsSourcePlan}
              variant="info"
              type="outlined"
              size="xs"
              uppercase={false}
              dataTest="plans.suivi.indicateurs-objectifs.source-plan"
            />
          )}
        </div>
      )}

      {dernier && (
        <div className="flex flex-wrap items-baseline gap-x-1.5">
          <span
            className={cn(
              'text-2xl font-bold leading-none',
              isOpenData ? 'text-info-1' : 'text-primary-9'
            )}
          >
            {formatNombre(dernier.valeur)}
          </span>
          <span className="text-sm text-primary-9">{unite}</span>
          <span className="text-sm text-grey-8">
            {appLabels.indicateursObjectifsEnPeriode(
              IndicateurPeriodes.format(
                IndicateurPeriodes.containing(periodicite, dernier.dateValeur)
              )
            )}
          </span>
          {sourceDernier?.type === 'depot-pcaet' && (
            <InfoTooltip
              label={appLabels.indicateursObjectifsDepotPcaet}
              ariaLabel={appLabels.indicateursObjectifsDepotPcaet}
            />
          )}
          {sourceDernier?.type === 'open-data' && (
            <InfoTooltip
              label={appLabels.indicateursObjectifsOpenData(
                sourceDernier.libelle
              )}
              ariaLabel={appLabels.indicateursObjectifsOpenData(
                sourceDernier.libelle
              )}
              iconClassName="text-info-1"
            />
          )}
        </div>
      )}

      {points.length ? (
        <IndicateurObjectifSparkline
          resultats={trimResultatsAvantDepart(points, depart)}
          objectifs={objectifsAHorizon}
          cible={cible}
          depart={avancement || evolutionObjectif !== null ? depart : null}
          tendance={
            tendance && tendance.etat !== 'atteint'
              ? { annee: tendance.cible.annee, valeur: tendance.projection }
              : null
          }
          formatValeur={formatNombre}
        />
      ) : (
        <div className="flex flex-col items-center justify-center gap-2 py-6 text-sm text-grey-8 bg-grey-2 rounded">
          <span>{appLabels.indicateursObjectifsAucunResultat}</span>
          {canMutateValeurs && (
            <SaisirLink href={href}>
              {appLabels.indicateursObjectifsSaisirResultat}
            </SaisirLink>
          )}
        </div>
      )}

      {(cible || dernier || hasTrajectoireSnbc) && (
        <div className="flex flex-col gap-2 pt-3 mt-auto text-sm border-t border-grey-3">
          {cible ? (
            <>
              <span className="text-primary-9">
                {appLabels.indicateursObjectifsObjectifAnnee(cible.annee)}{' '}
                <b>{formatValeur(cible.valeur)}</b>
                {depart && evolutionObjectif !== null && (
                  <span className="block text-xs text-grey-8">
                    {appLabels.indicateursObjectifsEvolutionObjectif(
                      formatEvolution(evolutionObjectif),
                      depart.annee
                    )}
                  </span>
                )}
              </span>
              {isTendanceLisible && depart && dernierResultat ? (
                <IndicateurObjectifTendance
                  depart={depart}
                  cible={cible}
                  chemin={computeCheminParcouru(depart, dernierResultat, cible)}
                  tendance={tendance}
                  horizonTendance={
                    horizon > horizonTendance ? horizonTendance : null
                  }
                  unite={unite}
                  formatNombre={formatNombre}
                />
              ) : (
                avancement && (
                  <IndicateurObjectifAvancement
                    avancement={avancement}
                    formatValeur={formatValeur}
                  />
                )
              )}
            </>
          ) : (
            <div className="flex flex-wrap gap-x-4 gap-y-1">
              {canMutateValeurs ? (
                <SaisirLink href={href}>
                  {appLabels.indicateursObjectifsSaisirObjectif}
                </SaisirLink>
              ) : (
                <span className="text-grey-8">
                  {appLabels.indicateursObjectifsSansObjectif(horizon)}
                </span>
              )}
              {hasTrajectoireSnbc && (
                <SaisirLink
                  href={href}
                  dataTest="plans.suivi.indicateurs-objectifs.comparer-snbc"
                >
                  {appLabels.indicateursObjectifsComparerSnbc}
                </SaisirLink>
              )}
            </div>
          )}
        </div>
      )}
    </article>
  );
};
