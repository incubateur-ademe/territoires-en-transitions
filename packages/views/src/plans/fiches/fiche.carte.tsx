import {
  isJaugeFigee,
  StatutEnum,
  type Priorite,
  type Statut,
} from '@tet/domain/plans';
import { Card, Icon } from '@tet/ui';
import { viewsLabels } from '../../labels/catalog';
import { JaugeBar } from '../jauge/jauge.bar';
import FichePrioriteBadge from './fiche-priorite.badge';
import FicheStatutBadge from './fiche-statut.badge';

export type FicheCarteData = {
  id: number;
  titre: string | null;
  priorite: Priorite | null;
  statut: Statut | null;
  dateDebut: string | null;
  dateFin: string | null;
  pilotes: { nom: string }[];
  modifieLe: string;
  jauge: number;
  jaugeModifieeLe: string | null;
};

const FUSEAU_HORAIRE = 'Europe/Paris';

const formatMois = (date: string | null) =>
  date
    ? new Date(date).toLocaleDateString('fr-FR', {
        month: 'short',
        year: 'numeric',
        timeZone: FUSEAU_HORAIRE,
      })
    : null;

const formatJour = (date: string) =>
  new Date(date).toLocaleDateString('fr-FR', { timeZone: FUSEAU_HORAIRE });

export const FicheCarte = ({
  fiche,
  planNom,
  dataTest,
}: {
  fiche: FicheCarteData;
  planNom?: string;
  dataTest?: string;
}) => {
  const dates = viewsLabels.ficheCarteDates({
    debut: formatMois(fiche.dateDebut),
    fin: formatMois(fiche.dateFin),
  });
  const pilotes = fiche.pilotes.map(({ nom }) => nom).join(', ');

  return (
    <Card
      dataTest={dataTest}
      className="h-full gap-2 p-4 font-normal text-grey-8 shadow-none hover:shadow-none"
      header={
        (fiche.priorite || fiche.statut) && (
          <div className="flex items-center gap-3">
            {fiche.priorite && (
              <FichePrioriteBadge priorite={fiche.priorite} size="sm" />
            )}
            {fiche.statut && (
              <FicheStatutBadge statut={fiche.statut} size="sm" />
            )}
          </div>
        )
      }
      footer={
        <div className="flex flex-col gap-2 font-normal">
          {(dates || pilotes) && (
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-primary-10 min-h-5">
              {dates && (
                <span title={viewsLabels.ficheCarteDatesTitre}>
                  <Icon icon="calendar-line" size="sm" className="mr-1" />
                  {dates}
                </span>
              )}
              {dates && pilotes && <div className="w-[0.5px] h-4 bg-grey-5" />}
              {pilotes && (
                <span title={viewsLabels.ficheCartePilotes}>
                  <Icon icon="user-line" size="sm" className="mr-1" />
                  {pilotes}
                </span>
              )}
            </div>
          )}
          {fiche.statut !== StatutEnum.ABANDONNE && (
            <JaugeBar
              value={fiche.jauge}
              statut={fiche.statut}
              jaugeModifiedAt={fiche.jaugeModifieeLe}
              isDisabled={isJaugeFigee(fiche.statut)}
            />
          )}
          <div className="h-[0.5px] w-full bg-primary-3 mt-1" />
          <span className="text-xs font-medium italic text-grey-6">
            {viewsLabels.ficheCarteModifieeLe(formatJour(fiche.modifieLe))}
          </span>
        </div>
      }
    >
      <span className="text-base font-bold text-primary-9">
        {fiche.titre || viewsLabels.demarchePlanContenuFicheSansTitre}
      </span>
      {planNom && <span className="text-sm font-medium">{planNom}</span>}
    </Card>
  );
};
