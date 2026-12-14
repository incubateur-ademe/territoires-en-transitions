'use client';

import HistoriqueLabellisation from '@/site/app/collectivites/[code]/[name]/HistoriqueLabellisation';
import type { SiteLabellisation } from '@/site/src/trpc/trpc-client';
import { Button, Modal } from '@tet/ui';

export const FicheCollectiviteLabellisationsPasseesModal = ({
  historiques,
}: {
  historiques: { cae: SiteLabellisation[]; eci: SiteLabellisation[] };
}) => (
  <Modal
    title="Labellisations passées"
    size="md"
    dataTest="fiche-collectivite.labellisations-passees"
    render={() => (
      <div className="grid gap-4 md:grid-cols-2">
        <HistoriqueLabellisation
          referentiel="cae"
          historique={historiques.cae}
        />
        <HistoriqueLabellisation
          referentiel="eci"
          historique={historiques.eci}
        />
      </div>
    )}
  >
    <Button variant="underlined" size="sm" className="w-fit">
      Voir les labellisations passées
    </Button>
  </Modal>
);
