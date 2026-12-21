import type { PeriodeTableRow } from '@/app/indicateurs/valeurs/periodes-table/periodes-table.types';
import {
  IndicateurPeriodes,
  type IndicateurPeriode,
  type IndicateurPeriodicite,
} from '@tet/domain/indicateurs';
import type { IndicateurPeriodeData } from '../../../data/prepare-indicateur-periode-data';
import {
  prepareIndicateurTableData,
  type IndicateurTableSource,
} from '../../../table/prepare-indicateur-table-data';
import { toSourceTableRows } from '../../../table/to-source-table-rows';
import type { IndicateurActionsValue } from '../../context/indicateur-actions.context';

export type ValeursPropresSource = Readonly<{
  source: IndicateurTableSource;
  row: PeriodeTableRow;
}>;

export const toValeursPropresTable = ({
  resultats,
  objectifs,
  periodicite,
  canWrite,
  saveValeur,
}: {
  resultats: IndicateurPeriodeData;
  objectifs: IndicateurPeriodeData;
  periodicite: IndicateurPeriodicite;
  canWrite: boolean;
  saveValeur: IndicateurActionsValue['saveValeur'];
}): { periodes: IndicateurPeriode[]; sources: ValeursPropresSource[] } => {
  const { sources, periodes } = prepareIndicateurTableData(
    resultats,
    objectifs
  );
  const onSave: Parameters<typeof toSourceTableRows>[0]['onSave'] = async (
    periode,
    type,
    value
  ) => {
    if (!canWrite) return false;
    try {
      await saveValeur({
        id: resultats.valeursExistantes.find(
          (valeur) =>
            IndicateurPeriodes.key(valeur.periode) ===
            IndicateurPeriodes.key(periode)
        )?.id,
        dateValeur: periode.dateDebut,
        periodicite: periode.periodicite,
        [type]: value,
      });
      return true;
    } catch {
      return false;
    }
  };
  return {
    periodes,
    sources: sources.map((source) => ({
      source,
      row: toSourceTableRows({
        sources: [source],
        readonly: !canWrite,
        periodicite,
        onSave,
      })[0],
    })),
  };
};
