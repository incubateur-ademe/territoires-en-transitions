'use client';

import {
  filterAndSortActives,
  filterAndSortVueNationale,
  getTriVueNationale,
  listDepartementsVueNationale,
  listRegionsVueNationale,
  listTypesCollectiviteActive,
  toLignesCarte,
  VueNationaleModeEnum,
  type VueNationaleContoursEpci,
  type VueNationaleMode,
  type VueNationaleActiveLigne,
  type VueNationalePcaetLigne,
} from '@tet/domain/demarches';
import { ButtonGroup, Input, Pagination } from '@tet/ui';
import { useQuery } from '@tanstack/react-query';
import { useQueryStates } from 'nuqs';
import { useMemo } from 'react';
import { useContoursEpci } from './use-contours-epci';
import { VueNationaleActiveCard } from './vue-nationale-active.card';
import { listCollectivitesActives } from './vue-nationale-actives.action';
import { VueNationaleCarteSection } from './vue-nationale-carte.section';
import { VueNationaleFiltres } from './vue-nationale-filtres';
import { VueNationalePcaetCard } from './vue-nationale-pcaet.card';
import { VueNationaleResultatsEntete } from './vue-nationale-resultats.entete';
import {
  vueNationaleSearchParams,
  vueNationaleUrlKeys,
} from './vue-nationale.search-params';

const PAGE_SIZE = 24;
const LISTE_ID = 'vue-nationale-liste';

const AUCUNE_LIGNE: VueNationalePcaetLigne[] = [];
const AUCUNE_ACTIVE: VueNationaleActiveLigne[] = [];
const AUCUN_CONTOUR: VueNationaleContoursEpci = {};

type Props = {
  lignes: VueNationalePcaetLigne[] | null;
};

