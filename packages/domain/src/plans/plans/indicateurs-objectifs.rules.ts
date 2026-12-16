import { isNil } from 'es-toolkit';
import { PCAET_ORDRE_REGLEMENTAIRES_SUIVI } from '../../demarches/pcaet/diagnostic/demarche-pcaet-diagnostic.config';
import { deriveReferenceYearFromIndicateurValeurYears } from '../../demarches/pcaet/diagnostic/demarche-pcaet-diagnostic.rules';
import {
  IndicateurPeriodicite,
  IndicateurPeriodiciteEnum,
} from '../../indicateurs/indicateur/indicateur-periodicite.schema';
import { SOURCES_TRAJECTOIRE } from '../../indicateurs/trajectoires/indicateur-source.enum';
import { normalizeIndicateurReferenceObjectifs } from '../../indicateurs/valeurs/indicateur-reference-objectif.rules';
import { IndicateurPeriodes } from '../../indicateurs/valeurs/indicateur-periodes';
import { maskDernierResultat } from '../../indicateurs/valeurs/mask-dernier-resultat.rules';
import { computeProgression } from '../../indicateurs/valeurs/progression.rules';

/** Valeur d'un indicateur pour la collectivité du plan, avec sa source éventuelle */
export type LigneValeurIndicateurObjectif = {
  periodicite: IndicateurPeriodicite;
  dateValeur: string;
  resultat: number | null;
  objectif: number | null;
  // `null` pour une valeur saisie par la collectivité
  metadonneeId: number | null;
  sourceId: string | null;
  sourceLibelle: string | null;
  ordreAffichage: number | null;
  dateVersion: string | null;
};

export type IndicateurObjectifHorizon = { annee: number; valeur: number };

/**
 * D'où vient un résultat affiché : le dépôt PCAET du plan, sinon la
 * collectivité, sinon l'open data. Le choix se fait année par année.
 */
export type IndicateurResultatsSource =
  | { type: 'collectivite' }
  | { type: 'depot-pcaet' }
  | { type: 'open-data'; libelle: string };

export type IndicateurResultat = {
  dateValeur: string;
  valeur: number;
  source: IndicateurResultatsSource;
};

export type IndicateurResultats = {
  points: IndicateurResultat[];
};

/**
 * Pourquoi un indicateur est dans la liste : réglementaire du dépôt PCAET du
 * plan, lié à une fiche ou à un axe du plan, ou les deux.
 */
export type IndicateurObjectifSource = 'reglementaire' | 'plan';

export type IndicateurObjectif = {
  id: number;
  identifiantReferentiel: string | null;
  titre: string;
  unite: string;
  precision: number;
  periodicite: IndicateurPeriodicite;
  favori: boolean;
  resultats: IndicateurResultats | null;
  objectifs: IndicateurObjectifHorizon[];
  sources: IndicateurObjectifSource[];
  /** Le résultat de l'année de référence du dépôt PCAET, pour un réglementaire */
  departDepot: IndicateurValeurAnnee | null;
  /** Une trajectoire SNBC existe : la page de l'indicateur permet de s'y comparer */
  hasTrajectoireSnbc: boolean;
};

/** Les horizons proposés au choix, ceux des objectifs du dépôt PCAET. */
export const INDICATEURS_OBJECTIFS_HORIZONS = [2030, 2036, 2050] as const;

export type IndicateursObjectifsHorizon =
  (typeof INDICATEURS_OBJECTIFS_HORIZONS)[number];

const isFiniteNumber = (value: number | null | undefined): value is number =>
  !isNil(value) && Number.isFinite(value);

// comparaison de chaînes ISO : la plus récente en premier
const compareRecentFirst = (a: string | null, b: string | null) =>
  (b ?? '').localeCompare(a ?? '');

const compareOrdreSource = (
  a: LigneValeurIndicateurObjectif,
  b: LigneValeurIndicateurObjectif
) => {
  const ordreA = a.ordreAffichage ?? Number.POSITIVE_INFINITY;
  const ordreB = b.ordreAffichage ?? Number.POSITIVE_INFINITY;
  if (ordreA !== ordreB) {
    return ordreA < ordreB ? -1 : 1;
  }
  return (a.sourceId ?? '').localeCompare(b.sourceId ?? '');
};

