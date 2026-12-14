export const FICHE_COLLECTIVITE_SECTIONS = [
  'plan-climat',
  'programme',
  'indicateurs',
] as const;

export type FicheCollectiviteSection =
  (typeof FICHE_COLLECTIVITE_SECTIONS)[number];

export const ficheCollectiviteSommaireLabels: Record<
  FicheCollectiviteSection,
  string
> = {
  'plan-climat': 'Plan Climat',
  programme: 'Programme T.E.T.E',
  indicateurs: 'Indicateurs locaux',
};

export const ficheCollectiviteSectionTitres: Record<
  FicheCollectiviteSection,
  string
> = {
  'plan-climat': 'Plan Climat',
  programme: 'Labellisation T.E.T.E et réalisations',
  indicateurs: 'Indicateurs locaux',
};
