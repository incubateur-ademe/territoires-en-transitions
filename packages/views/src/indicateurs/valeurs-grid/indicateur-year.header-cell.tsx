import { viewsLabels } from '../../labels/catalog';
import { Badge, cn, Tooltip } from '@tet/ui';
import { JSX, memo } from 'react';
import { IndicateurValeurPeriodeHeaderCell } from './indicateur-valeur-periode.header-cell';
import { ReferenceYearField } from './reference-year/reference-year-field';

type IndicateurYearHeaderCellProps = {
  year: number | null;
  colSpan?: number;
  isReference?: boolean;
  displayedYears?: readonly number[];
  onReferenceYearChange?: (year: number) => void;
};

type YearHeaderLabelProps = Pick<
  IndicateurYearHeaderCellProps,
  'year' | 'isReference' | 'displayedYears' | 'onReferenceYearChange'
>;

const YearHeaderLabel = ({
  year,
  isReference,
  displayedYears = [],
  onReferenceYearChange,
}: YearHeaderLabelProps): JSX.Element => {
  if (isReference) {
    return (
      <>
        <Tooltip label={viewsLabels.indicateurAnneeReferenceChamp}>
          <Badge
            title={viewsLabels.indicateurAnneeReferenceAbbreviation}
            size="xs"
            className="mr-1"
          />
        </Tooltip>
        {onReferenceYearChange !== undefined ? (
          <ReferenceYearField
            year={year}
            years={displayedYears}
            onReferenceYearChange={onReferenceYearChange}
          />
        ) : (
          <span>
            {year === null
              ? viewsLabels.indicateurAnneeReferencePlaceholder
              : year}
          </span>
        )}
      </>
    );
  }

  if (year === null) {
    return <span>{viewsLabels.indicateurAnneeReferencePlaceholder}</span>;
  }

  return <span>{year}</span>;
};

export const IndicateurYearHeaderCell = memo(
  ({
    year,
    colSpan = 1,
    isReference = false,
    displayedYears,
    onReferenceYearChange,
  }: IndicateurYearHeaderCellProps): JSX.Element => {
    return (
      <IndicateurValeurPeriodeHeaderCell
        colSpan={colSpan}
        className={cn(isReference && 'w-60 min-w-48')}
        label={
          <YearHeaderLabel
            year={year}
            isReference={isReference}
            displayedYears={displayedYears}
            onReferenceYearChange={onReferenceYearChange}
          />
        }
      />
    );
  }
);

IndicateurYearHeaderCell.displayName = 'IndicateurYearHeaderCell';