const isTrajectoire = (sourceId: string | null) =>
  (SOURCES_TRAJECTOIRE as readonly string[]).includes(sourceId ?? '');

/**
 * Les résultats à la périodicité de l'indicateur, choisis date par date : le
 * dépôt PCAET du plan (`depot`, annuel) d'abord, sinon la saisie de la
 * collectivité, sinon l'open data, à l'`ordreAffichage` minimal parmi les
 * sources qui ont une valeur à cette date. La récence d'une source ne compte
 * pas : une donnée saisie l'emporte toujours sur l'open data. Les trajectoires
 * (SNBC…) ne sont pas des résultats observés et sont écartées.
 *
 * `maskDernierResultatCollectivite` retire le dernier résultat de la
 * collectivité (indicateur confidentiel, lecteur sans droit). Sa date reste
 * vide : la remplir par l'open data ferait croire qu'elle n'a rien saisi.
 */
export function pickResultats(
  lignes: LigneValeurIndicateurObjectif[],
  periodicite: IndicateurPeriodicite,
  {
    maskDernierResultatCollectivite = false,
    depot = [],
  }: {
    maskDernierResultatCollectivite?: boolean;
    depot?: LigneValeurDepot[];
  } = {}
): IndicateurResultats | null {
  const resultats = lignes.filter(
    (l) =>
      l.periodicite === periodicite &&
      isFiniteNumber(l.resultat) &&
      !isTrajectoire(l.sourceId)
  );
  const saisies = resultats.filter((l) => l.metadonneeId === null);
  const collectivite = maskDernierResultatCollectivite
    ? maskDernierResultat(saisies).filter((l) => isFiniteNumber(l.resultat))
    : saisies;
  const datesMasquees = new Set(
    saisies.filter((l) => !collectivite.includes(l)).map((l) => l.dateValeur)
  );

  const parDate = new Map<string, IndicateurResultat>();
  const retenir = (point: IndicateurResultat) => {
    if (!parDate.has(point.dateValeur)) {
      parDate.set(point.dateValeur, point);
    }
  };

  // le dépôt ne porte que des valeurs annuelles
  if (periodicite === IndicateurPeriodiciteEnum.ANNUELLE) {
    depot.forEach((l) => {
      if (isFiniteNumber(l.resultat)) {
        retenir({
          dateValeur: l.dateValeur,
          valeur: l.resultat,
          source: { type: 'depot-pcaet' },
        });
      }
    });
  }
  toPoints(collectivite, { type: 'collectivite' }).forEach(retenir);
  resultats
    .filter((l) => l.metadonneeId !== null && !datesMasquees.has(l.dateValeur))
    .toSorted(
      (a, b) =>
        compareOrdreSource(a, b) ||
        compareRecentFirst(a.dateVersion, b.dateVersion) ||
        (b.metadonneeId ?? 0) - (a.metadonneeId ?? 0)
    )
    .forEach((l) =>
      retenir({
        dateValeur: l.dateValeur,
        valeur: l.resultat as number,
        source: {
          type: 'open-data',
          libelle: l.sourceLibelle ?? l.sourceId ?? '',
        },
      })
    );

  if (!parDate.size) {
    return null;
  }
  return {
    points: [...parDate.values()].toSorted((a, b) =>
      a.dateValeur.localeCompare(b.dateValeur)
    ),
  };
}

// Une date saisie plusieurs fois garde la version la plus récente.
const toPoints = (
  lignes: LigneValeurIndicateurObjectif[],
  source: IndicateurResultatsSource
): IndicateurResultat[] => {
  const parDate = new Map<string, LigneValeurIndicateurObjectif>();
  lignes
    .toSorted(
      (a, b) =>
        compareRecentFirst(a.dateVersion, b.dateVersion) ||
        (b.metadonneeId ?? 0) - (a.metadonneeId ?? 0)
    )
    .forEach((l) => {
      if (!parDate.has(l.dateValeur)) {
        parDate.set(l.dateValeur, l);
      }
    });
  return [...parDate.values()].map((l) => ({
    dateValeur: l.dateValeur,
    valeur: l.resultat as number,
    source,
  }));
};

