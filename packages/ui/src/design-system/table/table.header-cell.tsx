import { RiArrowDownSFill, RiArrowUpSFill } from '@remixicon/react';
import { ReactNode } from 'react';
import { cn } from '../../utils/cn';
import { Icon, IconValue } from '../Icon';

type Props = Omit<React.ThHTMLAttributes<HTMLTableCellElement>, 'title'> & {
  sortFn?: () => void;
  /**
   * Le sens du tri en cours, quand c'est cette colonne qui l'ordonne.
   *
   * Sans lui, les deux chevrons se dessinent à l'identique et rien ne dit
   * laquelle des colonnes trie, ni dans quel sens : un tri chronologique et son
   * inverse se ressemblent alors exactement.
   *
   * `null` ou absent : la colonne est triable mais ne trie pas.
   */
  sortDirection?: 'asc' | 'desc' | null;
  icon?: IconValue;
  /** Accepte un noeud pour accoler au libellé une infobulle ou un indicateur. */
  title?: ReactNode;
  titleClassName?: string;
  /** Pins the cell on horizontal scroll (typically the first column). */
  pinnedLeft?: boolean;
  /**
   * Alignement du contenu de l'en-tête. Un `th` est centré par défaut en HTML,
   * ce qui ne convient presque jamais à un tableau : le design-system aligne à
   * gauche, et les colonnes qui veulent autre chose le disent ici.
   */
  align?: 'left' | 'center' | 'right';
  /** Composant de filtre (Select, Input, etc.) affiché sous le titre. */
  filter?: ReactNode;
  /** ClassName du conteneur du filtre (row du dessous) */
  filterClassName?: string;
};

/**
 * Le conteneur est un `flex` : `text-*` ne suffit pas à placer l'icône et le
 * libellé dans la largeur du `th`, il faut aussi les justifier.
 */
const alignClassNames: Record<NonNullable<Props['align']>, string> = {
  left: 'text-left justify-start',
  center: 'text-center justify-center',
  right: 'text-right justify-end',
};

export const pinnedLeftClassName =
  'sticky left-0 z-10 bg-inherit shadow-[1px_0_0_0] shadow-grey-3';

/** Header cell for tables with predefined optional sorting, icon and filter */
export const TableHeaderCell = ({
  sortFn,
  sortDirection,
  icon,
  className,
  title,
  titleClassName,
  filter,
  filterClassName,
  pinnedLeft,
  align = 'left',
  children,
  ...props
}: Props) => {
  return (
    <th
      {...props}
      aria-sort={
        sortFn && sortDirection
          ? sortDirection === 'asc'
            ? 'ascending'
            : 'descending'
          : undefined
      }
      className={cn(
        'px-4 py-3 text-sm text-grey-9 font-medium leading-none align-top',
        { [pinnedLeftClassName]: pinnedLeft },
        className,
        pinnedLeft && 'bg-white'
      )}
    >
      <div className={cn('flex flex-col', filter && 'gap-2')}>
        <div className={cn('flex items-center gap-2', alignClassNames[align])}>
          {icon && (
            <Icon
              icon={icon}
              size={children ? 'sm' : 'md'}
              className={cn({ 'm-auto': !children && !title })}
            />
          )}
          {title !== null && title !== undefined && (
            <span className={cn('uppercase', titleClassName)}>{title}</span>
          )}
          {children}
          {sortFn && (
            <div
              // En haut de la cellule : un titre sur plusieurs lignes ne fait
              // pas descendre les chevrons.
              className="flex flex-col self-start ml-auto cursor-pointer"
              onClick={sortFn}
            >
              <Icon
                icon={<RiArrowUpSFill />}
                className={cn(
                  '-mb-0.5 flex items-center justify-center !h-3 !w-3 text-[0.75rem]',
                  // Le chevron inactif s'efface au lieu de disparaître : la
                  // colonne reste visiblement triable dans les deux sens.
                  sortDirection === 'desc' && 'text-grey-5'
                )}
              />
              <Icon
                icon={<RiArrowDownSFill />}
                className={cn(
                  '-mt-0.5 flex items-center justify-center !h-3 !w-3 text-[0.75rem]',
                  sortDirection === 'asc' && 'text-grey-5'
                )}
              />
            </div>
          )}
        </div>
        {filter && (
          <div className={cn('normal-case font-normal', filterClassName)}>
            {filter}
          </div>
        )}
      </div>
    </th>
  );
};
