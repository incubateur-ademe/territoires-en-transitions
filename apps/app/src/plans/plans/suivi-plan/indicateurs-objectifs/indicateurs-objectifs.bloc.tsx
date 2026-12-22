'use client';

import {
  RiArrowDownSLine,
  RiArrowUpSLine,
  RiLoader4Line,
} from '@remixicon/react';
import {
  getPersonneStringId,
  isMembre,
} from '@/app/collectivites/tags/personnes.utils';
import { usePersonneListe } from '@/app/collectivites/tags/use-list-personnes';
import { useListServices } from '@/app/collectivites/tags/use-list-services';
import { appLabels } from '@/app/labels/catalog';
import { useGetThematiqueOptions } from '@/app/shared/thematiques/use-get-thematique-and-sous-thematique-options';
import { useCurrentCollectivite } from '@tet/api/collectivites';
import { useUser } from '@tet/api/users';
import {
  ANCIENNETE_MAX_DERNIER_RESULTAT,
  filterByRaccourcis,
  getHorizonParDefaut,
  INDICATEURS_OBJECTIFS_HORIZONS,
  INDICATEURS_OBJECTIFS_RACCOURCIS,
  IndicateursObjectifsRaccourci,
  PlanNode,
} from '@tet/domain/plans';
import { DatavizPicto } from '@/app/plans/fiches/show-fiche/content/indicateurs/empty-view/dataviz-picto';
import {
  Alert,
  Button,
  ButtonGroup,
  EmptyCard,
  Icon,
  SearchCombobox,
} from '@tet/ui';
import {
  parseAsArrayOf,
  parseAsNumberLiteral,
  parseAsStringLiteral,
  useQueryState,
} from 'nuqs';
import {
  closestCenter,
  DndContext,
  type DragEndEvent,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import {
  arrayMove,
  rectSortingStrategy,
  SortableContext,
  sortableKeyboardCoordinates,
} from '@dnd-kit/sortable';
import { useMemo, useRef, useState } from 'react';
import { useUpdateIndicateursObjectifsOrdre } from '../data/use-update-indicateurs-objectifs-ordre';
import { useExportIndicateursObjectifs } from '../data/use-export-indicateurs-objectifs';
import { useGetIndicateursObjectifs } from '../data/use-get-indicateurs-objectifs';
import { ExportBlocButton } from '../export-bloc.button';
import { SuiviPlanBloc } from '../suivi-plan.bloc';
import {
  SuiviPlanExtraBadgeCategory,
  SuiviPlanFilterBadges,
} from '../suivi-plan-filter-badges';
import { SuiviPlanFiltersButton } from '../suivi-plan-filters.button';
import { useSuiviPlanBlocFilters } from '../use-suivi-plan-bloc-filters';
import { IndicateurObjectifCard } from './indicateur-objectif.card';
import { IndicateurObjectifSortable } from './indicateur-objectif.sortable';
import { IndicateursObjectifsAvis } from './indicateurs-objectifs.avis';
import {
  buildSearchSuggestions,
  filterIndicateursObjectifs,
  FILTRE_PREFIXES,
  INDICATEURS_OBJECTIFS_FILTRES_SOURCE,
  IndicateursObjectifsFiltreSource,
  parseSuggestionFiltre,
  RaccourciCherchable,
} from './search-indicateurs-objectifs';
import {
  AVIS_QUESTION_IDS,
  AVIS_SURVEY,
  useIndicateursObjectifsAvis,
} from './use-indicateurs-objectifs-avis';

const NB_INDICATEURS_VISIBLES = 6;

const FILTRE_SOURCE_LABELS: Record<IndicateursObjectifsFiltreSource, string> = {
  tous: appLabels.indicateursObjectifsAfficherTous,
  reglementaires: appLabels.indicateursObjectifsAfficherReglementaires,
  plan: appLabels.indicateursObjectifsAfficherPlan,
};

const uniques = (values: number[]) => [...new Set(values)];

/** « Liés à mes actions » pose le filtre de personne pilote des fiches. */
const RACCOURCI_MES_ACTIONS = 'mes-actions';

const getRaccourciLabels = (
  anneeCourante: number
): Record<
  IndicateursObjectifsRaccourci | typeof RACCOURCI_MES_ACTIONS,
  Omit<RaccourciCherchable, 'id'>
> => ({
  'en-retard': {
    nom: appLabels.indicateursObjectifsRaccourciEnRetard,
    description: appLabels.indicateursObjectifsRaccourciEnRetardDescription,
  },
  'mes-indicateurs': {
    nom: appLabels.indicateursObjectifsRaccourciMesIndicateurs,
    description:
      appLabels.indicateursObjectifsRaccourciMesIndicateursDescription,
  },
  [RACCOURCI_MES_ACTIONS]: {
    nom: appLabels.indicateursObjectifsRaccourciMesActions,
    description: appLabels.indicateursObjectifsRaccourciMesActionsDescription,
  },
  'objectif-atteint': {
    nom: appLabels.indicateursObjectifsRaccourciObjectifAtteint,
    description:
      appLabels.indicateursObjectifsRaccourciObjectifAtteintDescription,
  },
  'a-mettre-a-jour': {
    nom: appLabels.indicateursObjectifsRaccourciAMettreAJour,
    // le premier millésime qui suffit à ne plus être « à mettre à jour »
    description: appLabels.indicateursObjectifsRaccourciAMettreAJourDescription(
      anneeCourante - ANCIENNETE_MAX_DERNIER_RESULTAT
    ),
  },
  'sans-objectif': {
    nom: appLabels.indicateursObjectifsRaccourciSansObjectif,
    description: appLabels.indicateursObjectifsRaccourciSansObjectifDescription,
  },
  favoris: {
    nom: appLabels.indicateursObjectifsRaccourciFavoris,
    description: appLabels.indicateursObjectifsRaccourciFavorisDescription,
  },
});

const isRaccourci = (valeur: string): valeur is IndicateursObjectifsRaccourci =>
  (INDICATEURS_OBJECTIFS_RACCOURCIS as readonly string[]).includes(valeur);

export const IndicateursObjectifsBloc = ({
  collectiviteId,
  planId,
  axes,
}: {
  collectiviteId: number;
  planId: number;
  axes: PlanNode[];
}) => {
  const filters = useSuiviPlanBlocFilters('indicateursObjectifsFiltres');
  const {
    data: indicateurs,
    isError,
    isPlaceholderData,
  } = useGetIndicateursObjectifs({
    planId,
    ...filters.queryInput,
  });
  // la présence des réglementaires se lit sans filtre : un filtre ne doit pas
  // faire disparaître le contrôle « Afficher » ni réinitialiser sa source
  const { data: indicateursSansFiltre } = useGetIndicateursObjectifs({
    planId,
  });
  const { data: personnes } = usePersonneListe();
  const { data: services } = useListServices();
  const { thematiqueListe } = useGetThematiqueOptions();
  const { hasCollectivitePermission } = useCurrentCollectivite();
  const user = useUser();
  // les raccourcis personnels n'ont de sens que pour un membre
  const isMembreCourant = (personnes ?? []).some(
    (personne) => isMembre(personne) && personne.userId === user.id
  );
  const canMutateValeurs = hasCollectivitePermission(
    'indicateurs.valeurs.mutate'
  );

  // la même année pour la description « À mettre à jour » et pour le filtre
  const anneeCourante = new Date().getFullYear();

  const [horizon, setHorizon] = useQueryState(
    'indicateursHorizon',
    parseAsNumberLiteral(INDICATEURS_OBJECTIFS_HORIZONS).withDefault(
      getHorizonParDefaut(anneeCourante)
    )
  );
  const [source, setSource] = useQueryState(
    'indicateursSource',
    parseAsStringLiteral(INDICATEURS_OBJECTIFS_FILTRES_SOURCE).withDefault(
      'tous'
    )
  );
  const [recherche, setRecherche] = useState('');
  const [selectionIds, setSelectionIds] = useState<number[]>([]);
  const [raccourcis, setRaccourcis] = useQueryState(
    'indicateursRaccourcis',
    parseAsArrayOf(
      parseAsStringLiteral(INDICATEURS_OBJECTIFS_RACCOURCIS)
    ).withDefault([])
  );
  const [isAllVisible, setIsAllVisible] = useState(false);
  const blocRef = useRef<HTMLElement>(null);
  const { mutate: exportExcel, isPending: isExportingExcel } =
    useExportIndicateursObjectifs();
  const { mutate: updateOrdre, isPending: isOrdreEnregistrement } =
    useUpdateIndicateursObjectifsOrdre();
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    })
  );

  const raccourciLabels = useMemo(
    () => getRaccourciLabels(anneeCourante),
    [anneeCourante]
  );

  const raccourcisProposes = useMemo(
    (): RaccourciCherchable[] =>
      (
        [
          'en-retard',
          ...(isMembreCourant
            ? (['mes-indicateurs', RACCOURCI_MES_ACTIONS] as const)
            : []),
          'objectif-atteint',
          'a-mettre-a-jour',
          'sans-objectif',
          'favoris',
        ] as const
      ).map((id) => ({ id, ...raccourciLabels[id] })),
    [isMembreCourant, raccourciLabels]
  );

  const getSuggestions = useMemo(
    () =>
      indicateurs
        ? buildSearchSuggestions({
            raccourcis: raccourcisProposes,
            indicateurs,
            axes,
            pilotes: (personnes ?? []).filter(isMembre).map((personne) => ({
              id: getPersonneStringId(personne),
              nom: personne.nom,
            })),
            services: (services ?? []).map(({ id, nom }) => ({
              id: String(id),
              nom,
            })),
            thematiques: thematiqueListe.map(({ id, nom }) => ({
              id: String(id),
              nom,
            })),
          })
        : undefined,
    [
      indicateurs,
      raccourcisProposes,
      axes,
      personnes,
      services,
      thematiqueListe,
    ]
  );
  // badges et filtre de source n'ont de sens que pour un plan du dépôt PCAET
  const hasReglementaires =
    indicateursSansFiltre?.some(({ sources }) =>
      sources.includes('reglementaire')
    ) ?? false;
  const filtres = indicateurs
    ? filterByRaccourcis(
        filterIndicateursObjectifs(indicateurs, {
          recherche,
          selectionIds,
          source: hasReglementaires ? source : 'tous',
        }),
        raccourcis,
        {
          userId: user.id,
          horizon,
          anneeCourante,
        }
      )
    : [];
  const visibles = isAllVisible
    ? filtres
    : filtres.slice(0, NB_INDICATEURS_VISIBLES);
  const nbMasques = filtres.length - NB_INDICATEURS_VISIBLES;
  const avis = useIndicateursObjectifsAvis();

  // la recherche, les raccourcis et les indicateurs choisis s'affichent en
  // badges, avec les filtres du bloc, sous le champ
  // « Liés à mes actions » n'a pas de badge à lui : il pose le filtre pilote
  const badgesRecherche: SuiviPlanExtraBadgeCategory[] = [
    {
      key: 'recherche',
      title: appLabels.recherche,
      options: recherche.trim()
        ? [{ value: recherche, label: recherche.trim() }]
        : [],
      onChange: (values) => setRecherche(values[0] ?? ''),
    },
    {
      key: 'raccourcis',
      title: appLabels.indicateursObjectifsRaccourcis,
      options: raccourcis.map((raccourci) => ({
        value: raccourci,
        label: raccourciLabels[raccourci].nom,
      })),
      onChange: (values) => setRaccourcis(values.filter(isRaccourci)),
    },
    {
      key: 'indicateurs',
      title: appLabels.indicateursObjectifsRechercheGroupe,
      options: selectionIds.map((id) => ({
        value: String(id),
        // un filtre peut exclure la carte choisie : son titre se lit sans filtre
        label:
          (indicateursSansFiltre ?? indicateurs)?.find(
            (indicateur) => indicateur.id === id
          )?.titre ?? '',
      })),
      onChange: (values) => setSelectionIds(values.map(Number)),
    },
  ];
  const toggleSelection = (id: number) =>
    setSelectionIds((ids) =>
      ids.includes(id) ? ids.filter((i) => i !== id) : [...ids, id]
    );

  // on ne réordonne que la liste entière : un filtre, une recherche ou une
  // source partielle n'en montrerait qu'un sous-ensemble
  // un réordonnancement à la fois : le suivant part de l'ordre enregistré
  // pendant un rechargement, la liste affichée est encore l'ancienne (filtrée)
  const canReorder =
    hasCollectivitePermission('plans.mutate') &&
    !isOrdreEnregistrement &&
    !isPlaceholderData &&
    filters.filtersCount === 0 &&
    recherche === '' &&
    selectionIds.length === 0 &&
    raccourcis.length === 0 &&
    (!hasReglementaires || source === 'tous');

  // les cartes masquées par « voir plus » doivent pouvoir servir de cible
  const onDragStart = () => setIsAllVisible(true);

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!indicateurs || !over || active.id === over.id) {
      return;
    }
    const ids = indicateurs.map(({ id }) => id);
    const nouvelOrdre = arrayMove(
      ids,
      ids.indexOf(Number(active.id)),
      ids.indexOf(Number(over.id))
    );
    updateOrdre({ planId, indicateurIds: nouvelOrdre });
  };

  // un critère cherché pose ou retire le filtre correspondant du bloc
  const toggleFiltre = (id: string, pose: boolean) => {
    const filtre = parseSuggestionFiltre(id);
    if (!filtre) {
      return;
    }
    const { prefixe, valeur } = filtre;
    const ajoute = <T,>(values: T[], value: T) =>
      pose
        ? (uniques([...values, value] as never[]) as T[])
        : values.filter((item) => item !== value);
    if (prefixe === FILTRE_PREFIXES.raccourci) {
      if (valeur === RACCOURCI_MES_ACTIONS) {
        filters.setFormFilters({
          ...filters.formFilters,
          pilotes: ajoute(filters.formFilters.pilotes ?? [], user.id),
        });
      } else if (isRaccourci(valeur)) {
        setRaccourcis((actuels) =>
          pose
            ? [...new Set([...actuels, valeur])]
            : actuels.filter((r) => r !== valeur)
        );
      }
      setIsAllVisible(false);
    } else if (prefixe === FILTRE_PREFIXES.axe) {
      filters.setAxeIds(ajoute(filters.axeIds, Number(valeur)));
    } else if (prefixe === FILTRE_PREFIXES.service) {
      filters.setServicePiloteIds(
        ajoute(filters.servicePiloteIds, Number(valeur))
      );
    } else if (prefixe === FILTRE_PREFIXES.thematique) {
      filters.setThematiqueIds(ajoute(filters.thematiqueIds, Number(valeur)));
    } else if (prefixe === FILTRE_PREFIXES.pilote) {
      filters.setFormFilters({
        ...filters.formFilters,
        pilotes: ajoute(filters.formFilters.pilotes ?? [], valeur),
      });
    }
    setRecherche('');
  };

  const isFiltreSelected = (id: string) => {
    const filtre = parseSuggestionFiltre(id);
    if (filtre?.prefixe !== FILTRE_PREFIXES.raccourci) {
      return selectionIds.includes(Number(id));
    }
    return filtre.valeur === RACCOURCI_MES_ACTIONS
      ? (filters.formFilters.pilotes ?? []).includes(user.id)
      : raccourcis.some((raccourci) => raccourci === filtre.valeur);
  };

  return (
    <SuiviPlanBloc
      titre={appLabels.indicateursObjectifsTitre}
      dataTest="plans.suivi.indicateurs-objectifs"
      ref={blocRef}
      actions={
        <>
          <div className="flex items-center gap-2 text-sm text-grey-8">
            {appLabels.indicateursObjectifsHorizon}
            <ButtonGroup
              size="sm"
              label={appLabels.indicateursObjectifsHorizon}
              activeButtonId={String(horizon)}
              buttons={INDICATEURS_OBJECTIFS_HORIZONS.map((annee) => ({
                id: String(annee),
                children: String(annee),
                onClick: () => setHorizon(annee),
                'data-test': `plans.suivi.indicateurs-objectifs.horizon-${annee}`,
              }))}
            />
          </div>
          <SuiviPlanFiltersButton
            filters={filters}
            axes={axes}
            withServicesPilotes
            dataTest="plans.suivi.indicateurs-objectifs.filtres"
          />
          <ExportBlocButton
            blocRef={blocRef}
            fileName={appLabels.indicateursObjectifsTitre}
            onExportExcel={() =>
              exportExcel({
                ...filters.queryInput,
                planId,
                horizon,
                source: hasReglementaires ? source : 'tous',
              })
            }
            isExportingExcel={isExportingExcel}
            dataTest="plans.suivi.indicateurs-objectifs.exporter"
          />
        </>
      }
    >
      {isError ? (
        <Alert
          state="error"
          title={appLabels.indicateursObjectifsErreurChargement}
        />
      ) : indicateursSansFiltre?.length === 0 ? (
        // sans indicateur dans le plan, la recherche n'a rien à chercher
        <EmptyCard
          size="xs"
          variant="transparent"
          picto={(props) => <DatavizPicto {...props} />}
          title={appLabels.indicateursObjectifsVideTitre}
          subTitle={appLabels.indicateursObjectifsVideDescription}
          dataTest="plans.suivi.indicateurs-objectifs.vide"
        />
      ) : (
        <div className="flex flex-col gap-4">
          {/* la recherche reste en place pendant qu'un filtre recharge la liste
              et quand il n'en garde rien : les deux se cumulent */}
          <div className="flex flex-col gap-3" data-html2canvas-ignore>
            <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
              {hasReglementaires && (
                <ButtonGroup
                  size="xs"
                  label={appLabels.indicateursObjectifsAfficher}
                  activeButtonId={source}
                  buttons={INDICATEURS_OBJECTIFS_FILTRES_SOURCE.map(
                    (filtre) => ({
                      id: filtre,
                      children: FILTRE_SOURCE_LABELS[filtre],
                      onClick: () => {
                        setSource(filtre);
                        setIsAllVisible(false);
                      },
                      'data-test': `plans.suivi.indicateurs-objectifs.afficher-${filtre}`,
                    })
                  )}
                />
              )}
              <SearchCombobox
                label={appLabels.indicateursObjectifsRechercheLabel}
                placeholder={appLabels.indicateursObjectifsRecherche}
                value={recherche}
                onSearch={(value) => {
                  setRecherche(value);
                  setIsAllVisible(false);
                }}
                debounce={200}
                getSuggestions={getSuggestions}
                isOptionSelected={(option) => isFiltreSelected(option.id)}
                minQueryLength={0}
                onSelectOption={(option) =>
                  parseSuggestionFiltre(option.id)
                    ? toggleFiltre(option.id, true)
                    : toggleSelection(Number(option.id))
                }
                onDeselectOption={(option) =>
                  parseSuggestionFiltre(option.id)
                    ? toggleFiltre(option.id, false)
                    : toggleSelection(Number(option.id))
                }
                fieldClassName="w-full sm:w-[28rem]"
                data-test="plans.suivi.indicateurs-objectifs.recherche"
              />
            </div>
            <SuiviPlanFilterBadges
              filters={filters}
              axes={axes}
              extraCategories={badgesRecherche}
            />
          </div>

          {indicateurs === undefined ? (
            <div className="flex justify-center p-12">
              <Icon
                icon={<RiLoader4Line />}
                className="animate-spin text-grey-6"
              />
            </div>
          ) : filtres.length === 0 ? (
            <p className="mb-0 text-sm text-grey-8">
              {appLabels.indicateursObjectifsAucunRecherche}
            </p>
          ) : (
            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragStart={onDragStart}
              onDragEnd={onDragEnd}
            >
              <SortableContext
                items={visibles.map(({ id }) => id)}
                strategy={rectSortingStrategy}
              >
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
                  {visibles.map((indicateur) => (
                    <IndicateurObjectifSortable
                      key={indicateur.id}
                      id={indicateur.id}
                      isEnabled={canReorder}
                      renderCard={(poignee) => (
                        <IndicateurObjectifCard
                          collectiviteId={collectiviteId}
                          indicateur={indicateur}
                          horizon={horizon}
                          canMutateValeurs={canMutateValeurs}
                          showSources={hasReglementaires}
                          poignee={poignee}
                        />
                      )}
                    />
                  ))}
                </div>
              </SortableContext>
            </DndContext>
          )}

          {avis.isOpen && (
            // sans carte, rien à juger : masqué, il garde ses réponses en cours
            <div hidden={visibles.length === 0}>
              <IndicateursObjectifsAvis
                survey={AVIS_SURVEY}
                questionIds={AVIS_QUESTION_IDS}
                properties={{ planId }}
                brouillon={avis.brouillon}
                onChange={avis.onChange}
                onSent={avis.onSent}
                onClose={avis.onClose}
              />
            </div>
          )}

          {nbMasques > 0 && (
            <Button
              variant="unstyled"
              size="sm"
              className="flex items-center gap-1 self-start text-sm text-primary-9"
              icon={isAllVisible ? <RiArrowUpSLine /> : <RiArrowDownSLine />}
              iconPosition="right"
              onClick={() => setIsAllVisible((visible) => !visible)}
              dataTest="plans.suivi.indicateurs-objectifs.voir-plus"
              data-html2canvas-ignore
            >
              {isAllVisible
                ? appLabels.indicateursObjectifsVoirMoins
                : appLabels.indicateursObjectifsVoirPlus(nbMasques)}
            </Button>
          )}
        </div>
      )}
    </SuiviPlanBloc>
  );
};
