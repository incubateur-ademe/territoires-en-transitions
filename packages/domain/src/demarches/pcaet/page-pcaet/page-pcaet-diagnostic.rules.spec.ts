import { describe, expect, it } from 'vitest';
import {
  PCAET_DIAGNOSTIC_INDICATEURS,
  PCAET_DIAGNOSTIC_VULNERABILITE,
} from '../diagnostic/demarche-pcaet-diagnostic.config';
import type { PcaetDiagnostic } from '../diagnostic/demarche-pcaet-diagnostic.schema';
import {
  toPagePcaetDiagnostic,
  toPcaetDiagnosticVue,
} from './page-pcaet-diagnostic.rules';

const AUTEUR = '17440546-f389-4d4f-bfdb-b0c94a1bd0f9';

const indicateur = {
  id: 12,
  version: '1.0.0',
  titre: 'Émissions de GES',
  titreLong: 'Émissions de gaz à effet de serre',
  titreCourt: null,
  description: 'Description interne',
  unite: 'kteq CO2',
  periodicite: 'annuelle' as const,
  precision: 1,
  borneMin: null,
  borneMax: null,
  participationScore: false,
  sansValeurUtilisateur: false,
  valeurCalcule: null,
  exprCible: null,
  exprSeuil: null,
  libelleCibleSeuil: null,
  createdAt: '2024-01-01T00:00:00Z',
  modifiedAt: '2024-01-01T00:00:00Z',
  createdBy: AUTEUR,
  modifiedBy: AUTEUR,
  collectiviteId: null,
  identifiantReferentiel: 'cae_1.a',
  groupementId: null,
  isApplicable: true,
};

const diagnostic: PcaetDiagnostic = {
  indicateurParentConfigs: PCAET_DIAGNOSTIC_INDICATEURS,
  indicateurDefinitions: [indicateur],
  indicateurValeurs: [
    {
      indicateurValeur: {
        id: 99,
        collectiviteId: 7,
        indicateurId: 12,
        dateValeur: '2015-01-01',
        periodicite: 'annuelle',
        metadonneeId: 3,
        resultat: 42,
        resultatCommentaire: 'Commentaire interne',
        objectif: 30,
        objectifCommentaire: 'Commentaire interne',
        estimation: 1,
        calculAuto: false,
        calculAutoIdentifiantsManquants: null,
        createdAt: '2024-01-01T00:00:00Z',
        modifiedAt: '2024-01-01T00:00:00Z',
        createdBy: AUTEUR,
        modifiedBy: AUTEUR,
      },
      indicateurDefinition: indicateur,
      indicateurSourceMetadonnee: null,
      confidentiel: false,
    },
  ],
  vulnerabilite: {
    code: PCAET_DIAGNOSTIC_VULNERABILITE.code,
    label: PCAET_DIAGNOSTIC_VULNERABILITE.label,
    icon: PCAET_DIAGNOSTIC_VULNERABILITE.icon,
    horizons: [...PCAET_DIAGNOSTIC_VULNERABILITE.horizons],
    thematiques: [
      {
        id: 5,
        code: null,
        label: 'Littoral',
        parentId: null,
        requis: true,
        isSocle: false,
      },
    ],
    lignes: [
      {
        thematiqueId: 5,
        niveauMaintenant: 'fort',
        niveau2050: null,
        niveau2100: null,
        objectifs2050: 'Protéger le trait de côte',
        objectifs2100: null,
      },
    ],
  },
};

describe('toPagePcaetDiagnostic', () => {
  it('ne garde que les champs de la liste blanche', () => {
    expect(toPagePcaetDiagnostic(diagnostic)).toEqual({
      indicateurs: [
        {
          id: 12,
          identifiantReferentiel: 'cae_1.a',
          titre: 'Émissions de GES',
          unite: 'kteq CO2',
          precision: 1,
          periodicite: 'annuelle',
          isApplicable: true,
        },
      ],
      valeurs: [
        {
          id: 99,
          indicateurId: 12,
          dateValeur: '2015-01-01',
          periodicite: 'annuelle',
          resultat: 42,
          objectif: 30,
        },
      ],
      vulnerabilite: {
        thematiques: [{ id: 5, code: null, label: 'Littoral', parentId: null }],
        lignes: diagnostic.vulnerabilite.lignes,
      },
    });
  });

  it('ne laisse sortir ni auteur, ni commentaire, ni collectivité', () => {
    const json = JSON.stringify(toPagePcaetDiagnostic(diagnostic));
    expect(json).not.toContain(AUTEUR);
    expect(json).not.toContain('Commentaire interne');
    expect(json).not.toContain('Description interne');
    expect(json).not.toContain('collectiviteId');
  });

  it('écarte une valeur marquée confidentielle', () => {
    const [valeur] = diagnostic.indicateurValeurs;
    const avecConfidentielle: PcaetDiagnostic = {
      ...diagnostic,
      indicateurValeurs: [
        valeur,
        {
          ...valeur,
          indicateurValeur: { ...valeur.indicateurValeur, id: 100 },
          confidentiel: true,
        },
      ],
    };
    expect(
      toPagePcaetDiagnostic(avecConfidentielle).valeurs.map(({ id }) => id)
    ).toEqual([99]);
  });
});

describe('toPcaetDiagnosticVue', () => {
  const vue = toPcaetDiagnosticVue(toPagePcaetDiagnostic(diagnostic));

  it('reprend la configuration des volets', () => {
    expect(vue.indicateurParentConfigs).toBe(PCAET_DIAGNOSTIC_INDICATEURS);
    expect(vue.vulnerabilite.code).toBe(PCAET_DIAGNOSTIC_VULNERABILITE.code);
  });

  it('rend les valeurs lues par les tables', () => {
    expect(vue.indicateurValeurs).toHaveLength(1);
    const [{ indicateurValeur, indicateurDefinition }] = vue.indicateurValeurs;
    expect(indicateurValeur).toMatchObject({
      indicateurId: 12,
      dateValeur: '2015-01-01',
      periodicite: 'annuelle',
      resultat: 42,
      objectif: 30,
    });
    expect(indicateurDefinition?.identifiantReferentiel).toBe('cae_1.a');
  });

  it('montre la vulnérabilité sans marqueur de saisie requise', () => {
    expect(vue.vulnerabilite.thematiques).toEqual([
      {
        id: 5,
        code: null,
        label: 'Littoral',
        parentId: null,
        requis: false,
        isSocle: true,
      },
    ]);
    expect(vue.vulnerabilite.lignes).toEqual(diagnostic.vulnerabilite.lignes);
  });
});
