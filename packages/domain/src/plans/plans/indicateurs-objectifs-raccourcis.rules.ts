import {
  AvancementObjectifEtat,
  computeAvancementObjectif,
  computeTendanceObjectif,
  IndicateurObjectif,
  isTendanceLisible,
  pickDepart,
  pickDernier,
  pickObjectifAHorizon,
  TendanceObjectifEtat,
} from './indicateurs-objectifs.rules';

/**
 * Les raccourcis du bloc « Indicateurs et objectifs » qui se calculent sur la
 * carte elle-même. « Liés à mes actions » n'en est pas : il pose le filtre de
 * personne pilote des fiches.
 */
export const INDICATEURS_OBJECTIFS_RACCOURCIS = [
  'en-retard',
  'mes-indicateurs',
  'objectif-atteint',
  'a-mettre-a-jour',
  'sans-objectif',
  'favoris',
] as const;

export type IndicateursObjectifsRaccourci =
  (typeof INDICATEURS_OBJECTIFS_RACCOURCIS)[number];

/**
 * Au-delà de cet écart avec l'année courante, le dernier résultat est daté. Les
 * résultats sont des millésimes, sans date de saisie : l'écart se compte en
 * années civiles (en 2026, un dernier résultat de 2023 ou avant est daté).
 */
export const ANCIENNETE_MAX_DERNIER_RESULTAT = 2;

type Verdict = TendanceObjectifEtat | AvancementObjectifEtat;

const VERDICTS_EN_RETARD: Verdict[] = [
  'insuffisante',
  'eloigne',
  'echeance-manquee',
];
const VERDICTS_ATTEINT: Verdict[] = ['atteint', 'echeance-atteinte'];

type IndicateurRaccourci = Pick<
  IndicateurObjectif,
  'favori' | 'resultats' | 'objectifs' | 'departDepot' | 'piloteUserIds'
>;

/**
 * L'indicateur répond-il au raccourci ? Le verdict est celui de la carte, à
 * l'horizon choisi : la tendance tant que l'échéance est à venir, puis le
 * verdict de l'échéance.
 */
export function matchRaccourci(
  indicateur: IndicateurRaccourci,
  raccourci: IndicateursObjectifsRaccourci,
  {
    userId,
    horizon,
    anneeCourante,
  }: { userId: string | null; horizon: number; anneeCourante: number }
): boolean {
  const points = indicateur.resultats?.points ?? [];
  const dernier = pickDernier(points);
  const cible = pickObjectifAHorizon(indicateur.objectifs, horizon);
  const depart = pickDepart(points, indicateur.departDepot);
  const avancement = () =>
    computeAvancementObjectif({ depart, dernier, cible, anneeCourante });
  const verdict = (): Verdict | undefined =>
    isTendanceLisible({ depart, dernier, cible, anneeCourante })
      ? computeTendanceObjectif({ points, depart, cible })?.etat
      : avancement()?.etat;

  switch (raccourci) {
    case 'mes-indicateurs':
      return userId !== null && indicateur.piloteUserIds.includes(userId);
    case 'en-retard': {
      const courant = verdict();
      return courant !== undefined && VERDICTS_EN_RETARD.includes(courant);
    }
    case 'objectif-atteint': {
      const courant = verdict();
      if (courant !== undefined && VERDICTS_ATTEINT.includes(courant)) {
        return true;
      }
      // trop peu de résultats pour une tendance : le chemin parcouru suffit
      const chemin = avancement()?.chemin;
      if (chemin !== undefined) {
        return chemin >= 1;
      }
      // sans départ distinct du dernier résultat, une cible exactement
      // atteinte se reconnaît sans sens de variation
      return (
        dernier !== null && cible !== null && dernier.valeur === cible.valeur
      );
    }
    case 'a-mettre-a-jour':
      return (
        dernier === null ||
        dernier.annee < anneeCourante - ANCIENNETE_MAX_DERNIER_RESULTAT
      );
    case 'sans-objectif':
      return indicateur.objectifs.length === 0;
    case 'favoris':
      return indicateur.favori;
  }
}

/** Les indicateurs qui répondent à tous les raccourcis choisis. */
export function filterByRaccourcis<T extends IndicateurRaccourci>(
  indicateurs: readonly T[],
  raccourcis: readonly IndicateursObjectifsRaccourci[],
  contexte: { userId: string | null; horizon: number; anneeCourante: number }
): T[] {
  return indicateurs.filter((indicateur) =>
    raccourcis.every((raccourci) =>
      matchRaccourci(indicateur, raccourci, contexte)
    )
  );
}