const toObjectifs = (
  lignes: Pick<LigneValeurIndicateurObjectif, 'dateValeur' | 'objectif'>[]
): IndicateurObjectifHorizon[] =>
  normalizeIndicateurReferenceObjectifs(
    lignes.flatMap((l) =>
      isFiniteNumber(l.objectif)
        ? [{ dateValeur: l.dateValeur, valeur: l.objectif }]
        : []
    )
  )
    .map(({ horizon, valeur }) => ({
      annee: Number(IndicateurPeriodes.serialize(horizon)),
      valeur,
    }))
    .toSorted((a, b) => a.annee - b.annee);

/**
 * Les objectifs retenus, un par année : celui du dépôt PCAET du plan d'abord,
 * sinon celui saisi par la collectivité. Les objectifs open data, trajectoires
 * SNBC comprises, ne sont jamais retenus : la carte suit les engagements de la
 * collectivité, la SNBC se compare sur la page de l'indicateur.
 */
export function pickObjectifs(
  lignes: LigneValeurIndicateurObjectif[],
  depot: LigneValeurDepot[] = []
): IndicateurObjectifHorizon[] {
  const parAnnee = new Map<number, IndicateurObjectifHorizon>();
  [
    ...toObjectifs(depot),
    ...toObjectifs(lignes.filter((l) => l.metadonneeId === null)),
  ].forEach((objectif) => {
    if (!parAnnee.has(objectif.annee)) {
      parAnnee.set(objectif.annee, objectif);
    }
  });
  return [...parAnnee.values()].toSorted((a, b) => a.annee - b.annee);
}

/** Une trajectoire SNBC a au moins un objectif pour cet indicateur. */
export function hasTrajectoireSnbc(
  lignes: LigneValeurIndicateurObjectif[]
): boolean {
  return lignes.some(
    (l) => isTrajectoire(l.sourceId) && isFiniteNumber(l.objectif)
  );
}

/** Une valeur annuelle d'un indicateur saisie dans le dépôt PCAET. */
export type LigneValeurDepot = {
  dateValeur: string;
  resultat: number | null;
  objectif: number | null;
};

/**
 * Ce que le dépôt PCAET apporte à un indicateur réglementaire : ses objectifs,
 * et le résultat de l'année de référence du diagnostic comme départ. L'année
 * de référence n'est pas stockée : c'est la dernière année de résultat révolue
 * qui n'est pas un horizon d'objectif, comme dans le dépôt.
 */
export function buildDepot(
  lignes: LigneValeurDepot[],
  anneeCourante: number
): {
  departDepot: IndicateurValeurAnnee | null;
  objectifs: IndicateurObjectifHorizon[];
} {
  const resultats = lignes.flatMap((l) =>
    isFiniteNumber(l.resultat)
      ? [{ annee: Number(l.dateValeur.slice(0, 4)), valeur: l.resultat }]
      : []
  );
  const anneeReference = deriveReferenceYearFromIndicateurValeurYears({
    resultYears: resultats.map(({ annee }) => annee),
    currentYear: anneeCourante,
  });
  return {
    departDepot:
      resultats.find(({ annee }) => annee === anneeReference) ?? null,
    objectifs: toObjectifs(lignes),
  };
}

/** L'objectif retenu pour un horizon : le dernier fixé jusqu'à cet horizon. */
export function pickObjectifAHorizon(
  objectifs: IndicateurObjectifHorizon[],
  horizon: number
): IndicateurObjectifHorizon | null {
  return objectifs.filter(({ annee }) => annee <= horizon).at(-1) ?? null;
}

/** Le prochain horizon, année courante comprise, sinon le dernier. */
export function getHorizonParDefaut(
  anneeCourante: number
): IndicateursObjectifsHorizon {
  return (
    INDICATEURS_OBJECTIFS_HORIZONS.find((h) => h >= anneeCourante) ??
    INDICATEURS_OBJECTIFS_HORIZONS[INDICATEURS_OBJECTIFS_HORIZONS.length - 1]
  );
}

/**
 * L'ordre du bloc : d'abord celui que la collectivité a choisi (`ordrePlan`),
 * puis les indicateurs qui ont des résultats à montrer, enfin ceux qui n'en ont
 * aucun. Dans chacun de ces deux groupes, les réglementaires dans l'ordre du
 * dépôt PCAET, puis les autres par titre. Un identifiant absent de `ordrePlan`
 * n'a pas de place choisie.
 */
