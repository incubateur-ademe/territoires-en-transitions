import {
  PCAET_DIAGNOSTIC_INDICATEURS,
  PCAET_DIAGNOSTIC_VULNERABILITE,
} from '../diagnostic/demarche-pcaet-diagnostic.config';
import type { PcaetDiagnostic } from '../diagnostic/demarche-pcaet-diagnostic.schema';
import type { PagePcaetDiagnostic } from './page-pcaet.types';

export const toPagePcaetDiagnostic = (
  diagnostic: PcaetDiagnostic
): PagePcaetDiagnostic => ({
  indicateurs: diagnostic.indicateurDefinitions.map((indicateur) => ({
    id: indicateur.id,
    identifiantReferentiel: indicateur.identifiantReferentiel,
    titre: indicateur.titre,
    unite: indicateur.unite,
    precision: indicateur.precision,
    periodicite: indicateur.periodicite,
    isApplicable: indicateur.isApplicable,
  })),
  valeurs: diagnostic.indicateurValeurs
    .filter(({ confidentiel }) => confidentiel !== true)
    .map(({ indicateurValeur }) => ({
      id: indicateurValeur.id,
      indicateurId: indicateurValeur.indicateurId,
      dateValeur: indicateurValeur.dateValeur,
      periodicite: indicateurValeur.periodicite,
      resultat: indicateurValeur.resultat,
      objectif: indicateurValeur.objectif,
    })),
  vulnerabilite: {
    thematiques: diagnostic.vulnerabilite.thematiques.map(
      ({ id, code, label, parentId }) => ({ id, code, label, parentId })
    ),
    lignes: diagnostic.vulnerabilite.lignes.map((ligne) => ({
      thematiqueId: ligne.thematiqueId,
      niveauMaintenant: ligne.niveauMaintenant,
      niveau2050: ligne.niveau2050,
      niveau2100: ligne.niveau2100,
      objectifs2050: ligne.objectifs2050,
      objectifs2100: ligne.objectifs2100,
    })),
  },
});

const DATE_INCONNUE = '';

export const toPcaetDiagnosticVue = (
  diagnostic: PagePcaetDiagnostic
): PcaetDiagnostic => {
  const indicateurs = diagnostic.indicateurs.map((indicateur) => ({
    ...indicateur,
    version: '',
    titreLong: null,
    titreCourt: null,
    description: null,
    borneMin: null,
    borneMax: null,
    participationScore: false,
    sansValeurUtilisateur: false,
    valeurCalcule: null,
    exprCible: null,
    exprSeuil: null,
    libelleCibleSeuil: null,
    createdAt: DATE_INCONNUE,
    modifiedAt: DATE_INCONNUE,
    createdBy: null,
    modifiedBy: null,
    collectiviteId: null,
    groupementId: null,
  }));
  const indicateurParId = new Map(indicateurs.map((i) => [i.id, i]));

  return {
    indicateurParentConfigs: PCAET_DIAGNOSTIC_INDICATEURS,
    indicateurDefinitions: indicateurs,
    indicateurValeurs: diagnostic.valeurs.map((valeur) => ({
      indicateurValeur: {
        id: valeur.id,
        collectiviteId: 0,
        indicateurId: valeur.indicateurId,
        dateValeur: valeur.dateValeur,
        periodicite: valeur.periodicite,
        metadonneeId: null,
        resultat: valeur.resultat,
        resultatCommentaire: null,
        objectif: valeur.objectif,
        objectifCommentaire: null,
        estimation: null,
        calculAuto: null,
        calculAutoIdentifiantsManquants: null,
        createdAt: DATE_INCONNUE,
        modifiedAt: DATE_INCONNUE,
        createdBy: null,
        modifiedBy: null,
      },
      indicateurDefinition: indicateurParId.get(valeur.indicateurId) ?? null,
      indicateurSourceMetadonnee: null,
    })),
    vulnerabilite: {
      code: PCAET_DIAGNOSTIC_VULNERABILITE.code,
      label: PCAET_DIAGNOSTIC_VULNERABILITE.label,
      icon: PCAET_DIAGNOSTIC_VULNERABILITE.icon,
      horizons: [...PCAET_DIAGNOSTIC_VULNERABILITE.horizons],
      thematiques: diagnostic.vulnerabilite.thematiques.map((thematique) => ({
        ...thematique,
        requis: false,
        isSocle: true,
      })),
      lignes: diagnostic.vulnerabilite.lignes,
    },
  };
};
