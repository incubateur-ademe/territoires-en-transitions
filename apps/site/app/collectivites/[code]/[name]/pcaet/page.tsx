import { getPcaetApplicable } from '@/site/app/collectivites/_components/page-pcaet/get-page-pcaet';
import { makePagePcaetUrl } from '@/site/app/collectivites/_components/page-pcaet/page-pcaet-onglets.utils';
import { isPcaetPublicLaunched } from '@/site/src/utils/is-pcaet-public-launched';
import { notFound, redirect } from 'next/navigation';

const CODE_MAX_LENGTH = 20;

const PcaetApplicablePage = async ({
  params,
}: {
  params: Promise<{ code: string; name: string }>;
}) => {
  if (!(await isPcaetPublicLaunched())) notFound();

  const { code, name } = await params;
  if (code.length > CODE_MAX_LENGTH) notFound();
  const applicable = await getPcaetApplicable(code);

  redirect(
    applicable
      ? makePagePcaetUrl({
          porteur: applicable.porteur,
          pcaetId: applicable.id,
        })
      : `/collectivites/${encodeURIComponent(code)}/${encodeURIComponent(name)}`
  );
};

export default PcaetApplicablePage;
