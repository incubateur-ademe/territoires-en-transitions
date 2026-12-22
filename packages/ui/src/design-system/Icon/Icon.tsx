import {
  cloneElement,
  forwardRef,
  HTMLAttributes,
  JSX,
  ReactElement,
  Ref,
} from 'react';
import { cn } from '../../utils/cn';

export type IconSize = '2xs' | 'xs' | 'sm' | 'md' | 'lg' | 'xl' | '2xl';

/** `icon={<RiLeafLine />}` (https://remixicon.com/), ou un rendu personnalisé */
export type IconValue =
  | ReactElement<{ className?: string; width?: string; height?: string }>
  | ((className: string) => JSX.Element);

/**
 * Place un SVG Remix (1em) comme l'était le glyphe de la police remixicon :
 * chasse de 1.0417em et bas du glyphe 0.15em sous la ligne de base, arrondi
 * au pixel comme le navigateur arrondit la descente d'une police.
 */
export const remixGlyphClassName =
  'inline-block align-[calc(-1*round(0.15em,1px))] mx-[calc(1em/48)]';

type IconProps = {
  icon: IconValue;
  size?: IconSize;
  className?: string;
} & HTMLAttributes<HTMLSpanElement>;

export const Icon = forwardRef(
  (
    { icon, size = 'md', className, ...props }: IconProps,
    ref?: Ref<HTMLSpanElement>
  ) => {
    const sizeClassnames = {
      // 12px
      'h-3 w-3': size === '2xs',
      // 14px
      'h-3.5 w-3.5': size === 'xs',
      // 16px
      'h-4 w-4': size === 'sm',
      // 20px
      'h-5 w-5': size === 'md',
      // 24px
      'h-6 w-6': size === 'lg',
      // 28px
      'h-7 w-7': size === 'xl',
      // 32px
      'h-8 w-8': size === '2xl',
    };

    if (typeof icon === 'function') {
      return icon(cn(sizeClassnames, className));
    }

    // Le SVG mesure 1em : sa taille suit la font-size du span, comme le
    // glyphe de la police remixicon qu'il remplace.
    return (
      <span
        {...props}
        ref={ref}
        className={cn(
          'font-normal text-center',
          sizeClassnames,
          {
            'text-[0.75rem] leading-[0.75rem]': size === '2xs',
            'text-[0.875rem] leading-[0.875rem]': size === 'xs',
            'text-[1rem] leading-[1rem]': size === 'sm',
            'text-[1.25rem] leading-[1.25rem]': size === 'md',
            'text-[1.5rem] leading-[1.5rem]': size === 'lg',
            'text-[1.75rem] leading-[1.75rem]': size === 'xl',
            'text-[2rem] leading-[2rem]': size === '2xl',
          },
          className
        )}
      >
        {cloneElement(icon, {
          width: '1em',
          height: '1em',
          className: cn(remixGlyphClassName, icon.props.className),
        })}
      </span>
    );
  }
);
Icon.displayName = 'Icon';
