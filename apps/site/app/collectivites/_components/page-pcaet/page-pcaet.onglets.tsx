'use client';

import {
  Tabs,
  TabsList,
  TabsPanel,
  TabsTab,
} from '@tet/ui/design-system/TabsNext/index';
import type { Route } from 'next';
import type { ReactNode } from 'react';
import {
  PAGE_PCAET_ONGLETS,
  makePagePcaetOngletHref,
  pagePcaetOngletLabels,
  type PagePcaetOnglet,
} from './page-pcaet-onglets.utils';

export const PagePcaetOnglets = ({
  porteur,
  pcaetId,
  ongletActif,
  children,
}: {
  porteur: { code: string; nom: string };
  pcaetId: number;
  ongletActif: PagePcaetOnglet;
  children: ReactNode;
}) => (
  <Tabs dataTest="pcaet-public.onglets">
    <TabsList className="justify-start bg-transparent p-0">
      {PAGE_PCAET_ONGLETS.map((onglet) => (
        <TabsTab
          key={onglet}
          label={pagePcaetOngletLabels[onglet]}
          href={makePagePcaetOngletHref({ porteur, pcaetId, onglet }) as Route}
          isActive={onglet === ongletActif}
          dataTest={`pcaet-public.onglet-${onglet}`}
        />
      ))}
    </TabsList>
    <TabsPanel className="mt-6">{children}</TabsPanel>
  </Tabs>
);
