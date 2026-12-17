import type {
  PagePcaetDiagnostic,
  PagePcaetIndicateur,
} from './page-pcaet.types';

export const ANNEE_OBJECTIF_LONG_TERME = 2050;

export const PAGE_PCAET_GRAPHIQUES = [
  {
    identifiantReferentiel: 'cae_1.a',
    titre: 'Émissions de gaz à effet de serre',
  },
  {
    identifiantReferentiel: 'cae_2.a',
    titre: 'Consommation énergétique finale',
  },
  { identifiantReferentiel: 'cae_63.a', titre: 'Séquestration carbone' },
  {
    identifiantReferentiel: 'cae_3.a',
    titre: 'Production d’énergies renouvelables',
  },
  { identifiantReferentiel: 'cae_4.a', titre: 'Émissions de NOx' },
  { identifiantReferentiel: 'cae_4.b', titre: 'Émissions de PM10' },
  { identifiantReferentiel: 'cae_4.c', titre: 'Émissions de PM2.5' },
  { identifiantReferentiel: 'cae_4.d', titre: 'Émissions de COVNM' },
  { identifiantReferentiel: 'cae_4.e', titre: 'Émissions de SO2' },
  { identifiantReferentiel: 'cae_4.f', titre: 'Émissions de NH3' },
] as const;

export type PagePcaetGraphiquePoint = {
  annee: number;
  resultat: number | null;
  objectif: number | null;
};

export type PagePcaetGraphiqueEvolution = {
  pourcentage: number;
  anneeReference: number;
};

export type PagePcaetGraphique = {
  identifiantReferentiel: string;
  titre: string;
  unite: string;
  precision: number;
  points: PagePcaetGraphiquePoint[];
  evolution: PagePcaetGraphiqueEvolution | null;
};

const toAnnee = (dateValeur: string) => Number(dateValeur.slice(0, 4));

const listPoints = (
  indicateur: PagePcaetIndicateur,
  diagnostic: PagePcaetDiagnostic
): PagePcaetGraphiquePoint[] => {
  const parAnnee = new Map<number, PagePcaetGraphiquePoint>();
  for (const valeur of diagnostic.valeurs) {
    if (valeur.indicateurId !== indicateur.id) continue;
    if (valeur.resultat === null && valeur.objectif === null) continue;
    const annee = toAnnee(valeur.dateValeur);
    const point = parAnnee.get(annee) ?? {
      annee,
      resultat: null,
      objectif: null,
    };
    parAnnee.set(annee, {
      annee,
      resultat: valeur.resultat ?? point.resultat,
      objectif: valeur.objectif ?? point.objectif,
    });
  }
  return [...parAnnee.values()].sort((a, b) => a.annee - b.annee);
};

export const getEvolutionObjectifLongTerme = (
  points: PagePcaetGraphiquePoint[]
): PagePcaetGraphiqueEvolution | null => {
  const objectif = points.find(
    ({ annee }) => annee === ANNEE_OBJECTIF_LONG_TERME
  )?.objectif;
  const reference = points
    .filter(
      ({ annee, resultat }) =>
        resultat !== null && annee < ANNEE_OBJECTIF_LONG_TERME
    )
    .at(-1);
  if (!objectif || !reference?.resultat) return null;
  return {
    pourcentage: Math.round(
      ((objectif - reference.resultat) / Math.abs(reference.resultat)) * 100
    ),
    anneeReference: reference.annee,
  };
};

export const formatEvolutionObjectifLongTerme = ({
  pourcentage,
  anneeReference,
}: PagePcaetGraphiqueEvolution): string => {
  const signe = pourcentage > 0 ? '+' : pourcentage < 0 ? '−' : '';
  return `Objectif ${ANNEE_OBJECTIF_LONG_TERME} : ${signe}${Math.abs(
    pourcentage
  )} % par rapport à ${anneeReference}`;
};

export const listPagePcaetGraphiques = (
  diagnostic: PagePcaetDiagnostic
): PagePcaetGraphique[] =>
  PAGE_PCAET_GRAPHIQUES.flatMap(({ identifiantReferentiel, titre }) => {
    const indicateur = diagnostic.indicateurs.find(
      (candidat) => candidat.identifiantReferentiel === identifiantReferentiel
    );
    if (!indicateur) return [];
    const points = listPoints(indicateur, diagnostic);
    if (points.length === 0) return [];
    return [
      {
        identifiantReferentiel,
        titre,
        unite: indicateur.unite,
        precision: indicateur.precision,
        points,
        evolution: getEvolutionObjectifLongTerme(points),
      },
    ];
  });
