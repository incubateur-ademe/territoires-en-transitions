'use server';

import { getCollectivitesALaUne } from '@/site/app/collectivites/utils';
import { isPcaetPublicLaunched } from '@/site/src/utils/is-pcaet-public-launched';
import { Metadata } from 'next';
import { listVueNationale } from './_components/vue-nationale/list-vue-nationale.cache';
import { VueNationalePage } from './_components/vue-nationale/vue-nationale.page';
import CollectivitesPage from './collectivites.page';

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: (await isPcaetPublicLaunched())
      ? 'Collectivités : carte et liste'
      : 'Collectivités',
  };
}

const Collectivite = async () => {
  if (await isPcaetPublicLaunched()) {
    return <VueNationalePage lignes={await listVueNationale()} />;
  }

  const collectivitesStrapi = await getCollectivitesALaUne();

  return <CollectivitesPage collectivitesStrapi={collectivitesStrapi} />;
};

export default Collectivite;
