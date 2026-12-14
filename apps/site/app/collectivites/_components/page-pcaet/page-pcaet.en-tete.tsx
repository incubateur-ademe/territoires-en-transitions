import { VueNationaleStatutBadge } from '@/site/app/collectivites/_components/vue-nationale/vue-nationale-statut.badge';
import {
  formatDateLongue,
  formatPeriodePcaet,
  getLibelleTerritoireCouvert,
  getPeriodePcaet,
  type PagePcaetEnTete as PagePcaetEnTeteData,
} from '@tet/domain/demarches';
import { Card } from '@tet/ui';

type Champ = { libelle: string; valeur: string };

const getTerritoireCouvert = ({
  porteur,
  territoireCouvert,
}: PagePcaetEnTeteData) => {
  const detail = getLibelleTerritoireCouvert(territoireCouvert);
  return detail ? `${porteur.nom} (${detail})` : porteur.nom;
};

const listChamps = (enTete: PagePcaetEnTeteData): Champ[] => {
  const periode = getPeriodePcaet(enTete.adopteLe);
  return [
    { libelle: 'Collectivité porteuse', valeur: enTete.porteur.nom },
    { libelle: 'Territoire couvert', valeur: getTerritoireCouvert(enTete) },
    ...(enTete.adopteLe
      ? [
          {
            libelle: 'Date d’adoption',
            valeur: formatDateLongue(enTete.adopteLe),
          },
        ]
      : []),
    ...(periode
      ? [{ libelle: 'Période', valeur: formatPeriodePcaet(periode) }]
      : []),
  ];
};

export const PagePcaetEnTete = ({
  enTete,
}: {
  enTete: PagePcaetEnTeteData;
}) => (
  <Card
    className="p-6 md:px-8 gap-3 font-normal"
    dataTest="pcaet-public.en-tete"
  >
    <div>
      <VueNationaleStatutBadge
        ligne={{
          statut: enTete.statut,
          obligation: null,
          etapeDemarche: null,
        }}
      />
    </div>
    <h1 className="mb-0 text-2xl md:text-[1.75rem] leading-tight text-primary-9">
      Plan Climat-Air-Énergie territorial de {enTete.porteur.nom}
    </h1>
    <dl className="m-0 grid grid-cols-1 gap-x-8 gap-y-3 sm:grid-cols-2 lg:grid-cols-4">
      {listChamps(enTete).map(({ libelle, valeur }) => (
        <div key={libelle} className="flex flex-col gap-0.5">
          <dt className="text-xs font-bold uppercase text-primary-7">
            {libelle}
          </dt>
          <dd className="m-0 text-sm text-primary-9">{valeur}</dd>
        </div>
      ))}
    </dl>
  </Card>
);
