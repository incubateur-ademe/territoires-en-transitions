import { RiCheckDoubleLine } from '@remixicon/react';
import { toLocaleFixed } from '@/app/utils/to-locale-fixed';
import { Icon, IconValue } from '@tet/ui';
import classNames from 'classnames';
import { JSX } from 'react';

type ScoreDisplayProps = {
  score: number | null;
  scoreMax?: number | null;
  percent?: boolean;
  icon?: IconValue;
  iconColor?: string;
  legend?: string;
  size?: 'xs' | 'sm';
  bold?: 'value' | 'legend' | 'all' | undefined;
  className?: string;
};

/**
 * Affichage du score réalisé sur le score total possible
 */

const ScoreShow = ({
  score,
  scoreMax,
  percent = false,
  icon,
  legend,
  size,
  bold,
  className,
}: ScoreDisplayProps): JSX.Element => {
  return (
    <div
      className={classNames(
        'flex items-center',
        score !== null &&
          scoreMax !== null &&
          (scoreMax !== undefined || percent)
          ? 'visible'
          : 'invisible',
        {
          'text-xs': size === 'xs',
          'text-sm': size === 'sm',
          'text-base': size === undefined,
          className,
        }
      )}
    >
      {icon ? (
        <Icon icon={icon} className="mr-1.5 text-primary" />
      ) : (
        <Icon icon={<RiCheckDoubleLine />} className="mr-1.5 text-success" />
      )}

      <div>
        <span
          className={classNames('whitespace-pre-wrap', {
            'font-bold': bold === 'legend' || bold === 'all',
          })}
        >
          {legend ? `${legend}\u00A0: ` : '\u00A0'}
        </span>
        <span
          className={classNames({
            'font-bold': bold === 'value' || bold === 'all',
          })}
        >
          {percent
            ? `${toLocaleFixed((score ?? 0) * 100, 1)}\u00A0%`
            : `${toLocaleFixed(score ?? 0, 2)} / ${toLocaleFixed(
                scoreMax ?? 0,
                2
              )} point${scoreMax ?? 0 > 1 ? 's' : ''}`}
        </span>
      </div>
    </div>
  );
};

export default ScoreShow;
