import { RiCheckLine } from '@remixicon/react';
import { forwardRef, Ref } from 'react';

import { cn } from '../../utils/cn';
import { Icon } from '../Icon';
import { CheckboxProps } from './Checkbox';

export const InputCheckbox = forwardRef(
  (
    {
      checked,
      disabled,
      readOnly,
      onChange,
      variant,
      className,
      size,
      checkedColor = 'primary',
      ...props
    }: CheckboxProps,
    ref?: Ref<HTMLInputElement>
  ) => {
    const isSuccess = checkedColor === 'success';
    return (
      <div className="relative flex">
        <input
          type="checkbox"
          ref={ref}
          checked={checked ?? false}
          disabled={disabled}
          readOnly={readOnly ?? !onChange}
          onChange={onChange}
          className={cn(
            '!appearance-none shrink-0',
            'border border-solid border-grey-6 rounded',
            size === 'xs' ? 'w-4 h-4' : 'w-5 h-5',
            { 'border-transparent': checked },
            {
              'bg-primary hover:bg-primary-8':
                checked && !disabled && !isSuccess,
              // `success-3` est le vert vif de la palette : il tient le rôle du
              // survol, faute de nuance plus sombre que `success`.
              'bg-success hover:bg-success-3':
                checked && !disabled && isSuccess,
            },
            {
              'bg-primary-5': checked && disabled && !isSuccess,
              'bg-success/50': checked && disabled && isSuccess,
            },
            { 'border-grey-4': !checked && disabled },
            className
          )}
          {...props}
        />
        {checked && (
          <Icon
            icon={<RiCheckLine />}
            size={size === 'xs' ? 'xs' : 'sm'}
            className={cn('absolute text-white pointer-events-none', {
              'top-px left-px': size === 'xs',
              'top-px left-0.5': size !== 'xs',
            })}
          />
        )}
      </div>
    );
  }
);
InputCheckbox.displayName = 'InputCheckbox';
