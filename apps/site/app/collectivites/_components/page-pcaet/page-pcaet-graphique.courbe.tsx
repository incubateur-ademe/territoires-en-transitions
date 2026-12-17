'use client';

import type { PagePcaetGraphique } from '@tet/domain/demarches';
import {
  type Dataset,
  IndicateurValeursChart,
  listYearTickValues,
  type TimeAxisOptions,
} from '@tet/views';
import { useMemo } from 'react';
import { PAGE_PCAET_GRAPHIQUE_SERIES } from './page-pcaet-graphique.legende';

const toDateValeurISO = (annee: number) => `${annee}-01-01T00:00:00.000Z`;

export const PagePcaetGraphiqueCourbe = ({
  graphique,
}: {
  graphique: PagePcaetGraphique;
}) => {
  const lignes = useMemo(
    (): Dataset[] =>
      PAGE_PCAET_GRAPHIQUE_SERIES.map(({ cle, libelle, couleur }) => ({
        id: cle,
        name: libelle,
        color: couleur,
        dimensions: ['dateValeurISO', 'valeur'],
        source: graphique.points.flatMap((point) => {
          const valeur = point[cle];
          return valeur === null
            ? []
            : [{ dateValeurISO: toDateValeurISO(point.annee), valeur }];
        }),
      })).filter(({ source }) => source.length > 0),
    [graphique.points]
  );

  const axeAnnees = useMemo(
    (): TimeAxisOptions => ({
      useUTC: true,
      tickValues: listYearTickValues(
        graphique.points.map(({ annee }) => annee)
      ),
    }),
    [graphique.points]
  );

  return (
    <IndicateurValeursChart
      variant="card"
      lignes={lignes}
      unite={graphique.unite}
      timeAxis={axeAnnees}
    />
  );
};