export function sortIndicateursObjectifs<
  T extends Pick<
    IndicateurObjectif,
    'id' | 'titre' | 'sources' | 'identifiantReferentiel' | 'resultats'
  >
>(
  indicateurs: readonly T[],
  ordrePlan: readonly number[] = [],
  ordreReglementaires: readonly string[] = PCAET_ORDRE_REGLEMENTAIRES_SUIVI
): T[] {
  const rang = (indicateur: T): [number, number] => {
    const choisi = ordrePlan.indexOf(indicateur.id);
    if (choisi !== -1) {
      return [0, choisi];
    }
    // une carte « Aucun résultat saisi » passe après toutes les courbes
    const sansResultat = (indicateur.resultats?.points.length ?? 0) === 0;
    const groupe = sansResultat ? 2 : 0;
    const reglementaire = indicateur.identifiantReferentiel
      ? ordreReglementaires.indexOf(indicateur.identifiantReferentiel)
      : -1;
    if (indicateur.sources.includes('reglementaire') && reglementaire !== -1) {
      return [groupe + 1, reglementaire];
    }
    return [groupe + 2, 0];
  };

  return indicateurs.toSorted((a, b) => {
    const [tierA, rangA] = rang(a);
    const [tierB, rangB] = rang(b);
    if (tierA !== tierB) {
      return tierA - tierB;
    }
    if (rangA !== rangB) {
      return rangA - rangB;
    }
    return a.titre.localeCompare(b.titre, 'fr');
  });
}

/** Une valeur datée à l'année : départ ou dernier résultat d'un indicateur. */
export type IndicateurValeurAnnee = {
  annee: number;
  valeur: number;
  /** Date complète du résultat, absente pour une valeur de dépôt sans date */
  dateValeur?: string;
};

const getAnneeResultat = ({ dateValeur }: IndicateurResultat) =>
  Number(dateValeur.slice(0, 4));

const toValeurAnnee = (
  point: IndicateurResultat | undefined
): IndicateurValeurAnnee | null =>
  point
    ? {
        annee: getAnneeResultat(point),
        valeur: point.valeur,
        dateValeur: point.dateValeur,
      }
    : null;

// deux résultats de la même année se départagent à la date complète
const estPosterieur = (
  valeur: IndicateurValeurAnnee,
  reference: IndicateurValeurAnnee
) =>
  valeur.annee !== reference.annee
    ? valeur.annee > reference.annee
    : valeur.dateValeur !== undefined &&
      reference.dateValeur !== undefined &&
      valeur.dateValeur > reference.dateValeur;

/**
 * La valeur de départ : celle du dépôt PCAET quand elle est connue (année de
 * référence du diagnostic), sinon le premier résultat de la série affichée.
 */
export function pickDepart(
  points: IndicateurResultat[],
  departDepot: IndicateurValeurAnnee | null = null
): IndicateurValeurAnnee | null {
  return departDepot ?? toValeurAnnee(points[0]);
}

/** Le dernier résultat de la série affichée. */
export function pickDernier(
  points: IndicateurResultat[]
): IndicateurValeurAnnee | null {
  return toValeurAnnee(points.at(-1));
}

export type AvancementObjectifEtat =
  | 'a-l-heure'
  | 'en-retard'
  | 'en-recul'
  | 'atteint'
  | 'echeance-atteinte'
  | 'echeance-manquee';

export type AvancementObjectif = {
  depart: IndicateurValeurAnnee;
  dernier: IndicateurValeurAnnee;
  cible: IndicateurObjectifHorizon;
  /** Part du chemin parcouru entre le départ et l'objectif, signée et non bornée */
  chemin: number;
  /** Part du temps écoulé entre l'année de départ et celle de l'objectif, de 0 à 1 */
  tempsEcoule: number;
  /** Évolution du dernier résultat par rapport au départ, `null` si départ nul */
  evolutionDepuisDepart: number | null;
  /** Évolution visée par l'objectif par rapport au départ, `null` si départ nul */
  evolutionObjectif: number | null;
  etat: AvancementObjectifEtat;
};

