'use client';

import { viewsLabels } from '../../labels/catalog';
import { capitalize } from '@tet/ui/labels/plural';
import { JSX } from 'react';
import { IndicateurValeurRequiseMarker } from './indicateur-valeur-requise.marker';
import { IndicateurValeurTypeBadge } from './indicateur-valeur-type.badge';

export const IndicateurValeursTableLegend = ({
  isRequiredValeurLegendVisible,
}: {
  isRequiredValeurLegendVisible?: boolean;
}): JSX.Element => (
  <ul className="m-0 flex flex-wrap items-center gap-x-6 gap-y-1 p-0 list-none text-xs text-grey-7">
    <li className="flex items-center gap-2">
      <IndicateurValeurTypeBadge indicateurValeurType="resultat" />
      {capitalize(viewsLabels.indicateurResultat())}
    </li>
    <li className="flex items-center gap-2">
      <IndicateurValeurTypeBadge indicateurValeurType="objectif" />
      {capitalize(viewsLabels.indicateurObjectif())}
    </li>

    {isRequiredValeurLegendVisible && (
      <li className="flex items-center gap-2">
        <IndicateurValeurRequiseMarker />
        {viewsLabels.pcaetDiagnosticIndicateurValeurRequiseAide}
      </li>
    )}
  </ul>
);
