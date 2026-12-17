import {
  etapeDemarcheEnCoursLabels,
  formatMoisAnnee,
  PcaetStatutPublicEnum,
  pcaetStatutPublicLabels,
  type EtapeDemarcheEnCours,
  type PcaetStatutPublic,
} from '@tet/domain/demarches';
import { format, parseISO } from 'date-fns';

type StatutAffiche = {
  statut: PcaetStatutPublic;
  etapeDemarche: EtapeDemarcheEnCours | null;
  dateTransmission: string | null;
  dateAdoption: string | null;
};

const avecDate = (libelle: string, date: string | null) =>
  date ? `${libelle} (${formatMoisAnnee(date)})` : libelle;

export const getLibelleStatutAffiche = ({
  statut,
  etapeDemarche,
  dateTransmission,
  dateAdoption,
}: StatutAffiche): string => {
  if (statut === PcaetStatutPublicEnum.ADOPTE) {
    return avecDate(pcaetStatutPublicLabels[statut], dateAdoption);
  }
  if (statut === PcaetStatutPublicEnum.DEMARCHE_EN_COURS && etapeDemarche) {
    return avecDate(
      etapeDemarcheEnCoursLabels[etapeDemarche],
      dateTransmission
    );
  }
  return pcaetStatutPublicLabels[statut];
};

export const formatJour = (date: string) =>
  format(parseISO(date.slice(0, 10)), 'dd/MM/yyyy');
