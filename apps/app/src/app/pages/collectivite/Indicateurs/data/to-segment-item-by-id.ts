import { toRootChildColorOf } from '@/app/indicateurs/sous-indicateurs/sous-indicateurs-colors';
import type { IndicateurDetaille } from '@tet/domain/indicateurs';

export type SegmentItem = { id: number; name: string; color: string };

type SousIndicateur = Pick<
  IndicateurDetaille,
  'id' | 'titre' | 'titreCourt' | 'identifiantReferentiel'
>;

const byIdentifiantReferentiel = (
  { identifiantReferentiel: leftIdentifiant }: SousIndicateur,
  { identifiantReferentiel: rightIdentifiant }: SousIndicateur
): number => {
  const hasBothIdentifiants =
    leftIdentifiant !== null && rightIdentifiant !== null;
  if (!hasBothIdentifiants) {
    return 0;
  }
  return leftIdentifiant.localeCompare(rightIdentifiant);
};

export const toSegmentItemById = (
  sousIndicateurs: readonly SousIndicateur[]
): Map<number, SegmentItem> => {
  const colorOf = toRootChildColorOf(sousIndicateurs.map(({ id }) => id));
  return new Map(
    sousIndicateurs
      .toSorted(byIdentifiantReferentiel)
      .map(({ id, titreCourt, titre }) => [
        id,
        { id, name: titreCourt ?? titre, color: colorOf(id) },
      ])
  );
};
