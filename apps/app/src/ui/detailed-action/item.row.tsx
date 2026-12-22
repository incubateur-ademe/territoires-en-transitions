import { appLabels } from '@/app/labels/catalog';
import { cn, Icon, IconValue } from '@tet/ui';
import type { JSX, ReactNode } from 'react';

const ItemIcon = ({
  icon,
  small,
}: {
  readonly icon: IconValue;
  readonly small?: boolean;
}): JSX.Element => (
  <div
    className={cn(
      'bg-primary-1 rounded-full self-start flex items-center justify-center flex-none text-primary-9',
      {
        'w-12 h-12': !small,
        'w-8 h-8': small,
      }
    )}
  >
    <Icon icon={icon} aria-hidden />
  </div>
);

const ItemLabel = ({ label }: { readonly label: string }): JSX.Element => (
  <div className="text-primary-10 text-base flex items-center gap-1">
    {appLabels.labelDeuxPoints({ label })}{' '}
  </div>
);

const Item = ({
  small,
  icon,
  label,
  children,
}: {
  readonly small?: boolean;
  readonly icon?: IconValue;
  readonly label?: string | ReactNode;
  readonly children: ReactNode;
}): JSX.Element => {
  const hasTextLabel = typeof label === 'string' && label !== '';
  return (
    <div className="text-sm leading-6 font-regular gap-4 mb-1 flex items-start">
      {icon && <ItemIcon icon={icon} small={small} />}
      <div
        className={cn('flex flex-col self-stretch', {
          'justify-center': !hasTextLabel,
        })}
      >
        {hasTextLabel ? <ItemLabel label={label} /> : label}
        {children}
      </div>
    </div>
  );
};

export { Item };
