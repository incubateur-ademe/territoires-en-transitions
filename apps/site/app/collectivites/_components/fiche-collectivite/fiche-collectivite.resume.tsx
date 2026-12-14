import { VueNationaleLabelEtoiles } from '@/site/app/collectivites/_components/vue-nationale/vue-nationale-labels.etoiles';
import { VueNationaleStatutBadge } from '@/site/app/collectivites/_components/vue-nationale/vue-nationale-statut.badge';
import LogoTeTe from '@/site/components/labellisation/LogoTeTe';
import {
  referentielLabelLabels,
  type ResumePcaetCollectivite,
} from '@tet/domain/demarches';
import { Card, Divider } from '@tet/ui';
import type { LabelCollectivite } from './fiche-collectivite-labellisation.utils';

export const FicheCollectiviteResume = ({
  resumePcaet,
  labels,
}: {
  resumePcaet: ResumePcaetCollectivite | null;
  labels: LabelCollectivite[];
}) => {
  if (!resumePcaet && labels.length === 0) return null;

  return (
    <Card
      className="p-4 gap-3 font-normal"
      dataTest="fiche-collectivite.resume"
    >
      <p className="mb-0 text-xs leading-4 font-bold uppercase text-grey-7">En résumé</p>
      {resumePcaet && (
        <div className="flex flex-col items-start gap-1.5">
          <p className="mb-0 text-sm font-bold text-primary-9">
            Plan Climat (PCAET)
          </p>
          <VueNationaleStatutBadge
            ligne={{
              statut: resumePcaet.statut,
              obligation: resumePcaet.obligation,
              etapeDemarche: null,
            }}
          />
        </div>
      )}
      {resumePcaet && labels.length > 0 && <Divider />}
      {labels.length > 0 && (
        <div className="flex flex-col gap-2">
          <LogoTeTe className="w-16 h-16" />
          <ul className="m-0 p-0 list-none flex flex-col gap-2">
            {labels.map((label) => (
              <li key={label.referentiel} className="m-0 p-0">
                <VueNationaleLabelEtoiles label={label} className="size-3.5" />
                <p className="mt-1 mb-0 text-xs leading-4 font-bold uppercase text-primary-9">
                  {referentielLabelLabels[label.referentiel]}
                </p>
                <p className="mb-0 text-xs leading-4 text-grey-7">
                  Référentiel {label.referentiel.toUpperCase()}
                </p>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  );
};
