'use client';

import { isPlanNavigable, type PlanStatus } from '@tet/domain/plans';
import { Accordion, Button, cn, EmptyCard, Icon } from '@tet/ui';
import type { ComponentProps, ReactNode } from 'react';
import { viewsLabels } from '../../labels/catalog';

/**
 * Un plan et son contenu aplati. Les deux routes qui l'exposent — le dossier
 * d'instruction et le rappel de la déposante — partagent le même schéma côté
 * serveur : ce type en tient lieu pour les deux.
 */
type FicheContenu = { id: number; titre: string | null };

type AxeContenu<F extends FicheContenu> = {
  id: number;
  nom: string | null;
  depth: number;
  fiches: F[];
};

export type PlanContenuAffiche<F extends FicheContenu = FicheContenu> = {
  id: number;
  nom: string | null;
  status: PlanStatus;
  nbFiches: number;
  fiches: F[];
  axes: AxeContenu<F>[];
};

type Fiche = PlanContenuAffiche['fiches'][number];

export type RenderFiches<F extends FicheContenu> = (
  fiches: F[],
  plan: PlanContenuAffiche<F>
) => ReactNode;

type AffichageContenu<F extends FicheContenu> = {
  renderFiches?: RenderFiches<F>;
  axesRepliables?: boolean;
  dataTestPrefix: string;
};

type AxeNoeud<F extends FicheContenu> = AxeContenu<F> & {
  enfants: AxeNoeud<F>[];
};

const toArbreDesAxes = <F extends FicheContenu>(
  axes: AxeContenu<F>[]
): AxeNoeud<F>[] => {
  const racines: AxeNoeud<F>[] = [];
  const parents: AxeNoeud<F>[] = [];
  for (const axe of axes) {
    const noeud: AxeNoeud<F> = { ...axe, enfants: [] };
    while (
      parents.length > 0 &&
      parents[parents.length - 1].depth >= axe.depth
    ) {
      parents.pop();
    }
    (parents[parents.length - 1]?.enfants ?? racines).push(noeud);
    parents.push(noeud);
  }
  return racines;
};

/**
 * Indentation d'un axe selon sa profondeur. Plafonnée : au-delà de trois
 * niveaux, décaler encore rendrait les titres illisibles sur la colonne étroite
 * du dossier, alors que la hiérarchie se lit déjà.
 */
const AXE_INDENT = ['pl-0', 'pl-4', 'pl-8', 'pl-12'] as const;
const indentOf = (depth: number) =>
  AXE_INDENT[Math.min(depth, AXE_INDENT.length) - 1] ?? AXE_INDENT[0];

const AxeVide = () => (
  <p className="m-0 text-sm italic text-grey-6">
    {viewsLabels.demarchePlanContenuAxeVide}
  </p>
);

const FicheList = ({ fiches }: { fiches: Fiche[] }) =>
  fiches.length === 0 ? (
    <AxeVide />
  ) : (
    <ul className="m-0 flex list-none flex-col gap-1 p-0">
      {fiches.map((fiche) => (
        <li
          key={fiche.id}
          className="flex items-start gap-2 text-sm text-grey-9"
        >
          <Icon
            icon="file-text-line"
            size="sm"
            className="mt-0.5 shrink-0 text-primary-7"
          />
          {/* Pas de lien : l'écran est un rappel, et côté instructeur la fiche
              appartient à la déposante — le lien mènerait à un refus. */}
          <span>
            {fiche.titre || viewsLabels.demarchePlanContenuFicheSansTitre}
          </span>
        </li>
      ))}
    </ul>
  );

const FichesDuPlan = <F extends FicheContenu>({
  fiches,
  plan,
  renderFiches,
}: {
  fiches: F[];
  plan: PlanContenuAffiche<F>;
  renderFiches?: RenderFiches<F>;
}) =>
  renderFiches === undefined || fiches.length === 0 ? (
    <FicheList fiches={fiches} />
  ) : (
    renderFiches(fiches, plan)
  );

