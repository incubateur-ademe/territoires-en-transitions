import type { ColorVariant } from '@tet/design-tokens';
import type { DemarchePcaetVulnerabiliteNiveau } from '@tet/domain/demarches';

export const DEMARCHE_PCAET_VULNERABILITE_NIVEAU_VARIANTS: Record<
  DemarchePcaetVulnerabiliteNiveau,
  ColorVariant
> = {
  non_concerne: 'grey',
  faible: 'success',
  moyen: 'warning',
  fort: 'error',
};
