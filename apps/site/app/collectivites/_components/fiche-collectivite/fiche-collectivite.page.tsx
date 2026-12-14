import { PlanClimatCard } from '@/site/app/collectivites/_components/fiche-collectivite-pcaet/plan-climat.card';
import AccesCompte from '@/site/app/collectivites/[code]/[name]/AccesCompte';
import CollectiviteHeader from '@/site/app/collectivites/[code]/[name]/CollectiviteHeader';
import IndicateursCollectivite from '@/site/app/collectivites/[code]/[name]/IndicateursCollectivite';
import type {
  fetchCollectivite,
  getStrapiData,
  getStrapiDefaultData,
  IndicateurGes,
} from '@/site/app/collectivites/utils';
import Section from '@/site/components/sections/Section';
import { natureCollectiviteToLabel } from '@/site/src/utils/labels';
import type { ResumePcaetCollectivite } from '@tet/domain/demarches';
import { IndicateurPeriodiciteEnum } from '@tet/domain/indicateurs';
import { Breadcrumbs } from '@tet/ui';
import { listLabelsCollectivite } from './fiche-collectivite-labellisation.utils';
import { FicheCollectiviteLabellisationSection } from './fiche-collectivite-labellisation.section';
import {
  FICHE_COLLECTIVITE_SECTIONS,
  type FicheCollectiviteSection,
} from './fiche-collectivite-sections.utils';
import { FicheCollectiviteResume } from './fiche-collectivite.resume';
import { FicheCollectiviteSectionTitre } from './fiche-collectivite.section-titre';
import { FicheCollectiviteSommaire } from './fiche-collectivite.sommaire';

type Props = {
  collectivite: NonNullable<Awaited<ReturnType<typeof fetchCollectivite>>>;
  strapiData: Awaited<ReturnType<typeof getStrapiData>>;
  strapiDefaultData: Awaited<ReturnType<typeof getStrapiDefaultData>>;
  resumePcaet: ResumePcaetCollectivite | null;
};

export const FicheCollectivitePage = ({
  collectivite: { collectivite, annuaireUrl },
  strapiData,
  strapiDefaultData,
  resumePcaet,
}: Props) => {
  const labels = listLabelsCollectivite(collectivite);
  const contenu = strapiData?.contenu;
  const indicateursGes =
    collectivite.indicateursGazEffetSerre?.map(
      (indicateur): IndicateurGes => ({
        date_valeur: indicateur.dateValeur,
        resultat: indicateur.resultat,
        identifiant: indicateur.identifiant,
        periodicite: IndicateurPeriodiciteEnum.ANNUELLE,
        source: indicateur.source,
      })
    ) ?? null;
  const hasIndicateurs =
    !!strapiDefaultData &&
    (!!collectivite.indicateurArtificialisation?.total ||
      !!indicateursGes?.length);

  const affichees: Record<FicheCollectiviteSection, boolean> = {
    'plan-climat': !!resumePcaet,
    programme:
      labels.length > 0 || collectivite.labellisations.length > 0 || !!contenu,
    indicateurs: hasIndicateurs,
  };
  const sections = FICHE_COLLECTIVITE_SECTIONS.filter(
    (section) => affichees[section]
  );

  return (
    <Section
      containerClassName="grow bg-primary-1 max-md:!py-0 md:!pt-8"
      className="max-md:px-0 !gap-6"
    >
      <Breadcrumbs
        size="sm"
        className="max-md:px-4 max-md:pt-6"
        items={[
          { label: 'Collectivités', href: '/collectivites' },
          { label: collectivite.nom ?? '' },
        ]}
      />
      <div className="grid gap-6 lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-8 items-start">
        <aside className="flex flex-col gap-4 max-lg:order-last max-md:px-4 max-md:pb-10 lg:sticky lg:top-6">
          <FicheCollectiviteResume resumePcaet={resumePcaet} labels={labels} />
          {sections.length > 1 && (
            <FicheCollectiviteSommaire
              sections={sections}
              className="max-lg:hidden"
            />
          )}
          {collectivite.active ? (
            <AccesCompte
              compact
              description={
                strapiDefaultData?.connexion?.description ??
                'Vous êtes membre de cette collectivité ?'
              }
              cta={strapiDefaultData?.connexion?.cta ?? 'Se connecter'}
              href="https://auth.territoiresentransitions.fr/login"
            />
          ) : (
            <AccesCompte
              compact
              description={
                strapiDefaultData?.inscription?.description ??
                'Faites un pas supplémentaire vers la transition écologique en créant un compte gratuit'
              }
              cta={strapiDefaultData?.inscription?.cta ?? 'Créer un compte'}
              href="https://auth.territoiresentransitions.fr/signup"
            />
          )}
        </aside>

        <div className="flex flex-col gap-12 min-w-0">
          <CollectiviteHeader
            compact
            collectivite={{
              ...collectivite,
              ...strapiData,
              type:
                natureCollectiviteToLabel[
                  collectivite.natureCollectivite ?? ''
                ] ?? collectivite.typeCollectivite,
              couvertureDefaut: strapiDefaultData?.couverture,
              annuaireUrl,
            }}
          />

          {resumePcaet && (
            <section
              id="plan-climat"
              className="scroll-mt-6 flex flex-col gap-4 max-md:px-4"
            >
              <FicheCollectiviteSectionTitre section="plan-climat" />
              <PlanClimatCard resume={resumePcaet} />
            </section>
          )}

          {affichees.programme && (
            <div className="max-md:px-4">
              <FicheCollectiviteLabellisationSection
                collectivite={collectivite}
                labels={labels}
                contenu={contenu}
              />
            </div>
          )}

          {hasIndicateurs && strapiDefaultData && (
            <section
              id="indicateurs"
              className="scroll-mt-6 flex flex-col gap-4 max-md:px-4"
            >
              <FicheCollectiviteSectionTitre section="indicateurs" />
              <IndicateursCollectivite
                defaultData={strapiDefaultData.indicateurs}
                indicateurs={{
                  artificialisation_sols:
                    collectivite.indicateurArtificialisation,
                  gaz_effet_serre: indicateursGes,
                }}
              />
            </section>
          )}
        </div>
      </div>
    </Section>
  );
};
