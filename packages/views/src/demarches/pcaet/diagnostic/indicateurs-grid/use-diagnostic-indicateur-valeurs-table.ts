'use client';

import {
  deriveReferenceYearFromIndicateurValeurYears,
  PCAET_DIAGNOSTIC_INDICATEURS_REQUIRED_OBJECTIF_YEARS,
} from '@tet/domain/demarches';
import { IndicateurPeriodes } from '@tet/domain/indicateurs';
import { useCallback, useMemo, useState } from 'react';
import { type IndicateurTableRow } from '../../../../indicateurs/valeurs-grid/types';
import type { IndicateurValeursTableMeta } from '../../../../indicateurs/valeurs-grid/utils';
import type { DiagnosticIndicateurTableEdition } from '../diagnostic.edition';
import type { DiagnosticIndicateurTable } from './indicateur-tab.layout';
import {
  buildDiagnosticIndicateurTableRows,
  buildDiagnosticIndicateurValeurInput,
} from './diagnostic-indicateur-table.adapter';

const OBJECTIF_YEARS = PCAET_DIAGNOSTIC_INDICATEURS_REQUIRED_OBJECTIF_YEARS;

type DiagnosticIndicateurValeursTable = {
  rows: IndicateurTableRow[];
  years: number[];
  referenceYear: number | null;
  unit: string;

  onReferenceYearChange?: (year: number) => void;
} & IndicateurValeursTableMeta;

export const useDiagnosticIndicateurValeursTable = ({
  table,
  edition,
}: {
  table: DiagnosticIndicateurTable;
  edition: DiagnosticIndicateurTableEdition | undefined;
}): DiagnosticIndicateurValeursTable => {
  const isReadonly = edition === undefined;
  const mutateIndicateurValeurs = edition?.updateIndicateurValeurs;
  const mutateIndicateurApplicable = edition?.setIndicateurApplicable;
  const setReferenceYear = edition?.setReferenceYear;

  const updateIndicateurValeurs = useCallback<
    IndicateurValeursTableMeta['updateIndicateurValeurs']
  >(
    async (input) => {
      if (mutateIndicateurValeurs === undefined) return false;
      try {
        await mutateIndicateurValeurs({
          valeurs: [buildDiagnosticIndicateurValeurInput(input)],
        });
        return true;
      } catch {
        return false;
      }
    },
    [mutateIndicateurValeurs]
  );

  const setIndicateurApplicable = useCallback<
    IndicateurValeursTableMeta['setIndicateurApplicable']
  >(
    async (input) => {
      if (mutateIndicateurApplicable === undefined) return false;
      try {
        await mutateIndicateurApplicable(input);
        return true;
      } catch {
        return false;
      }
    },
    [mutateIndicateurApplicable]
  );

  const rows = useMemo(
    () => buildDiagnosticIndicateurTableRows(table),
    [table]
  );
  const derivedReferenceYear = useMemo(
    () =>
      deriveReferenceYearFromIndicateurValeurYears({
        resultYears: rows.flatMap((row) =>
          row.indicateurValeurs.map((valeur) =>
            IndicateurPeriodes.toAnnualYearFromHistoricalDate(
              valeur.periodicite,
              valeur.dateValeur,
              'Diagnostic PCAET'
            )
          )
        ),
      }),
    [rows]
  );

  const [referenceYearOverride, setReferenceYearOverride] = useState<
    number | null
  >(null);

  const referenceYear = referenceYearOverride ?? derivedReferenceYear ?? null;

  /**
   * Référence stable : sinon chaque rendu recrée ce tableau, ce qui invalide
   * la mémoïsation des colonnes en aval (`useListIndicateurValeursTableColumns`)
   * et fait remonter toutes les cellules à chaque rendu — la bascule
   * d'applicabilité, entre autres, perdait alors sa transition CSS (montée à
   * neuf = pas d'état précédent depuis lequel transitionner).
   */
  const years = useMemo(
    () =>
      referenceYear === null
        ? [...OBJECTIF_YEARS]
        : [referenceYear, ...OBJECTIF_YEARS],
    [referenceYear]
  );

  const unit = rows[0]?.indicateurDefinition.unite;

  /**
   * L'année affichée passe tout de suite à `nextYear` : le serveur ne stocke
   * pas l'année de référence, il ne peut donc pas la confirmer quand le tableau
   * est encore vierge. Il ne reste qu'à lui faire suivre les valeurs déjà
   * saisies.
   */
  const onReferenceYearChange = useCallback(
    (nextYear: number) => {
      if (setReferenceYear === undefined) return;
      setReferenceYearOverride(nextYear);

      if (referenceYear === null || referenceYear === nextYear) {
        return;
      }

      void setReferenceYear({
        indicateurIds: rows.map((row) => row.indicateurId),
        fromYear: referenceYear,
        toYear: nextYear,
      });
    },
    [referenceYear, rows, setReferenceYear]
  );

  return {
    updateIndicateurValeurs,
    setIndicateurApplicable,
    rows,
    years,
    referenceYear,
    unit,
    onReferenceYearChange: isReadonly ? undefined : onReferenceYearChange,
  };
};
