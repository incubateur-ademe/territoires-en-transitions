import { GreyStar, RedStar } from '@/site/components/labellisation/Star';
import {
  ETOILES_MAX,
  getLibelleEtoiles,
  referentielLabelLabels,
  type VueNationaleLabel,
} from '@tet/domain/demarches';

const RANGS_ETOILES = Array.from({ length: ETOILES_MAX }, (_, i) => i + 1);

export const VueNationaleLabelEtoiles = ({
  label,
  className,
}: {
  label: VueNationaleLabel;
  className?: string;
}) => (
  <span
    role="img"
    aria-label={getLibelleEtoiles(label)}
    className="inline-flex gap-1"
  >
    {RANGS_ETOILES.map((rang) =>
      rang <= label.etoiles ? (
        <RedStar key={rang} className={className} />
      ) : (
        <GreyStar key={rang} className={className} />
      )
    )}
  </span>
);

type Props = {
  labels: VueNationaleLabel[];
};

export const VueNationaleLabelsEtoiles = ({ labels }: Props) =>
  labels.length === 0 ? (
    <p className="text-sm text-grey-7 mb-0">
      Pas encore labellisée sur les référentiels T.E.T.E.
    </p>
  ) : (
    <ul className="flex flex-col gap-2.5 m-0 p-0 list-none">
      {labels.map((label) => (
        <li
          key={label.referentiel}
          className="flex items-center justify-between gap-3 p-0"
        >
          <span className="text-xs font-bold uppercase text-primary-7">
            {referentielLabelLabels[label.referentiel]}
          </span>
          <VueNationaleLabelEtoiles label={label} />
        </li>
      ))}
    </ul>
  );
