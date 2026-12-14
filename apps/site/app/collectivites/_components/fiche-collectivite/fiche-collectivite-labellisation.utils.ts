import type {
  SiteCollectivite,
  SiteLabellisation,
} from '@/site/src/trpc/trpc-client';
import {
  referentielLabelValues,
  type ReferentielLabel,
  type VueNationaleLabel,
} from '@tet/domain/demarches';

export type LabelCollectivite = VueNationaleLabel & {
  derniere: SiteLabellisation | null;
};

const getEtoiles = (
  collectivite: SiteCollectivite,
  referentiel: ReferentielLabel
) =>
  referentiel === 'cae' ? collectivite.caeEtoiles : collectivite.eciEtoiles;

export const listHistoriqueLabellisations = (
  collectivite: SiteCollectivite,
  referentiel: ReferentielLabel
): SiteLabellisation[] =>
  collectivite.labellisations
    .filter(
      (labellisation) =>
        labellisation.referentiel === referentiel &&
        labellisation.annee !== null
    )
    .sort((a, b) => (b.annee ?? 0) - (a.annee ?? 0));

export const listLabelsCollectivite = (
  collectivite: SiteCollectivite
): LabelCollectivite[] =>
  referentielLabelValues.flatMap((referentiel) => {
    const etoiles = getEtoiles(collectivite, referentiel);
    if (etoiles === null || etoiles === 0) return [];
    return [
      {
        referentiel,
        etoiles,
        derniere:
          listHistoriqueLabellisations(collectivite, referentiel)[0] ?? null,
      },
    ];
  });
