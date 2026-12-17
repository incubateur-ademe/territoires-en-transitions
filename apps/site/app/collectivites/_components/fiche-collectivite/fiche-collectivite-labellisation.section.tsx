import { VueNationaleLabelEtoiles } from '@/site/app/collectivites/_components/vue-nationale/vue-nationale-labels.etoiles';
import ActionCollectivite from '@/site/app/collectivites/[code]/[name]/ActionCollectivite';
import type { TexteCollectivite } from '@/site/app/collectivites/utils';
import EmbededVideo from '@/site/components/video/EmbededVideo';
import type { Temoignage } from '@/site/src/strapi/types';
import type { SiteCollectivite } from '@/site/src/trpc/trpc-client';
import { referentielLabelLabels } from '@tet/domain/demarches';
import { Card } from '@tet/ui';
import {
  listHistoriqueLabellisations,
  type LabelCollectivite,
} from './fiche-collectivite-labellisation.utils';
import { FicheCollectiviteLabellisationsPasseesModal } from './fiche-collectivite-labellisations-passees.modal';
import { FicheCollectiviteSectionTitre } from './fiche-collectivite.section-titre';
import { FicheCollectiviteTemoignages } from './fiche-collectivite.temoignages';

type ContenuCollectivite = {
  video: string | null;
  video_en_haut: boolean;
  temoignages: Temoignage[];
  actions: TexteCollectivite[];
};

const LabelCard = ({ label }: { label: LabelCollectivite }) => (
  <Card
    className="p-5 gap-2 font-normal"
    dataTest={`fiche-collectivite.label-${label.referentiel}`}
  >
    <div>
      <p className="mb-0 text-xs font-bold uppercase text-primary-9">
        {referentielLabelLabels[label.referentiel]}
      </p>
      <p className="mb-0 text-xs text-grey-7">
        Référentiel {label.referentiel.toUpperCase()}
      </p>
    </div>
    <VueNationaleLabelEtoiles label={label} className="size-4" />
    {label.derniere?.scoreRealise != null && label.etoiles > 1 && (
      <p className="mb-0 text-2xl font-bold text-primary-9">
        {Math.round(label.derniere.scoreRealise)} %
      </p>
    )}
    {label.derniere?.annee != null && (
      <p className="mb-0 text-xs text-grey-7">
        Labellisation {label.derniere.annee}
      </p>
    )}
  </Card>
);

export const FicheCollectiviteLabellisationSection = ({
  collectivite,
  labels,
  contenu,
}: {
  collectivite: SiteCollectivite;
  labels: LabelCollectivite[];
  contenu: ContenuCollectivite | undefined;
}) => {
  const historiques = {
    cae: listHistoriqueLabellisations(collectivite, 'cae'),
    eci: listHistoriqueLabellisations(collectivite, 'eci'),
  };
  const hasHistorique = historiques.cae.length + historiques.eci.length > 0;

  return (
    <section id="programme" className="scroll-mt-6 flex flex-col gap-4">
      <FicheCollectiviteSectionTitre section="programme" />
      {labels.length > 0 && (
        <div className="grid gap-4 md:grid-cols-2">
          {labels.map((label) => (
            <LabelCard key={label.referentiel} label={label} />
          ))}
        </div>
      )}
      {hasHistorique && (
        <FicheCollectiviteLabellisationsPasseesModal
          historiques={historiques}
        />
      )}
      {contenu && (
        <>
          <h3 className="mt-4 mb-0 text-lg text-primary-9">
            Réalisations et témoignages
          </h3>
          <FicheCollectiviteTemoignages temoignages={contenu.temoignages} />
          {contenu.actions.map((action) => (
            <ActionCollectivite key={action.id} action={action} inline />
          ))}
          {!!contenu.video && (
            <EmbededVideo
              url={contenu.video}
              className="w-full rounded-[10px]"
            />
          )}
        </>
      )}
    </section>
  );
};
