import { OPEN_SOUS_INDICATEURS_KEY_SEARCH_PARAMETER } from '@/app/app/paths';
import {
  listVisibleRows,
  toggleRowKey,
} from '@/app/indicateurs/sous-indicateurs/sous-indicateurs-table-expansion.rules';
import type { SousIndicateurTableRow } from '@/app/indicateurs/sous-indicateurs/sous-indicateurs-table.rules';
import { parseAsArrayOf, parseAsString, useQueryState } from 'nuqs';
import { useMemo } from 'react';

type SousIndicateurRowsExpansion = Readonly<{
  visibleRows: readonly SousIndicateurTableRow[];
  isExpanded: (rowKey: string) => boolean;
  toggle: (rowKey: string) => void;
}>;

export const useSousIndicateurRowsExpansion = (
  rows: readonly SousIndicateurTableRow[]
): SousIndicateurRowsExpansion => {
  const [openRowKeys, setOpenRowKeys] = useQueryState(
    OPEN_SOUS_INDICATEURS_KEY_SEARCH_PARAMETER,
    parseAsArrayOf(parseAsString).withDefault([])
  );
  const expandedRowKeys = useMemo(
    () => new Set<string>(openRowKeys),
    [openRowKeys]
  );
  const visibleRows = useMemo(
    () => listVisibleRows({ rows, expandedRowKeys }),
    [rows, expandedRowKeys]
  );

  return {
    visibleRows,
    isExpanded: (rowKey) => expandedRowKeys.has(rowKey),
    toggle: (rowKey) =>
      void setOpenRowKeys((previous) => [
        ...toggleRowKey({ expandedRowKeys: new Set(previous), rowKey }),
      ]),
  };
};
