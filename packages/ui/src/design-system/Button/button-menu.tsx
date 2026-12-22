import { RiArrowDownSLine } from '@remixicon/react';
import {
  autoUpdate,
  flip,
  FloatingFocusManager,
  FloatingPortal,
  offset,
  Placement,
  size,
  useClick,
  useDismiss,
  useFloating,
  useHover,
  UseHoverProps,
  useInteractions,
} from '@floating-ui/react';
import Link, { LinkProps } from 'next/link';
import { cloneElement, KeyboardEventHandler, useState } from 'react';

import { flushSync } from 'react-dom';
import { useOpenState } from '../../hooks/use-open-state';
import { cn } from '../../utils/cn';
import { OpenState } from '../../utils/types';
import { Icon, IconValue } from '../Icon';
import { Tooltip } from '../Tooltip';
import { Button } from './Button';
import { ButtonProps, ButtonSize } from './types';

export const MenuSeparator = Symbol('menu-separator');

/**
 * Métrique des items, quand le menu suit la taille du bouton qui l'ouvre
 * (`menu.itemSize`). Seul `xs` resserre : c'est la taille à laquelle un item de
 * référence dépasse visiblement le bouton dont il dépend.
 */
const menuItemSizeClassnames: Record<ButtonSize, string> = {
  xs: 'gap-2 py-1 px-2 text-xs',
  sm: 'gap-3 py-2 px-3 text-sm',
  md: 'gap-3 py-2 px-3 text-sm',
  xl: 'gap-3 py-2 px-3 text-sm',
};

type MenuItem = {
  label: string | React.ReactNode;
  onClick?: React.MouseEventHandler<HTMLElement>;
  icon?: IconValue;
  /** True par défaut */
  isVisible?: boolean;
  // item désactivé (les liens désactivés sont masqués)
  disabled?: boolean;
  // texte pour une infobulle
  tooltip?: string;
  variant?: 'default' | 'destructive';
  // si présent, rend un lien au lieu d'un bouton
  href?: LinkProps['href'];
};
export type MenuAction = MenuItem | typeof MenuSeparator;

type Props = {
  menu: {
    /** Classe CSS à appliquer au container du menu */
    className?: string;
    /** Actions du menu */
    actions?: MenuAction[];
    /** Contenu à afficher au début du menu */
    startContent?: React.ReactNode;
    /** Contenu à afficher à la fin du menu */
    endContent?: React.ReactNode;
    /** Rend le composant controllable */
    openState?: OpenState;
    /** Ouvre le menu au hover */
    hoverConfig?: UseHoverProps;
    /** Placement du menu par rapport au bouton */
    placement?: Placement;
    /** Désactive le flip du menu
     * qui fait que le placement change si le placement d'origine
     * est trop proche du bord de l'écran */
    disableFlip?: boolean;
    /**
     * Cale les items sur cette taille de bouton. À donner quand le menu et son
     * bouton forment un même objet visuel (cf. `SplitButton`) ; sans ça, les
     * items gardent la métrique de référence du menu, quelle que soit la taille
     * du bouton qui l'ouvre.
     */
    itemSize?: ButtonSize;
    /**
     * Écart entre le menu et son bouton, en pixels (8 par défaut). À resserrer
     * quand le menu et son bouton forment un même objet visuel (cf.
     * `SplitButton`), pour qu'on lise le menu comme le prolongement du bouton.
     */
    offset?: number;
  };
  /** Affiche une flèche signalant l'ouverture du menu */
  withArrow?: boolean;
} & ButtonProps;

const handleActionNavigation: KeyboardEventHandler<HTMLDivElement> = (
  event
) => {
  if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') {
    return;
  }

  const items = Array.from(
    event.currentTarget.querySelectorAll<HTMLElement>(
      ':scope > button:enabled, :scope > a[href]:not([aria-disabled="true"])'
    )
  );
  const currentIndex = items.findIndex((item) => item === event.target);
  if (currentIndex < 0) {
    return;
  }

  event.preventDefault();
  event.stopPropagation();
  const direction = event.key === 'ArrowDown' ? 1 : -1;
  const nextIndex = (currentIndex + direction + items.length) % items.length;
  items[nextIndex].focus();
};

