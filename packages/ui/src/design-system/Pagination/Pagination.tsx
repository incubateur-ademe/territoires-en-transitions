import { RiArrowLeftSLine, RiArrowRightSLine } from '@remixicon/react';
import classNames from 'classnames';
import { uiLabels } from '@tet/ui/labels/catalog';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Button } from '../Button';
import PaginationPageButton from './PaginationPageButton';
import { calculatePaginationArray } from './utils';

const COMPACT_BREAKPOINT = 992;

type PaginationProps = {
  /** Page sélectionnée */
  selectedPage: number;
  /** Nombre total d'élements */
  nbOfElements: number;
  /** Nombre d'éléments par page */
  maxElementsPerPage: number;
  /** Indique l'élément vers lequel scroller après le changement de page */
  idToScrollTo?: string;
  /** Détecte le changement de page sélectionnée */
  onChange?: (selectedPage: number) => void;
  /** Force le format compact (sinon détecté automatiquement via la largeur du container) */
  small?: boolean;
  /** Classnames custom */
  className?: string;
};

/**
 * Composant pagination
 */
export const Pagination = ({
  selectedPage,
  nbOfElements,
  maxElementsPerPage,
  idToScrollTo,
  onChange,
  small,
  className,
}: PaginationProps) => {
  const containerRef = useRef<HTMLElement>(null);
  const [containerIsNarrow, setContainerIsNarrow] = useState(false);

  const isCompact = small ?? containerIsNarrow;
  const nbOfPages = Math.ceil(nbOfElements / maxElementsPerPage);
  const isPaginationVisible = nbOfElements > maxElementsPerPage;

  const pageButtons = calculatePaginationArray({
    isCompact,
    nbOfPages,
    currentPage: selectedPage,
  });

  const handleChangePage = useCallback(
    (page: number): void => {
      onChange?.(page);
      if (idToScrollTo) {
        document.getElementById(idToScrollTo)?.scrollIntoView();
      }
    },
    [onChange, idToScrollTo]
  );

  useEffect(() => {
    if (small !== undefined) return;

    // Mesurer l'espace disponible, pas la largeur des boutons qui dépend
    // elle-même du mode compact et empêche le retour au mode large.
    const container = containerRef.current?.parentElement;
    if (!container) return;

    const observer = new ResizeObserver((entries) => {
      const width = entries[0]?.contentRect.width ?? 0;
      setContainerIsNarrow(width < COMPACT_BREAKPOINT);
    });

    observer.observe(container);
    return () => observer.disconnect();
  }, [small, isPaginationVisible]);

  return isPaginationVisible ? (
    <nav
      ref={containerRef}
      className={classNames('flex w-fit gap-6', className)}
    >
      <Button
        icon={<RiArrowLeftSLine />}
        variant="outlined"
        size="xs"
        title={uiLabels.pagePrecedente}
        onClick={() => handleChangePage(selectedPage - 1)}
        disabled={selectedPage === 1}
      >
        {!isCompact && uiLabels.precedent}
      </Button>

      <div className="flex gap-3">
        {pageButtons.map((pageNum, i) => (
          <PaginationPageButton
            key={i}
            pageNumber={pageNum}
            isSelected={selectedPage === pageNum}
            onClick={() => !!pageNum && handleChangePage(pageNum)}
          />
        ))}
      </div>

      <Button
        icon={<RiArrowRightSLine />}
        iconPosition="right"
        variant="outlined"
        size="xs"
        title={uiLabels.pageSuivante}
        onClick={() => handleChangePage(selectedPage + 1)}
        disabled={selectedPage === nbOfPages}
      >
        {!isCompact && uiLabels.suivant}
      </Button>
    </nav>
  ) : null;
};
