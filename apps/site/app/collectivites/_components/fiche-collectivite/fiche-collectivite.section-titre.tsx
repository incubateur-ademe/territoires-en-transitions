import {
  ficheCollectiviteSectionTitres,
  type FicheCollectiviteSection,
} from './fiche-collectivite-sections.utils';

export const FicheCollectiviteSectionTitre = ({
  section,
}: {
  section: FicheCollectiviteSection;
}) => (
  <h2 className="mb-0 text-2xl text-primary-9">
    {ficheCollectiviteSectionTitres[section]}
  </h2>
);
