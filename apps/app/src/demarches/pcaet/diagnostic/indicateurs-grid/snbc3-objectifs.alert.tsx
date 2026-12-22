'use client';

import { RiLineChartLine } from '@remixicon/react';
import { makeCollectiviteTrajectoirelUrl } from '@/app/app/paths';
import { useIsTrajectoireSnbc3Enabled } from '@/app/app/pages/collectivite/Trajectoire/trajectoire-snbc3/data/use-is-trajectoire-snbc3-enabled';
import { appLabels } from '@/app/labels/catalog';
import { useCollectiviteId } from '@tet/api/collectivites';
import { Alert, Button } from '@tet/ui';

/** Les deux volets dont la SNBC 3 territorialise une trajectoire. */
const CODES_AVEC_TRAJECTOIRE_SNBC3 = new Set([
  'emissions_ges',
  'consommation_energetique',
]);

export const Snbc3ObjectifsAlert = ({ code }: { code: string }) => {
  const collectiviteId = useCollectiviteId();
  const isSnbc3Enabled = useIsTrajectoireSnbc3Enabled();

  if (!isSnbc3Enabled || !CODES_AVEC_TRAJECTOIRE_SNBC3.has(code)) {
    return null;
  }

  return (
    <Alert
      state="info"
      title={appLabels.demarcheDiagnosticSnbc3Titre}
      description={appLabels.demarcheDiagnosticSnbc3Description}
      footer={
        <Button
          size="xs"
          variant="outlined"
          icon={<RiLineChartLine />}
          href={makeCollectiviteTrajectoirelUrl({ collectiviteId })}
          external
          dataTest="demarches.pcaet.diagnostic.snbc3-trajectoire-link"
        >
          {appLabels.demarcheDiagnosticSnbc3Lien}
        </Button>
      }
    />
  );
};