const evolution = (depart: number, valeur: number) =>
  depart === 0 ? null : (valeur - depart) / Math.abs(depart);

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

/**
 * L'évolution visée par l'objectif par rapport au départ, comme dans le dépôt
 * (« −41 % par rapport à 2015 »). Elle se lit même sans barre de chemin
 * parcouru. `null` sans départ, depuis un départ nul, ou si l'objectif n'est
 * pas postérieur au départ.
 */
export function computeEvolutionObjectif(
  depart: IndicateurValeurAnnee | null,
  cible: IndicateurObjectifHorizon | null
): number | null {
  if (!depart || !cible || cible.annee <= depart.annee) {
    return null;
  }
  return evolution(depart.valeur, cible.valeur);
}

/**
 * Où en est un indicateur de son objectif. Le chemin parcouru vaut
 * `(dernier - départ) / (objectif - départ)`, valable à la hausse comme à la
 * baisse ; il est comparé au temps écoulé pour dire si l'indicateur tient le
 * rythme d'une trajectoire linéaire.
 *
 * `null` (pas de barre) si une valeur manque, si le départ est déjà l'objectif,
 * si l'objectif n'est pas postérieur au départ, ou si aucun résultat n'est
 * postérieur au départ : il n'y a encore rien à mesurer.
 */
export function computeAvancementObjectif({
  depart,
  dernier,
  cible,
  anneeCourante,
}: {
  depart: IndicateurValeurAnnee | null;
  dernier: IndicateurValeurAnnee | null;
  cible: IndicateurObjectifHorizon | null;
  anneeCourante: number;
}): AvancementObjectif | null {
  if (
    !depart ||
    !dernier ||
    !cible ||
    cible.annee <= depart.annee ||
    !estPosterieur(dernier, depart)
  ) {
    return null;
  }
  // `computeProgression(départ, attendue, utilisée)` vaut
  // `(départ - utilisée) / (départ - attendue)` : null si départ = objectif.
  const chemin = computeProgression(
    depart.valeur,
    cible.valeur,
    dernier.valeur
  );
  if (chemin === null) {
    return null;
  }
  const tempsEcoule = clamp01(
    (dernier.annee - depart.annee) / (cible.annee - depart.annee)
  );
  return {
    depart,
    dernier,
    cible,
    chemin,
    tempsEcoule,
    evolutionDepuisDepart: evolution(depart.valeur, dernier.valeur),
    evolutionObjectif: computeEvolutionObjectif(depart, cible),
    etat: getEtat({
      chemin,
      tempsEcoule,
      echeancePassee: anneeCourante > cible.annee,
    }),
  };
}

function getEtat({
  chemin,
  tempsEcoule,
  echeancePassee,
}: {
  chemin: number;
  tempsEcoule: number;
  echeancePassee: boolean;
}): AvancementObjectifEtat {
  if (echeancePassee) {
    return chemin >= 1 ? 'echeance-atteinte' : 'echeance-manquee';
  }
  if (chemin >= 1) {
    return 'atteint';
  }
  if (chemin < 0) {
    return 'en-recul';
  }
  return chemin >= tempsEcoule ? 'a-l-heure' : 'en-retard';
}

/**
 * L'écart au rythme linéaire, en points : la part du chemin parcouru moins la
 * part du temps écoulé. Positif quand l'indicateur est en avance.
 */
export function computeEcartRythme({
  chemin,
  tempsEcoule,
}: Pick<AvancementObjectif, 'chemin' | 'tempsEcoule'>): number {
  return chemin - tempsEcoule;
}

/** Les résultats montrés avant l'année de départ, au plus, dans un aperçu. */
export const RESULTATS_AVANT_DEPART_MAX = 3;

/**
 * La série d'un aperçu : tous les résultats depuis l'année de départ, et les
 * `max` derniers qui la précèdent. Un historique depuis 1990 pour un départ en
 * 2018 ne remonte qu'à 2015. Sans départ, la série reste entière.
 */
