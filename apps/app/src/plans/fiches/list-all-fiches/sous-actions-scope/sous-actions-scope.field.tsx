import { appLabels } from '@/app/labels/catalog';
import { Checkbox } from '@tet/ui';
import { useId } from 'react';

type Props = {
  hintLabel?: string;
  /** `true` : les filtres s'appliquent aussi aux sous-actions */
  withSousActionsMatches: boolean;
  onChange: (withSousActionsMatches: boolean) => void;
};

/** Interrupteur « Inclure les sous-actions » : étend les filtres aux sous-actions. */
export const SousActionsScopeField = ({
  hintLabel = appLabels.filtresPerimetreInfo,
  withSousActionsMatches,
  onChange,
}: Props) => {
  const infoId = useId();

  return (
    <div>
      <Checkbox
        variant="switch"
        label={appLabels.filtresInclureSousActions}
        checked={withSousActionsMatches}
        onChange={(event) => onChange(event.target.checked)}
        aria-describedby={infoId}
        data-test="plans.fiches.filtres.perimetre.actions-et-sous-actions"
      />
      <p id={infoId} className="mt-2 mb-0 text-xs text-grey-7">
        {hintLabel}
      </p>
    </div>
  );
};
