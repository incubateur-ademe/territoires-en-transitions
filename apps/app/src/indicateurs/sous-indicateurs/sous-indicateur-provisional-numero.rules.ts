import type { IndicateurDetaille } from '@tet/domain/indicateurs';
import { toSousIndicateurLabel } from './sous-indicateurs-table.rules';

export const toSousIndicateurLabels = (
  enfants: readonly Pick<IndicateurDetaille, 'titre' | 'titreCourt'>[]
): string[] => enfants.map(toSousIndicateurLabel);

export const findFreeProvisionalNumero = ({
  siblingLabels,
  toProvisionalLabel,
}: {
  siblingLabels: readonly string[];
  toProvisionalLabel: (numero: number) => string;
}): number => {
  const takenLabels = new Set(siblingLabels);
  const findFrom = (numero: number): number =>
    takenLabels.has(toProvisionalLabel(numero)) ? findFrom(numero + 1) : numero;
  return findFrom(siblingLabels.length + 1);
};
