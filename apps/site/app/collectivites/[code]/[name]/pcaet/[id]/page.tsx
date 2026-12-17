import { getPagePcaetEnTete } from '@/site/app/collectivites/_components/page-pcaet/get-page-pcaet';
import {
  makePagePcaetUrl,
  parsePagePcaetOnglet,
} from '@/site/app/collectivites/_components/page-pcaet/page-pcaet-onglets.utils';
import { PagePcaetPage } from '@/site/app/collectivites/_components/page-pcaet/page-pcaet.page';
import { isPcaetPublicLaunched } from '@/site/src/utils/is-pcaet-public-launched';
import { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';

type Params = Promise<{ code: string; name: string; id: string }>;
type SearchParams = Promise<{ onglet?: string | string[] }>;

const parsePcaetId = (id: string) => {
  const pcaetId = Number(id);
  return Number.isSafeInteger(pcaetId) && pcaetId > 0 ? pcaetId : null;
};

const loadEnTete = async (id: string) => {
  if (!(await isPcaetPublicLaunched())) return null;
  const pcaetId = parsePcaetId(id);
  return pcaetId === null ? null : getPagePcaetEnTete(pcaetId);
};

export async function generateMetadata({
  params,
}: {
  params: Params;
}): Promise<Metadata> {
  const enTete = await loadEnTete((await params).id);
  return enTete ? { title: `${enTete.titre} : ${enTete.porteur.nom}` } : {};
}

const PcaetPage = async ({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) => {
  const { code, id } = await params;
  const enTete = await loadEnTete(id);
  if (!enTete) notFound();

  const onglet = parsePagePcaetOnglet((await searchParams).onglet);
  if (enTete.porteur.code !== code) {
    redirect(
      makePagePcaetUrl({
        porteur: enTete.porteur,
        pcaetId: enTete.id,
        onglet,
      })
    );
  }

  return <PagePcaetPage enTete={enTete} onglet={onglet} />;
};

export default PcaetPage;