export function trimResultatsAvantDepart(
  points: IndicateurResultat[],
  depart: IndicateurValeurAnnee | null,
  max: number = RESULTATS_AVANT_DEPART_MAX
): IndicateurResultat[] {
  if (!depart) {
    return points;
  }
  const avant = points.filter((p) => getAnneeResultat(p) < depart.annee);
  const gardes = new Set(avant.slice(Math.max(0, avant.length - max)));
  return points.filter(
    (p) => getAnneeResultat(p) >= depart.annee || gardes.has(p)
  );
}

/** Les deux lectures de l'avancement d'un indicateur vers son objectif. */
export const INDICATEURS_OBJECTIFS_LECTURES = [
  'rythme-lineaire',
  'tendance',
] as const;

export type IndicateursObjectifsLecture =
  (typeof INDICATEURS_OBJECTIFS_LECTURES)[number];

/** La tendance se lit sur les résultats de ces années avant le dernier. */
export const TENDANCE_FENETRE_ANNEES = 4;

/** En dessous, deux points isolés passeraient pour un rythme. */
export const TENDANCE_RESULTATS_MIN = 3;

export type TendanceObjectifEtat =
  | 'atteint'
  | 'en-bonne-voie'
  | 'insuffisante'
  | 'eloigne';

export type TendanceObjectif = {
  /** Le premier résultat de la fenêtre : la tendance se lit de là au dernier */
  depuis: IndicateurValeurAnnee;
  dernier: IndicateurValeurAnnee;
  cible: IndicateurObjectifHorizon;
  /** Variation moyenne par an sur la fenêtre, signée */
  rythmeAnnuel: number;
  /** Valeur à l'année de l'objectif si ce rythme se poursuit */
  projection: number;
  /** Part du chemin départ → objectif faite à l'échéance à ce rythme, de 0 à 1 */
  part: number;
  etat: TendanceObjectifEtat;
};

// en année décimale : un résultat trimestriel se place entre deux années
const toAnneeDecimale = ({ dateValeur }: IndicateurResultat) => {
  const [annee, mois] = dateValeur.split('-').map(Number);
  return annee + ((mois || 1) - 1) / 12;
};

const isMemeSource = (
  a: IndicateurResultatsSource,
  b: IndicateurResultatsSource
) =>
  a.type === b.type &&
  (a.type !== 'open-data' || b.type !== 'open-data' || a.libelle === b.libelle);

/**
 * Où mènerait le rythme récent d'un indicateur : la variation moyenne par an
 * des derniers résultats, prolongée jusqu'à l'année de l'objectif.
 *
 * Seuls comptent les résultats de la même source que le dernier : passer de
 * l'open data à une saisie change la méthode de mesure, pas la réalité. Les
 * résultats antérieurs au départ comptent aussi, la tendance ne dépend pas de
 * l'année de référence.
 *
 * `null` sans départ, résultat ou objectif, si l'échéance n'est pas postérieure
 * au dernier résultat, si le départ est déjà l'objectif, ou s'il y a moins de
 * `TENDANCE_RESULTATS_MIN` résultats dans la fenêtre.
 */
export function computeTendanceObjectif({
  points,
  depart,
  cible,
}: {
  points: IndicateurResultat[];
  depart: IndicateurValeurAnnee | null;
  cible: IndicateurObjectifHorizon | null;
}): TendanceObjectif | null {
  const dernierPoint = points.at(-1);
  const dernier = toValeurAnnee(dernierPoint);
  if (
    !dernierPoint ||
    !dernier ||
    !depart ||
    !cible ||
    cible.annee <= dernier.annee ||
    depart.annee > dernier.annee ||
    depart.valeur === cible.valeur
  ) {
    return null;
  }

  const sens = cible.valeur > depart.valeur ? 1 : -1;
  const isAtteint = (valeur: number) => (valeur - cible.valeur) * sens >= 0;
  const toPart = (valeur: number) =>
    clamp01((valeur - depart.valeur) / (cible.valeur - depart.valeur));

  const fin = toAnneeDecimale(dernierPoint);
  const fenetre = points.filter(
    (p) =>
      isMemeSource(p.source, dernierPoint.source) &&
      toAnneeDecimale(p) >= fin - TENDANCE_FENETRE_ANNEES
  );
  const premierPoint = fenetre[0];
  const depuis = toValeurAnnee(premierPoint);
  if (!depuis || fenetre.length < TENDANCE_RESULTATS_MIN) {
    return null;
  }
  const rythmeAnnuel =
    (dernier.valeur - depuis.valeur) / (fin - toAnneeDecimale(premierPoint));

  if (isAtteint(dernier.valeur)) {
    return {
      depuis,
      dernier,
      cible,
      rythmeAnnuel,
      projection: dernier.valeur,
      part: 1,
      etat: 'atteint',
    };
  }

  const prolongee = dernier.valeur + rythmeAnnuel * (cible.annee - fin);
  // une grandeur jamais négative ne le devient pas en prolongeant une baisse,
  // sauf si l'objectif lui-même est négatif (un solde, des émissions nettes)
  const projection =
    cible.valeur >= 0 && fenetre.every((p) => p.valeur >= 0)
      ? Math.max(0, prolongee)
      : prolongee;
  return {
    depuis,
    dernier,
    cible,
    rythmeAnnuel,
    projection,
    part: toPart(projection),
    etat: isAtteint(projection)
      ? 'en-bonne-voie'
      : rythmeAnnuel * sens < 0
      ? 'eloigne'
      : 'insuffisante',
  };
}

