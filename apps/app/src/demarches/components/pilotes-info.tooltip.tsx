import { appLabels } from '@/app/labels/catalog';
import { useCurrentCollectivite } from '@tet/api/collectivites';
import { areEmailNotificationsEnabled } from '@tet/domain/collectivites';
import { InfoTooltip } from '@tet/ui';

export const DemarchePilotesInfoTooltip = () => {
  const { collectivitePreferences } = useCurrentCollectivite();
  return (
    <InfoTooltip
      label={
        areEmailNotificationsEnabled(collectivitePreferences)
          ? appLabels.demarchePilotesTooltip
          : appLabels.demarchePilotesSansEmail
      }
    />
  );
};
