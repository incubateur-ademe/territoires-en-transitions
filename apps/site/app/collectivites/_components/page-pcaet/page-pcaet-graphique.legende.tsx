import { INDICATEUR_VALEUR_COLORS } from '@tet/views';

export const PAGE_PCAET_GRAPHIQUE_SERIES = [
  {
    cle: 'resultat',
    libelle: 'Résultats',
    couleur: INDICATEUR_VALEUR_COLORS.resultats,
    pointille: false,
  },
  {
    cle: 'objectif',
    libelle: 'Objectifs',
    couleur: INDICATEUR_VALEUR_COLORS.objectifs,
    pointille: true,
  },
] as const;

export const PagePcaetGraphiqueLegende = ({
  detailObjectifs,
}: {
  detailObjectifs?: string;
}) => (
  <ul className="m-0 p-0 list-none flex flex-wrap gap-x-4 gap-y-1 text-xs text-grey-8">
    {PAGE_PCAET_GRAPHIQUE_SERIES.map(({ cle, libelle, couleur, pointille }) => (
      <li key={cle} className="m-0 p-0 flex items-center gap-1.5">
        <span
          aria-hidden
          className="w-4 border-t-2"
          style={{
            borderColor: couleur,
            borderStyle: pointille ? 'dashed' : 'solid',
          }}
        />
        {cle === 'objectif' && detailObjectifs
          ? `${libelle} (${detailObjectifs})`
          : libelle}
      </li>
    ))}
  </ul>
);
