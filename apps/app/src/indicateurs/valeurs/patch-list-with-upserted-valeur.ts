import type { RouterOutput } from '@tet/api';
import { COLLECTIVITE_SOURCE_ID } from '@tet/domain/indicateurs';
import { isNil, omitBy, sortBy } from 'es-toolkit';

export type PatchableValeursList =
  RouterOutput['indicateurs']['valeurs']['list'];

export type UpsertedValeur = NonNullable<
  RouterOutput['indicateurs']['valeurs']['upsert']
>;

type ListedIndicateur = PatchableValeursList['indicateurs'][number];
type ListedSource = ListedIndicateur['sources'][string];
type ListedValeur = ListedSource['valeurs'][number];

const toListedValeur = ({
  valeur,
  previous,
}: {
  valeur: UpsertedValeur;
  previous: ListedValeur | undefined;
}): ListedValeur =>
  omitBy(
    {
      id: valeur.id,
      collectiviteId: valeur.collectiviteId,
      dateValeur: valeur.dateValeur,
      periodicite: valeur.periodicite,
      resultat: valeur.resultat,
      resultatCommentaire: valeur.resultatCommentaire,
      objectif: valeur.objectif,
      objectifCommentaire: valeur.objectifCommentaire,
      metadonneeId: valeur.metadonneeId,
      calculAuto: valeur.calculAuto,
      calculAutoIdentifiantsManquants: valeur.calculAutoIdentifiantsManquants,
      confidentiel: previous?.confidentiel,
    },
    isNil
  ) as ListedValeur;

const toCollectiviteSource = (valeurs: ListedValeur[]): ListedSource => ({
  source: COLLECTIVITE_SOURCE_ID,
  metadonnees: [],
  libelle: '',
  ordreAffichage: null,
  valeurs,
});

const isFilled = ({ resultat, objectif }: ListedValeur): boolean =>
  !isNil(resultat) || !isNil(objectif);

const patchIndicateur = ({
  indicateur,
  valeur,
}: {
  indicateur: ListedIndicateur;
  valeur: UpsertedValeur;
}): ListedIndicateur => {
  const source = indicateur.sources[COLLECTIVITE_SOURCE_ID];
  const previousValeurs = source?.valeurs ?? [];
  const previous = previousValeurs.find(({ id }) => id === valeur.id);
  const valeurs = sortBy(
    [
      ...previousValeurs.filter(({ id }) => id !== valeur.id),
      toListedValeur({ valeur, previous }),
    ],
    ['dateValeur']
  );
  const sources = {
    ...indicateur.sources,
    [COLLECTIVITE_SOURCE_ID]: {
      ...(source ?? toCollectiviteSource(valeurs)),
      valeurs,
    },
  };
  const allValeurs = Object.values(sources).flatMap(
    (indicateurSource) => indicateurSource.valeurs
  );
  return {
    ...indicateur,
    sources,
    totalValeursCount: allValeurs.length,
    totalFilledValeursCount: allValeurs.filter(isFilled).length,
  };
};

export const patchListWithUpsertedValeur = ({
  list,
  valeur,
}: {
  list: PatchableValeursList;
  valeur: UpsertedValeur;
}): PatchableValeursList => {
  if (!isNil(valeur.metadonneeId)) {
    return list;
  }
  const target = list.indicateurs.find(
    ({ definition }) => definition.id === valeur.indicateurId
  );
  if (target === undefined) {
    return list;
  }
  return {
    ...list,
    indicateurs: list.indicateurs.map((indicateur) =>
      indicateur === target
        ? patchIndicateur({ indicateur, valeur })
        : indicateur
    ),
  };
};
