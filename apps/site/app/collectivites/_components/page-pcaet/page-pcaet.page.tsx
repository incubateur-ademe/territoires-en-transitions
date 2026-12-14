import Section from '@/site/components/sections/Section';
import { convertNameToSlug } from '@/site/src/utils/convertNameToSlug';
import {
  formatPeriodePcaet,
  getPeriodePcaet,
  type PagePcaetEnTete as PagePcaetEnTeteData,
} from '@tet/domain/demarches';
import { Breadcrumbs } from '@tet/ui';
import { getPagePcaetDiagnostic } from './get-page-pcaet';
import { getPagePcaetDocuments } from './get-page-pcaet-documents';
import { getPagePcaetProgramme } from './get-page-pcaet-programme';
import { PagePcaetDiagnosticSection } from './page-pcaet-diagnostic.section';
import { PagePcaetDocumentsSection } from './page-pcaet-documents.section';
import { PagePcaetProgrammeSection } from './page-pcaet-programme.section';
import type { PagePcaetOnglet } from './page-pcaet-onglets.utils';
import { PagePcaetEnTete } from './page-pcaet.en-tete';
import {
  PagePcaetBandeauArchive,
  PagePcaetHistorique,
} from './page-pcaet.historique';
import { PagePcaetOnglets } from './page-pcaet.onglets';

const OngletContenu = async ({
  pcaetId,
  onglet,
}: {
  pcaetId: number;
  onglet: PagePcaetOnglet;
}) => {
  if (onglet === 'diagnostic') {
    return (
      <PagePcaetDiagnosticSection
        diagnostic={await getPagePcaetDiagnostic(pcaetId)}
      />
    );
  }
  if (onglet === 'programme') {
    return (
      <PagePcaetProgrammeSection
        programme={await getPagePcaetProgramme(pcaetId)}
      />
    );
  }
  if (onglet === 'documents') {
    return (
      <PagePcaetDocumentsSection
        pcaetId={pcaetId}
        documents={await getPagePcaetDocuments(pcaetId)}
      />
    );
  }
  return (
    <p className="mb-0 text-grey-8">Cet onglet sera bientôt disponible.</p>
  );
};

const getLibelleFilAriane = (enTete: PagePcaetEnTeteData) => {
  const periode = getPeriodePcaet(enTete.adopteLe);
  return periode ? `Plan Climat ${formatPeriodePcaet(periode)}` : 'Plan Climat';
};

export const PagePcaetPage = ({
  enTete,
  onglet,
}: {
  enTete: PagePcaetEnTeteData;
  onglet: PagePcaetOnglet;
}) => (
  <Section containerClassName="grow bg-primary-1" className="!gap-6">
    <Breadcrumbs
      size="sm"
      items={[
        { label: 'Collectivités', href: '/collectivites' },
        {
          label: enTete.porteur.nom,
          href: `/collectivites/${enTete.porteur.code}/${convertNameToSlug(
            enTete.porteur.nom
          )}`,
        },
        { label: getLibelleFilAriane(enTete) },
      ]}
    />
    <PagePcaetBandeauArchive enTete={enTete} />
    <PagePcaetEnTete enTete={enTete} />
    <PagePcaetOnglets
      porteur={enTete.porteur}
      pcaetId={enTete.id}
      ongletActif={onglet}
    >
      <OngletContenu pcaetId={enTete.id} onglet={onglet} />
    </PagePcaetOnglets>
    <PagePcaetHistorique enTete={enTete} />
  </Section>
);
