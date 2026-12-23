import { appLabels } from '@/app/labels/catalog';
import { Alert, Button, Checkbox, SelectMultiple } from '@tet/ui';
import type {
  Rattachement,
  useRattachements,
  useTagsToReplace,
} from './data/use-rattachements';

const categories = {
  fiche: appLabels.personnesPilotesFiches,
  ficheSupprimee: appLabels.personnesPilotesFichesSupprimees,
  sousAction: appLabels.sousAction,
  indicateur: appLabels.indicateur,
  mesure: appLabels.personnesPilotesMesures,
  plan: appLabels.plan,
  demarche: appLabels.personnesPilotesDemarches,
};

function category(item: Rattachement) {
  switch (item.type) {
    case 'fichePilote':
    case 'ficheReferent':
      if (item.deleted) return 'ficheSupprimee';
      return item.sousAction ? 'sousAction' : 'fiche';
    case 'planPilote':
    case 'planReferent':
      return 'plan';
    default:
      return item.type;
  }
}

type Selection = { keys: string[]; onChange: (keys: string[]) => void };

export function RattachementsList({
  items,
  selection,
}: {
  items: Rattachement[];
  selection?: Selection;
}) {
  if (!items.length)
    return <p className="mb-0 text-sm">{appLabels.personnesPilotesAucun}</p>;

  const selected = new Set(selection?.keys);
  const groups = new Map<keyof typeof categories, Set<string>>();
  for (const item of items) {
    const key = category(item);
    const ids = groups.get(key) ?? new Set<string>();
    ids.add(item.id);
    groups.set(key, ids);
  }
  const counts = [...groups].map(([key, ids]) =>
    categories[key]({ count: ids.size })
  );

  const list = (
    <ul className="list-none p-0 m-0 max-h-72 overflow-y-auto divide-y divide-grey-3">
      {items.map((item) => {
        const isReferent =
          item.type === 'ficheReferent' || item.type === 'planReferent';
        const label = (
          <span className="break-words">
            <span className="text-grey-7">
              {categories[category(item)]()} {item.id} -{' '}
              {isReferent ? appLabels.personneElue() : appLabels.pilote()}
            </span>
            <span className="block font-medium">{item.titre}</span>
          </span>
        );
        return (
          <li key={item.key} className="text-sm py-2">
            {selection ? (
              <Checkbox
                data-test={`personnes.rattachement.${item.key}`}
                size="sm"
                label={label}
                checked={selected.has(item.key)}
                onChange={(event) =>
                  selection.onChange(
                    event.target.checked
                      ? [...selection.keys, item.key]
                      : selection.keys.filter((key) => key !== item.key)
                  )
                }
              />
            ) : (
              label
            )}
          </li>
        );
      })}
    </ul>
  );
  return (
    <div className="flex flex-col gap-3 text-sm">
      <strong>{counts.join(', ')}</strong>
      {selection ? (
        <>
          <div className="flex flex-wrap justify-between gap-2">
            <Checkbox
              label={appLabels.personnesPilotesTout}
              size="sm"
              checked={items.every((item) => selected.has(item.key))}
              data-test="personnes.tout-selectionner"
              onChange={(event) =>
                selection.onChange(
                  event.target.checked ? items.map((item) => item.key) : []
                )
              }
            />
            <span aria-live="polite">
              {appLabels.personnesPilotesSelection({
                count: items.filter((item) => selected.has(item.key)).length,
              })}
            </span>
          </div>
          {list}
        </>
      ) : (
        <details>
          <summary
            data-test="personnes.rattachements-liste"
            className="cursor-pointer text-primary-9 underline"
          >
            {appLabels.personnesPilotesListe}
          </summary>
          {list}
        </details>
      )}
    </div>
  );
}

export function PersonnesLoadError({
  retry,
  description = appLabels.personnesPilotesErreurListe,
}: {
  retry: () => void;
  description?: string;
}) {
  return (
    <Alert
      state="error"
      description={description}
      action={
        <Button
          data-test="personnes.reessayer"
          type="button"
          size="xs"
          onClick={() => retry()}
        >
          {appLabels.reessayer}
        </Button>
      }
    />
  );
}

export function RattachementsPreview({
  query,
  selection,
  onReview,
}: {
  query: ReturnType<typeof useRattachements>;
  selection?: Selection;
  onReview?: () => void;
}) {
  if (query.isError)
    return (
      <PersonnesLoadError
        description={appLabels.personnesPilotesErreur}
        retry={query.refetch}
      />
    );
  if (onReview)
    return (
      <Alert
        state="warning"
        description={appLabels.erreursApi.RATTACHEMENTS_CHANGED}
        action={
          <Button
            data-test="personnes.actualiser-apercu"
            type="button"
            size="xs"
            onClick={onReview}
          >
            {appLabels.personnesPilotesActualiserApercu}
          </Button>
        }
      />
    );
  if (!query.data) return <p role="status">{appLabels.chargementEnCours}</p>;
  return <RattachementsList items={query.data} selection={selection} />;
}

export function TagsToReplace({
  selection: { tags, tagIds, options, unavailable, preview },
  onChange,
  dataTest,
}: {
  selection: ReturnType<typeof useTagsToReplace>;
  onChange: (ids: number[]) => void;
  dataTest: string;
}) {
  return (
    <>
      <SelectMultiple
        isSearcheable
        dataTest={dataTest}
        options={options}
        values={tagIds}
        onChange={({ values }) => onChange(values?.map(Number) ?? [])}
        isLoading={tags.isLoading}
      />
      {tags.isError && <PersonnesLoadError retry={tags.refetch} />}
      {unavailable.length ? (
        <Alert
          state="warning"
          description={appLabels.personnesPilotesIndisponibles(
            unavailable
              .map(
                (id) =>
                  tags.data?.find((tag) => tag.tagId === id)?.tagNom ?? `#${id}`
              )
              .join(', ')
          )}
          action={
            <Button
              data-test="personnes.retirer-indisponibles"
              type="button"
              size="xs"
              onClick={() =>
                onChange(tagIds.filter((id) => !unavailable.includes(id)))
              }
            >
              {appLabels.personnesPilotesRetirerIndisponibles}
            </Button>
          }
        />
      ) : (
        tagIds.length > 0 && (
          <RattachementsPreview
            query={preview.query}
            onReview={preview.onReview}
          />
        )
      )}
    </>
  );
}
