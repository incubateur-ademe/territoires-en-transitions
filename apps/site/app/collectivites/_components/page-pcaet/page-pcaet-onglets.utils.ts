import { convertNameToSlug } from '@/site/src/utils/convertNameToSlug';

export const PAGE_PCAET_ONGLETS = [
  'diagnostic',
  'programme',
  'documents',
] as const;

export type PagePcaetOnglet = (typeof PAGE_PCAET_ONGLETS)[number];

export const PAGE_PCAET_ONGLET_PAR_DEFAUT: PagePcaetOnglet = 'diagnostic';

export const pagePcaetOngletLabels: Record<PagePcaetOnglet, string> = {
  diagnostic: 'Diagnostic et objectifs',
  programme: 'Programme d’actions',
  documents: 'Documents',
};

export const parsePagePcaetOnglet = (
  value: string | string[] | undefined
): PagePcaetOnglet =>
  PAGE_PCAET_ONGLETS.find((onglet) => onglet === value) ??
  PAGE_PCAET_ONGLET_PAR_DEFAUT;

type PagePcaetUrlInput = {
  porteur: { code: string; nom: string };
  pcaetId: number;
};

const makePagePcaetPath = ({ porteur, pcaetId }: PagePcaetUrlInput) =>
  `/collectivites/${porteur.code}/${convertNameToSlug(
    porteur.nom
  )}/pcaet/${pcaetId}`;

export const makePagePcaetUrl = ({
  onglet,
  ...input
}: PagePcaetUrlInput & { onglet?: PagePcaetOnglet }) =>
  onglet && onglet !== PAGE_PCAET_ONGLET_PAR_DEFAUT
    ? makePagePcaetOngletHref({ ...input, onglet })
    : makePagePcaetPath(input);

export const makePagePcaetOngletHref = ({
  onglet,
  ...input
}: PagePcaetUrlInput & { onglet: PagePcaetOnglet }) =>
  `${makePagePcaetPath(input)}?onglet=${onglet}`;
