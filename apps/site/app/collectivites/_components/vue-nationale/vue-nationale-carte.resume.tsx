import {
  getMentionCouverture,
  getMentionPrecedent,
  getPhraseLabels,
  getPhrasePcaet,
  VueNationaleModeEnum,
  type VueNationaleMode,
  type VueNationalePcaetLigne,
} from '@tet/domain/demarches';
import { Button } from '@tet/ui';
import Link from 'next/link';
import {
  getFicheUrl,
  getLienPcaet,
  getNatureLabel,
} from './vue-nationale-ligne.utils';
import { VueNationaleStatutBadge } from './vue-nationale-statut.badge';

const formatPopulation = Intl.NumberFormat('fr', { maximumFractionDigits: 0 });

type Props = {
  ligne: VueNationalePcaetLigne;
  mode: VueNationaleMode;
  onClose: () => void;
};

export const VueNationaleCarteResume = ({ ligne, mode, onClose }: Props) => {
  const estModePcaet = mode === VueNationaleModeEnum.PCAET;
  const ficheUrl = getFicheUrl(ligne);
  const lienPcaet = estModePcaet ? getLienPcaet(ligne) : null;
  const mentionCouverture = getMentionCouverture(ligne.epciCouvertes);
  const mentionPrecedent = estModePcaet
    ? getMentionPrecedent(ligne.precedent)
    : null;
  const details = [
    ligne.nature ? getNatureLabel(ligne.nature) : null,
    ligne.population !== null
      ? `${formatPopulation.format(ligne.population)} habitants`
      : null,
  ].filter(Boolean);

  return (
    <section
      aria-label={`Résumé : ${ligne.nom}`}
      className="flex flex-col gap-2 w-[300px] max-w-full px-4 py-3.5 rounded-xl bg-white shadow-[0_6px_20px_rgba(0,0,0,0.18)]"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex flex-col gap-0.5">
          <span className="font-bold text-primary-9">{ligne.nom}</span>
          {details.length > 0 && (
            <span className="text-xs text-grey-7">{details.join(' · ')}</span>
          )}
        </div>
        <Button
          variant="grey"
          size="xs"
          icon="close-line"
          title="Fermer le résumé"
          aria-label="Fermer le résumé"
          onClick={onClose}
        />
      </div>
      {estModePcaet && (
        <VueNationaleStatutBadge ligne={ligne} className="self-start" />
      )}
      <p className="text-sm text-grey-9 mb-0">
        {estModePcaet ? getPhrasePcaet(ligne) : getPhraseLabels(ligne.labels)}
      </p>
      {mentionPrecedent && (
        <p className="text-sm text-grey-8 mb-0">{mentionPrecedent}</p>
      )}
      {estModePcaet && mentionCouverture && ligne.epciCouvertes && (
        <p className="text-sm text-grey-9 mb-0">
          <span className="font-semibold">{mentionCouverture}</span>
          {` : ${ligne.epciCouvertes.map(({ nom }) => nom).join(', ')}.`}
        </p>
      )}
      <div className="flex flex-wrap gap-4">
        <Link
          href={ficheUrl}
          className="text-sm font-bold text-primary-7 bg-none hover:underline"
        >
          Voir la fiche
        </Link>
        {lienPcaet && (
          <Link
            href={lienPcaet.href}
            className="text-sm font-bold text-primary-7 bg-none hover:underline"
          >
            {lienPcaet.libelle}
          </Link>
        )}
      </div>
    </section>
  );
};
