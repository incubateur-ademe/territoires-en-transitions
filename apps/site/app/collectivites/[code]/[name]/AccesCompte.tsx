'use client';

import { Button } from '@tet/ui';
import classNames from 'classnames';

type AccesCompteProps = {
  description: string;
  cta: string;
  href: string;
  compact?: boolean;
};

const AccesCompte = ({
  description,
  cta,
  href,
  compact = false,
}: AccesCompteProps) => {
  return (
    <div
      className={classNames('flex flex-col', {
        'items-center md:rounded-[10px] bg-primary-1 md:bg-white py-10 px-8 lg:p-8':
          !compact,
        'gap-3 rounded-lg border border-primary-3 bg-primary-2 p-4': compact,
      })}
    >
      <p
        className={classNames('text-primary-8 font-bold', {
          'text-center text-[18px] leading-[28px]': !compact,
          'mb-0 text-sm leading-6': compact,
        })}
      >
        {description}
      </p>
      <Button
        href={href}
        external
        size={compact ? 'sm' : undefined}
        className={classNames({
          'w-full justify-center after:hidden': compact,
        })}
      >
        {cta}
      </Button>
    </div>
  );
};

export default AccesCompte;