const AxeRepliable = <F extends FicheContenu>({
  axe,
  plan,
  renderFiches,
  dataTestPrefix,
}: {
  axe: AxeNoeud<F>;
  plan: PlanContenuAffiche<F>;
  renderFiches?: RenderFiches<F>;
  dataTestPrefix: string;
}) => {
  const estRacine = axe.depth <= 1;
  return (
    <Accordion
      dataTest={`${dataTestPrefix}.axe-${axe.id}`}
      initialState
      title={axe.nom || viewsLabels.demarchePlanContenuAxeSansNom}
      containerClassname={
        estRacine ? 'rounded-lg border border-grey-3 bg-white' : 'border-0'
      }
      headerClassname={
        estRacine
          ? 'px-5 text-lg text-primary-10'
          : 'py-2 text-base text-grey-8'
      }
      content={
        <div
          className={cn(
            'flex flex-col gap-3',
            estRacine ? 'pb-5 pl-12 pr-5' : 'pb-2 pl-7'
          )}
        >
          {axe.fiches.length === 0 && axe.enfants.length === 0 && <AxeVide />}
          {axe.fiches.length > 0 && (
            <FichesDuPlan
              fiches={axe.fiches}
              plan={plan}
              renderFiches={renderFiches}
            />
          )}
          {axe.enfants.map((enfant) => (
            <AxeRepliable
              key={enfant.id}
              axe={enfant}
              plan={plan}
              renderFiches={renderFiches}
              dataTestPrefix={dataTestPrefix}
            />
          ))}
        </div>
      }
    />
  );
};

/**
 * `className` porte les marges : elles n'appartiennent pas au contenu mais à ce
 * qui l'encadre — l'intérieur d'un accordéon, ou rien du tout quand le plan
 * s'affiche à nu.
 */
const PlanContenu = <F extends FicheContenu>({
  plan,
  className,
  renderFiches,
  axesRepliables,
  dataTestPrefix,
}: {
  plan: PlanContenuAffiche<F>;
  className?: string;
} & AffichageContenu<F>) => {
  if (plan.fiches.length === 0 && plan.axes.length === 0) {
    return (
      <p className={cn('m-0 text-sm italic text-grey-6', className)}>
        {viewsLabels.demarchePlanContenuPlanVide}
      </p>
    );
  }

  return (
    <div className={cn('flex flex-col gap-4', className)}>
      {/* Fiches rattachées au plan sans passer par un axe. */}
      {plan.fiches.length > 0 && (
        <FichesDuPlan
          fiches={plan.fiches}
          plan={plan}
          renderFiches={renderFiches}
        />
      )}

      {axesRepliables &&
        toArbreDesAxes(plan.axes).map((axe) => (
          <AxeRepliable
            key={axe.id}
            axe={axe}
            plan={plan}
            renderFiches={renderFiches}
            dataTestPrefix={dataTestPrefix}
          />
        ))}

      {!axesRepliables &&
        plan.axes.map((axe) => (
          <div key={axe.id} className={indentOf(axe.depth)}>
            <p className="mb-1 text-sm font-medium text-primary-9">
              {axe.nom || viewsLabels.demarchePlanContenuAxeSansNom}
            </p>
            <FichesDuPlan
              fiches={axe.fiches}
              plan={plan}
              renderFiches={renderFiches}
            />
          </div>
        ))}
    </div>
  );
};

/**
 * Nom du plan suivi de son décompte, sur une seule ligne.
 *
 * Volontairement dans le titre et non dans le `subtitle` de l'accordéon :
 * celui-ci se rendrait sur une seconde ligne, et la flèche — centrée sur
 * l'en-tête — ne serait plus alignée avec le nom.
 */
const titreDuPlan = <F extends FicheContenu>(plan: PlanContenuAffiche<F>) =>
  viewsLabels.demarchePlanContenuPlanTitre({
    nom: plan.nom || viewsLabels.demarchePlanContenuPlanSansNom,
    actions: viewsLabels.demarcheProgrammeNombreActions({
      count: plan.nbFiches,
    }),
  });

