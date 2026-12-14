import { VueNationaleStatutBadge } from '@/site/app/collectivites/_components/vue-nationale/vue-nationale-statut.badge';
import Section from '@/site/components/sections/Section';
import { fetchCollection } from '@/site/src/strapi/strapi';
import { PcaetStatutPublicEnum } from '@tet/domain/demarches';
import { Badge, Button, Icon } from '@tet/ui';
import Image from 'next/image';
import type { ActualiteCategorie } from '../actus/utils';

const CATEGORIE_ACTUS_PCAET = 'PCAET';

const getActusPcaetHref = async () => {
  try {
    const { data } = await fetchCollection<ActualiteCategorie>(
      'actualites-categories',
      [
        ['filters[nom][$eqi]', CATEGORIE_ACTUS_PCAET],
        ['fields[0]', 'nom'],
      ]
    );
    const categorie = data?.[0];
    return categorie ? `/actus?c=${categorie.documentId}` : '/actus';
  } catch {
    return '/actus';
  }
};

const ExemplePcaet = () => (
  <div
    aria-hidden
    className="relative hidden lg:block shrink-0 w-[440px] self-stretch"
  >
    <Image
      src="/demarche-pcaet/france-silhouette.svg"
      alt=""
      width={239}
      height={230}
      className="absolute right-10 top-[17px]"
    />
    <Icon
      icon="map-pin-2-fill"
      size="lg"
      className="absolute left-[320px] top-[132px] text-secondary-1 drop-shadow-[0_2px_4px_rgba(0,0,0,0.35)]"
    />
    <div className="absolute left-[88px] top-[62px] w-[206px] flex flex-col gap-1.5 px-3.5 py-3 rounded-[10px] bg-white shadow-[0_10px_30px_rgba(0,0,0,0.3)]">
      <span className="text-sm leading-5 font-bold text-primary-9">
        Grenoble-Alpes-Métropole
      </span>
      <VueNationaleStatutBadge
        ligne={{
          statut: PcaetStatutPublicEnum.ADOPTE,
          etapeDemarche: null,
          obligation: null,
        }}
        libelle="PCAET adopté"
        className="self-start"
      />
      <span className="text-xs leading-4 text-grey-8">
        Plan Climat 2020-2026
      </span>
    </div>
  </div>
);

export const DemarchePcaetConsultationSection = async () => {
  const actusPcaetHref = await getActusPcaetHref();

  return (
    <Section
      className="pb-16 border-b border-primary-3"
      containerClassName="pt-0"
    >
      <div className="relative flex items-center min-h-[264px] rounded-[20px] overflow-hidden bg-[radial-gradient(120%_160%_at_100%_0%,theme(colors.primary.8)_0%,theme(colors.primary.9)_45%,theme(colors.primary.10)_100%)]">
        <div className="relative z-[1] flex-1 flex flex-col items-start gap-3 px-6 py-8 lg:px-12 lg:py-9 text-white">
          <Badge
            variant="custom"
            size="sm"
            uppercase={false}
            title="Consultation ouverte à tous"
            iconPosition="left"
            icon={
              <span
                aria-hidden
                className="shrink-0 size-[7px] rounded-full bg-secondary-1"
              />
            }
            className="gap-2 px-2.5 rounded-full bg-white/[0.12] border-white/25 text-white"
          />
          <h2 className="mb-0 text-white text-[1.75rem] leading-9">
            Découvrez le Plan Climat de votre territoire
          </h2>
          <p className="mb-0 max-w-[620px] text-base text-primary-3">
            Votre collectivité s’est-elle dotée d’un Plan Climat ? Découvrez ses
            objectifs pour le climat, l’air et l’énergie, et les actions prévues
            près de chez vous.
          </p>
          <div className="flex flex-wrap gap-3 mt-2">
            <Button
              variant="white"
              icon="search-line"
              href="/collectivites?vue=carte"
            >
              Rechercher un PCAET
            </Button>
            <Button
              variant="outlined"
              href={actusPcaetHref}
              className="!bg-transparent !text-white !border-white hover:!bg-white/10"
            >
              Voir les actualités PCAET
            </Button>
          </div>
        </div>
        <ExemplePcaet />
      </div>
    </Section>
  );
};