/**
 * La part du chemin départ → objectif déjà parcourue, de 0 à 1 : nulle tant
 * qu'aucun résultat ne suit le départ, ou en cas de recul.
 */
export function computeCheminParcouru(
  depart: IndicateurValeurAnnee,
  dernier: IndicateurValeurAnnee,
  cible: IndicateurObjectifHorizon
): number {
  if (!estPosterieur(dernier, depart)) {
    return 0;
  }
  return clamp01(
    computeProgression(depart.valeur, cible.valeur, dernier.valeur) ?? 0
  );
}

/**
 * Tout ce qu'une carte lit de l'avancement d'un indicateur à un horizon, dans
 * les deux lectures. `avancement` et `tendance` valent `null` quand leur lecture
 * n'est pas calculable.
 */
export function computeLecturesObjectif({
  points,
  objectifs,
  departDepot,
  horizon,
  anneeCourante,
}: {
  points: IndicateurResultat[];
  objectifs: IndicateurObjectifHorizon[];
  departDepot: IndicateurValeurAnnee | null;
  horizon: number;
  anneeCourante: number;
}) {
  const cible = pickObjectifAHorizon(objectifs, horizon);
  const depart = pickDepart(points, departDepot);
  const dernier = pickDernier(points);
  const avancement = computeAvancementObjectif({
    depart,
    dernier,
    cible,
    anneeCourante,
  });

  // Prolonger quelques années de résultats n'a de sens que jusqu'au prochain
  // horizon ; une échéance passée garde son verdict.
  const horizonTendance = getHorizonParDefaut(anneeCourante);
  const isTendanceLisible =
    !!depart &&
    !!dernier &&
    !!cible &&
    cible.annee >= anneeCourante &&
    cible.annee > dernier.annee &&
    cible.annee > depart.annee &&
    depart.annee <= dernier.annee &&
    depart.valeur !== cible.valeur;
  const tendance =
    isTendanceLisible && horizon <= horizonTendance
      ? computeTendanceObjectif({ points, depart, cible })
      : null;

  return {
    cible,
    depart,
    dernier,
    avancement,
    tendance,
    isTendanceLisible,
    horizonTendance,
  };
}

/** Sur combien d'indicateurs chaque lecture est calculable à un horizon. */
export function countLecturesCalculables(
  indicateurs: Pick<
    IndicateurObjectif,
    'resultats' | 'objectifs' | 'departDepot'
  >[],
  { horizon, anneeCourante }: { horizon: number; anneeCourante: number }
) {
  const lectures = indicateurs.map(({ resultats, objectifs, departDepot }) =>
    computeLecturesObjectif({
      points: resultats?.points ?? [],
      objectifs,
      departDepot,
      horizon,
      anneeCourante,
    })
  );
  return {
    nbIndicateurs: lectures.length,
    nbAvecObjectif: lectures.filter(({ cible }) => cible).length,
    nbJaugeCalculable: lectures.filter(({ avancement }) => avancement).length,
    nbTendanceCalculable: lectures.filter(({ tendance }) => tendance).length,
  };
}
