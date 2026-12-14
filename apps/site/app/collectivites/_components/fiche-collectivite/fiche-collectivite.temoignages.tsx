import type { Temoignage } from '@/site/src/strapi/types';
import { Card } from '@tet/ui';

export const FicheCollectiviteTemoignages = ({
  temoignages,
}: {
  temoignages: Temoignage[];
}) =>
  temoignages.length === 0 ? null : (
    <Card
      className="p-6 md:px-8 gap-4 font-normal border-orange-1"
      dataTest="fiche-collectivite.temoignages"
    >
      <p className="mb-0 font-bold text-orange-1">Ils ont dit...</p>
      {temoignages.map(({ id, temoignage, auteur, role }) => (
        <figure key={id} className="m-0 flex flex-col gap-2">
          <blockquote className="m-0 text-lg leading-7 text-primary-10">
            « {temoignage} »
          </blockquote>
          <figcaption className="flex flex-col text-sm">
            <span className="font-bold text-primary-9">{auteur}</span>
            {!!role && <span className="italic text-grey-7">{role}</span>}
          </figcaption>
        </figure>
      ))}
    </Card>
  );
