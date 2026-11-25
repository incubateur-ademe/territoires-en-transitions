import { appLabels } from '@/app/labels/catalog';
import { Checkbox } from '@tet/ui';

type Props = {
  /** `true` : les filtres s'appliquent aussi aux sous-actions */
  withSousActionsMatches: boolean;
  onChange: (withSousActionsMatches: boolean) => void;
};

/** Interrupteur « Inclure les sous-actions » : étend les filtres aux sous-actions. */
export const SousActionsScopeField = ({
  withSousActionsMatches,
  onChange,
}: Props) => (
  <div>
    <Checkbox
      variant="switch"
      label={appLabels.filtresInclureSousActions}
      checked={withSousActionsMatches}
      onChange={(event) => onChange(event.target.checked)}
      data-test="plans.fiches.filtres.perimetre.actions-et-sous-actions"
    />
    <p className="mt-2 mb-0 text-xs text-grey-7">
      {appLabels.filtresPerimetreInfo}
    </p>
  </div>
);
