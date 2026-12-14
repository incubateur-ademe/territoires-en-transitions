'use client';

import { viewsLabels } from '../../labels/catalog';
import { Badge, Tooltip } from '@tet/ui';
import { capitalize } from '@tet/ui/labels/plural';
import { JSX } from 'react';
import { INDICATEUR_VALEUR_COLORS } from './indicateur-valeur.colors';
import { IndicateurValeurField } from './types';

const FIELD_BADGE_TITLE: Record<IndicateurValeurField, string> = {
  resultat: 'R',
  objectif: 'O',
};

type Props = {
  indicateurValeurType: IndicateurValeurField;
};

export const IndicateurValeurTypeBadge = ({
  indicateurValeurType,
}: Props): JSX.Element => (
  <Tooltip
    label={
      indicateurValeurType === 'resultat'
        ? capitalize(viewsLabels.indicateurResultat())
        : capitalize(viewsLabels.indicateurObjectif())
    }
  >
    <Badge
      size="xs"
      title={
        <span
          style={{
            color: INDICATEUR_VALEUR_COLORS[`${indicateurValeurType}s`],
          }}
        >
          {FIELD_BADGE_TITLE[indicateurValeurType]}
        </span>
      }
      type="outlined"
    />
  </Tooltip>
);