/**
 * Lien vers le plan lui-même, quand la collectivité qui le porte est connue.
 *
 * Nouvel onglet : sur l'écran d'instruction le plan appartient à la déposante,
 * et y naviguer sortirait l'instructeur du dossier qu'il est en train de lire.
 */
const LienPlan = <F extends FicheContenu>({
  getPlanHref,
  plan,
  dataTest,
}: {
  getPlanHref: (plan: PlanContenuAffiche<F>) => string;
  plan: PlanContenuAffiche<F>;
  dataTest: string;
}) => (
  <Button
    variant="outlined"
    size="xs"
    external
    href={isPlanNavigable(plan) ? getPlanHref(plan) : undefined}
    disabled={!isPlanNavigable(plan)}
    dataTest={dataTest}
  >
    {viewsLabels.demarchePlanContenuPlanLien}
  </Button>
);

/** Encadrement d'un plan dans l'accordéon, quand il y en a plusieurs. */
const CARTE_PLAN = 'rounded-lg border border-grey-3 bg-white';

/**
 * Le programme d'actions d'une démarche, en lecture seule.
 *
 * Les actions ne sont pas cliquables : elles appartiennent à la déposante, et
 * côté instructeur le lien mènerait à un écran qui le refuserait. Le plan, lui,
 * s'ouvre par un lien quand `getPlanHref` est fourni.
 */
export const PlansContenu = <F extends FicheContenu = FicheContenu>({
  plans,
  emptyTitle,
  dataTestPrefix,
  emptyPicto,
  getPlanHref,
  renderFiches,
  axesRepliables = false,
}: {
  plans: PlanContenuAffiche<F>[];
  emptyTitle: string;
  dataTestPrefix: string;
  emptyPicto?: ComponentProps<typeof EmptyCard>['picto'];
  getPlanHref?: (plan: PlanContenuAffiche<F>) => string;
  renderFiches?: RenderFiches<F>;
  axesRepliables?: boolean;
}) => {
  const affichage: AffichageContenu<F> = {
    renderFiches,
    axesRepliables,
    dataTestPrefix,
  };

  if (plans.length === 0) {
    return <EmptyCard picto={emptyPicto} title={emptyTitle} />;
  }

  // Un seul plan — le cas courant : le contenu s'affiche à nu, sans carte ni
  // accordéon. Rien à replier ni à choisir, il n'y a pas de chrome à justifier.
  const [premierPlan] = plans;

  if (plans.length === 1) {
    return (
      <div
        className="flex flex-col gap-2"
        data-test={`${dataTestPrefix}.plans`}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p
            className="m-0 text-base font-bold text-primary-9"
            data-test={`${dataTestPrefix}.plan-${premierPlan.id}`}
          >
            {titreDuPlan(premierPlan)}
          </p>
          {getPlanHref !== undefined && (
            <LienPlan
              getPlanHref={getPlanHref}
              plan={premierPlan}
              dataTest={`${dataTestPrefix}.plan-${premierPlan.id}.lien`}
            />
          )}
        </div>
        <PlanContenu plan={premierPlan} {...affichage} />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3" data-test={`${dataTestPrefix}.plans`}>
      {plans.map((plan, index) => (
        <Accordion
          key={plan.id}
          dataTest={`${dataTestPrefix}.plan-${plan.id}`}
          // Le premier est déplié : c'est celui qu'on vient lire, et un
          // accordéon entièrement replié n'apprend rien.
          initialState={index === 0}
          title={titreDuPlan(plan)}
          content={
            <PlanContenu plan={plan} className="px-8 pb-6" {...affichage} />
          }
          containerClassname={CARTE_PLAN}
          // La flèche collait au bord de la carte : l'en-tête n'avait que des
          // marges verticales.
          headerClassname="px-6"
          additionalRightHeaderContent={
            getPlanHref !== undefined && (
              <LienPlan
                getPlanHref={getPlanHref}
                plan={plan}
                dataTest={`${dataTestPrefix}.plan-${plan.id}.lien`}
              />
            )
          }
        />
      ))}
    </div>
  );
};