export const ButtonMenu = ({ menu, withArrow, children, ...props }: Props) => {
  const {
    openState,
    className: menuClassName,
    placement,
    hoverConfig,
    actions,
    startContent,
    endContent,
    disableFlip,
    itemSize,
    offset: menuOffset = 8,
  } = menu;
  const { isOpen, setIsOpen } = useOpenState(openState);

  const [maxHeight, setMaxHeight] = useState(0);

  const { refs, context, x, y, strategy } = useFloating<HTMLElement>({
    open: isOpen,
    onOpenChange: (open, _event, reason) => {
      setIsOpen(open);
      if (!open && reason === 'escape-key') {
        refs.domReference.current?.focus();
      }
    },
    whileElementsMounted: autoUpdate,
    placement: placement ?? 'bottom-end',
    middleware: [
      offset(menuOffset),
      disableFlip ? undefined : flip(),
      size({
        apply({ availableHeight }) {
          // https://floating-ui.com/docs/size
          flushSync(() => setMaxHeight(availableHeight));
        },
      }),
    ],
  });

  const { getReferenceProps, getFloatingProps } = useInteractions([
    useClick(context),
    useDismiss(context),
    useHover(context, hoverConfig ?? { enabled: false }),
  ]);

  return (
    <>
      {cloneElement(
        <Button {...props}>
          {(children || withArrow) && (
            <>
              {children}
              {withArrow && (
                <Icon
                  icon={<RiArrowDownSLine />}
                  size="sm"
                  className={cn('ml-1 transition-all', {
                    'rotate-180': isOpen,
                  })}
                />
              )}
            </>
          )}
        </Button>,
        getReferenceProps({
          ref: refs.setReference,
          'aria-expanded': isOpen,
          'aria-controls': isOpen ? context.floatingId : undefined,
        })
      )}
      {isOpen && (
        <FloatingPortal>
          <FloatingFocusManager
            context={context}
            modal={false}
            returnFocus={false}
          >
            <div
              {...getFloatingProps({
                ref: refs.setFloating,
                id: context.floatingId,
                style: {
                  position: strategy,
                  top: y,
                  left: x,
                  maxHeight: maxHeight - 16,
                },
                className: cn(
                  'max-w-64 relative overflow-y-auto flex flex-col gap-2 p-2 border border-grey-2 rounded-md bg-white shadow z-dropdown',
                  menuClassName
                ),
              })}
            >
              {startContent}
              {actions && (
                <div
                  className="flex flex-col"
                  onKeyDown={handleActionNavigation}
                >
                  {actions.map((action, index) =>
                    action === MenuSeparator ? (
                      <MenuActionSeparator key={index} />
                    ) : (
                      <MenuActionItem
                        key={
                          typeof action.label === 'string'
                            ? action.label
                            : index.toString()
                        }
                        {...action}
                        size={itemSize}
                        onClick={(e) => {
                          // Restore focus before the action so an editor or dialog
                          // opened by it can take focus without losing it again.
                          refs.domReference.current?.focus();
                          setIsOpen(false);
                          action.onClick?.(e);
                        }}
                      />
                    )
                  )}
                </div>
              )}
              {endContent && (
                <>
                  <div className="h-px mx-2 bg-grey-3 last:hidden" />
                  {endContent}
                </>
              )}
            </div>
          </FloatingFocusManager>
        </FloatingPortal>
      )}
    </>
  );
};

const MenuActionSeparator = () => <div className="h-px m-2 bg-grey-4" />;

const MenuActionItem = ({
  icon,
  label,
  onClick,
  isVisible = true,
  disabled,
  tooltip,
  variant = 'default',
  href,
  size = 'md',
}: MenuItem & { size?: ButtonSize }) => {
  if (!isVisible || (href && disabled)) {
    return null;
  }

  const className = cn(
    'flex items-baseline text-left rounded',
    menuItemSizeClassnames[size],
    variant === 'destructive'
      ? 'text-error-1 hover:bg-error-2'
      : 'text-primary-9 hover:bg-primary-1',
    disabled && 'opacity-60 hover:bg-transparent'
  );

  const content = (
    <>
      {icon && (
        <Icon
          aria-hidden="true"
          icon={icon}
          size={size === 'xs' ? 'xs' : 'sm'}
          className="-mt-0.5"
        />
      )}
      {label}
    </>
  );

  const element = href ? (
    <Link
      href={href}
      className={className}
      onClick={onClick}
      aria-disabled={disabled}
    >
      {content}
    </Link>
  ) : (
    <button className={className} onClick={onClick} disabled={disabled}>
      {content}
    </button>
  );

  return tooltip ? <Tooltip label={tooltip}>{element}</Tooltip> : element;
};
