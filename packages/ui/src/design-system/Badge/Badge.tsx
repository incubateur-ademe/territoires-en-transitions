import { RiCloseCircleLine } from '@remixicon/react';
import classNames from 'classnames';

import { Icon, IconSize, IconValue } from '../Icon';

import {
  variantClassNames,
  type ColorVariant,
  type SizeVariant,
  type TypeVariant,
} from '@tet/design-tokens';
import { forwardRef } from 'react';
import { cn } from '../../utils/cn';

/** Taille de l'icône associée à chaque taille de badge (échelles indépendantes) */
const iconSizeBySize: Record<SizeVariant, IconSize> = {
  xs: '2xs',
  sm: 'xs',
  md: 'sm',
};

export type BadgeProps = {
  /** Id pour les tests e2e */
  dataTest?: string;
  /** Libellé affiché dans le badge */
  title?: React.ReactNode;
  /** Variant */
  variant?: ColorVariant;
  /** Type de badge */
  type?: TypeVariant;
  /** Taille du badge */
  size?: SizeVariant;
  /** Icône à afficher dans le badge */
  icon?: IconValue;
  /** Position de l'icon dans le badge, à droite par défaut */
  iconPosition?: 'left' | 'right';
  /** Classnames appliquées directement sur l'icône */
  iconClassname?: string;
  /** Appelée lors du clic sur le bouton "Fermer". Ne pas spécifier pour masquer le bouton. */
  onClose?: () => void;
  /** Pour désactiver les interactions */
  disabled?: boolean;
  /** Permet de surcharger les styles du container */
  className?: string;
  /** Restreint le titre à une seule ligne, true par défaut */
  trim?: boolean;
  /** Met le texte du badge en majuscules */
  uppercase?: boolean;
};

/** Affiche un badge */
export const Badge = forwardRef<HTMLDivElement, BadgeProps>(
  (
    {
      title,
      onClose,
      variant = 'default',
      type = 'solid',
      size = 'md',
      icon,
      iconPosition = 'right',
      iconClassname,
      disabled,
      className,
      trim = true,
      uppercase = true,
      dataTest,
    },
    ref
  ) => {
    const styles = variantClassNames[variant][type];

    return (
      <div
        data-test={`Badge-${dataTest}`}
        ref={ref}
        className={cn(
          styles.background,
          styles.border,
          'flex items-center gap-1 max-w-max h-fit px-3 py-1 border border-solid rounded-md',
          {
            'flex-row-reverse': iconPosition === 'left',
            'px-1 py-0.5': size === 'xs',
            'px-1.5 py-0.5': size === 'sm',
            'px-2 py-1': size === 'md',
          },
          className
        )}
      >
        {(!!title || onClose) && (
          <div className="flex items-center gap-1">
            {!!title && (
              <span
                className={classNames(
                  styles.text,
                  'font-bold leading-4 text-left',
                  {
                    'line-clamp-1': trim,
                    'text-[0.625rem] leading-none': size === 'xs',
                    'text-xs': size === 'sm',
                    'text-sm': size === 'md',
                    uppercase,
                  }
                )}
              >
                {title}
              </span>
            )}

            {onClose && !disabled && (
              <div
                className="flex rounded-full cursor-pointer"
                onClick={(evt) => {
                  evt.stopPropagation();
                  onClose?.();
                }}
              >
                <Icon
                  icon={<RiCloseCircleLine />}
                  size={iconSizeBySize[size]}
                  className={cn(styles.icon)}
                />
              </div>
            )}
          </div>
        )}

        {icon && (
          <Icon
            icon={icon}
            size={iconSizeBySize[size]}
            className={cn(styles.icon, iconClassname)}
          />
        )}
      </div>
    );
  }
);

Badge.displayName = 'Badge';
