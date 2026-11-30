import {
  AvancementObjectifEtat,
  computeAvancementObjectif,
  IndicateurObjectif,
  pickDepart,
  pickDernier,
  pickObjectifAHorizon,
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

const ETATS_EN_RETARD: AvancementObjectifEtat[] = [
  'en-retard',
  'en-recul',
  'echeance-manquee',
];
const ETATS_ATTEINT: AvancementObjectifEtat[] = [
  'atteint',
  'echeance-atteinte',
];

type IndicateurRaccourci = Pick<
  IndicateurObjectif,
  'favori' | 'resultats' | 'objectifs' | 'departDepot' | 'piloteUserIds'
>;

/**
 * L'indicateur répond-il au raccourci ? Le rythme vers l'objectif se juge à
 * l'horizon choisi, comme la barre de chemin parcouru de la carte.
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
  const etat = () =>
    computeAvancementObjectif({
      depart: pickDepart(points, indicateur.departDepot),
      dernier,
      cible,
      anneeCourante,
    })?.etat;

  switch (raccourci) {
    case 'mes-indicateurs':
      return userId !== null && indicateur.piloteUserIds.includes(userId);
    case 'en-retard': {
      const etatCourant = etat();
      return etatCourant !== undefined && ETATS_EN_RETARD.includes(etatCourant);
    }
    case 'objectif-atteint': {
      const etatCourant = etat();
      if (etatCourant !== undefined) {
        return ETATS_ATTEINT.includes(etatCourant);
      }
      // sans départ distinct du dernier résultat, le rythme ne se calcule pas,
      // mais une cible exactement atteinte se reconnaît sans sens de variation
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