export const VueNationalePage = ({ lignes: lignesOuErreur }: Props) => {
  const [params, setParams] = useQueryStates(vueNationaleSearchParams, {
    urlKeys: vueNationaleUrlKeys,
  });
  const isError = lignesOuErreur === null;
  const estModePcaet = params.mode === VueNationaleModeEnum.PCAET;
  const estModeLabels = params.mode === VueNationaleModeEnum.LABELS;
  const estModeActives = params.mode === VueNationaleModeEnum.ACTIVES;
  const contoursEpci = useContoursEpci(params.vue === 'carte');
  const activesQuery = useQuery({
    queryKey: ['vue-nationale-actives'],
    queryFn: () => listCollectivitesActives(),
    enabled: estModeActives,
    staleTime: Infinity,
  });
  const lignes = useMemo(
    () =>
      toLignesCarte(
        lignesOuErreur ?? AUCUNE_LIGNE,
        contoursEpci.data ?? AUCUN_CONTOUR
      ),
    [lignesOuErreur, contoursEpci.data]
  );

  const tri = getTriVueNationale(params.mode, params.tri);
  const referentiel = estModeLabels ? params.referentiel : null;
  const natures = useMemo(
    () => [
      ...new Set(
        lignes.flatMap((ligne) => (ligne.nature ? [ligne.nature] : []))
      ),
    ],
    [lignes]
  );
  const nature = natures.find((valeur) => valeur === params.nature) ?? null;
  const filtres = useMemo(
    () => ({
      recherche: params.recherche,
      statut: estModePcaet ? params.statut : null,
      obligation: estModePcaet ? params.obligation : null,
      referentiel,
      niveau: estModeLabels ? params.niveau : null,
      nature,
      region: params.region,
      departement: params.departement,
    }),
    [
      estModePcaet,
      estModeLabels,
      referentiel,
      params.recherche,
      params.statut,
      params.obligation,
      params.niveau,
      nature,
      params.region,
      params.departement,
    ]
  );

  const resultats = useMemo(
    () => filterAndSortVueNationale(lignes, filtres, tri),
    [lignes, filtres, tri]
  );
  const actives = activesQuery.data ?? AUCUNE_ACTIVE;
  const resultatsActives = useMemo(
    () =>
      filterAndSortActives(
        actives,
        {
          recherche: params.recherche,
          type: params.nature,
          region: params.region,
          departement: params.departement,
        },
        tri
      ),
    [
      actives,
      params.recherche,
      params.nature,
      params.region,
      params.departement,
      tri,
    ]
  );
  const types = useMemo(
    () => (estModeActives ? listTypesCollectiviteActive(actives) : natures),
    [estModeActives, actives, natures]
  );
  const regions = useMemo(() => listRegionsVueNationale(lignes), [lignes]);
  const departements = useMemo(
    () => listDepartementsVueNationale(lignes, params.region),
    [lignes, params.region]
  );

  const page = Math.max(1, params.page);
  const debutPage = (page - 1) * PAGE_SIZE;
  const lignesDeLaPage = estModeActives
    ? []
    : resultats.slice(debutPage, debutPage + PAGE_SIZE);
  const activesDeLaPage = estModeActives
    ? resultatsActives.slice(debutPage, debutPage + PAGE_SIZE)
    : [];
  const nombreResultats = estModeActives
    ? resultatsActives.length
    : resultats.length;
  const erreur = estModeActives ? activesQuery.isError : isError;
  const chargement = estModeActives && activesQuery.isPending;
  const aDesFiltres = estModeActives
    ? Boolean(
        params.recherche || params.nature || params.region || params.departement
      )
    : Object.values(filtres).some(Boolean);

  const reinitialiser = () =>
    setParams({
      recherche: null,
      statut: null,
      obligation: null,
      referentiel: null,
      niveau: null,
      nature: null,
      region: null,
      departement: null,
      page: null,
    });

  const changerMode = (mode: VueNationaleMode) =>
    setParams({
      mode,
      statut: null,
      obligation: null,
      referentiel: null,
      niveau: null,
      tri: null,
      page: null,
    });

  return (
    <div className="w-full max-w-[1440px] mx-auto px-4 md:px-10 flex flex-col gap-6 py-12 md:py-20">
      <div className="flex flex-col items-center gap-3 text-center">
        <h1 className="text-primary-7 mb-0">
          De nombreuses collectivités ont déjà franchi le cap !
        </h1>
        <p className="text-grey-8 mb-0">
          Consultez les PCAET et la labellisation Territoire Engagé Transition
          Écologique des collectivités.
        </p>
      </div>

      <div className="flex flex-col lg:flex-row lg:items-center gap-4">
        <ButtonGroup
          size="sm"
          className="grow-0"
          label="Que voulez-vous consulter ?"
          activeButtonId={params.mode}
          buttons={[
            {
              id: VueNationaleModeEnum.PCAET,
              children: 'Plans Climat (PCAET)',
              onClick: () => changerMode(VueNationaleModeEnum.PCAET),
            },
            {
              id: VueNationaleModeEnum.LABELS,
              children: 'Programme T.E.T.E',
              onClick: () => changerMode(VueNationaleModeEnum.LABELS),
            },
            {
              id: VueNationaleModeEnum.ACTIVES,
              children: 'Collectivités actives',
              onClick: () => changerMode(VueNationaleModeEnum.ACTIVES),
            },
          ]}
        />
        <Input
          type="search"
          displaySize="sm"
          containerClassname="grow"
          placeholder="Rechercher une collectivité par son nom"
          aria-label="Rechercher une collectivité par son nom"
          defaultValue={params.recherche}
          debounce={300}
          onSearch={(recherche: string) =>
            setParams({ recherche: recherche || null, page: null })
          }
        />
        <ButtonGroup
          size="sm"
          className="grow-0"
          label="Affichage"
          activeButtonId={params.vue}
          buttons={[
            {
              id: 'carte',
              children: 'Carte',
              icon: 'road-map-line',
              onClick: () => setParams({ vue: 'carte' }),
            },
            {
              id: 'liste',
              children: 'Liste',
              icon: 'list-unordered',
              onClick: () => setParams({ vue: 'liste' }),
            },
          ]}
        />
      </div>

      <VueNationaleFiltres
        mode={params.mode}
        values={params}
        types={types}
        regions={regions}
        departements={departements}
        onChange={(values) => setParams({ ...values, page: null })}
      />

      {erreur && (
        <p className="text-center mb-0">
          Impossible de charger la liste des collectivités.
        </p>
      )}

      {chargement && (
        <p className="text-center text-grey-8 mb-0">
          Chargement des collectivités actives…
        </p>
      )}

      {params.vue === 'liste' && !erreur && !chargement && (
        <div id={LISTE_ID} className="scroll-mt-6">
          <VueNationaleResultatsEntete
            nombre={nombreResultats}
            sousTitre="Selon les filtres"
            onReinitialiser={aDesFiltres ? reinitialiser : undefined}
          />
        </div>
      )}

      {params.vue === 'liste' &&
        !erreur &&
        !chargement &&
        nombreResultats === 0 && (
          <div className="flex flex-col items-start gap-2 p-6 rounded-xl bg-primary-1">
            <span className="font-bold text-primary-9">
              Aucun résultat ne correspond
            </span>
            <span className="text-sm">
              Modifiez la recherche ou les filtres.
            </span>
          </div>
        )}

      {params.vue === 'carte' && !erreur && !chargement && (
        <VueNationaleCarteSection
          mode={params.mode}
          referentiel={referentiel}
          lignes={lignes}
          resultats={resultats}
          collectivitesActives={resultatsActives}
          etatContours={
            contoursEpci.isError
              ? 'erreur'
              : contoursEpci.isPending
              ? 'chargement'
              : 'pret'
          }
          onRechargerContours={() => contoursEpci.refetch()}
          selectionCode={params.selection}
          onSelect={(selection) => setParams({ selection })}
          onVueListe={() => setParams({ vue: 'liste' })}
          onReinitialiser={aDesFiltres ? reinitialiser : undefined}
        />
      )}

      {params.vue === 'liste' && (
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-6">
          {activesDeLaPage.map((ligne) => (
            <VueNationaleActiveCard key={ligne.code} ligne={ligne} />
          ))}
          {lignesDeLaPage.map((ligne) => (
            <VueNationalePcaetCard
              key={ligne.code}
              ligne={ligne}
              mode={params.mode}
              onLocate={() =>
                setParams({ vue: 'carte', selection: ligne.code })
              }
            />
          ))}
        </div>
      )}

      {params.vue === 'liste' && nombreResultats > PAGE_SIZE && (
        <Pagination
          className="mx-auto"
          selectedPage={page}
          nbOfElements={nombreResultats}
          maxElementsPerPage={PAGE_SIZE}
          idToScrollTo={LISTE_ID}
          onChange={(selectedPage) => setParams({ page: selectedPage })}
        />
      )}
    </div>
  );
};
