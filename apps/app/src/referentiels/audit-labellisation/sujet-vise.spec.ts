import { SujetDemandeEnum } from '@tet/domain/referentiels';
import { describe, expect, it } from 'vitest';
import {
  isLabellisationVisee,
  toSujetCotViseParDefaut,
  toSujetVise,
} from './sujet-vise';

describe('toSujetVise', () => {
  it("vise une labellisation simple pour une collectivité non COT, quel que soit le type d'audit COT retenu", () => {
    expect(
      toSujetVise({
        isCOT: false,
        sujetCotVise: SujetDemandeEnum.COT,
        etoile: 2,
      })
    ).toBe(SujetDemandeEnum.LABELLISATION);
  });

  it("vise l'audit COT sans labellisation quand une collectivité COT le choisit", () => {
    expect(
      toSujetVise({
        isCOT: true,
        sujetCotVise: SujetDemandeEnum.COT,
        etoile: 1,
      })
    ).toBe(SujetDemandeEnum.COT);
  });

  it("vise l'audit COT avec labellisation quand une collectivité COT le choisit", () => {
    expect(
      toSujetVise({
        isCOT: true,
        sujetCotVise: SujetDemandeEnum.LABELLISATION_COT,
        etoile: 2,
      })
    ).toBe(SujetDemandeEnum.LABELLISATION_COT);
  });

  it('vise la 1ère étoile seule, sans audit COT, quand une collectivité COT la choisit avec labellisation', () => {
    expect(
      toSujetVise({
        isCOT: true,
        sujetCotVise: SujetDemandeEnum.LABELLISATION_COT,
        etoile: 1,
      })
    ).toBe(SujetDemandeEnum.LABELLISATION);
  });
});

describe('toSujetCotViseParDefaut', () => {
  it("propose l'audit COT seul quand la 1ère étoile est visée", () => {
    expect(toSujetCotViseParDefaut({ etoile: 1, sujetEnvoye: null })).toBe(
      SujetDemandeEnum.COT
    );
  });

  it("propose l'audit COT avec labellisation dès la 2e étoile", () => {
    expect(toSujetCotViseParDefaut({ etoile: 2, sujetEnvoye: null })).toBe(
      SujetDemandeEnum.LABELLISATION_COT
    );
  });

  it("garde la labellisation d'une demande de 1ère étoile déjà envoyée", () => {
    expect(
      toSujetCotViseParDefaut({
        etoile: 1,
        sujetEnvoye: SujetDemandeEnum.LABELLISATION,
      })
    ).toBe(SujetDemandeEnum.LABELLISATION_COT);
  });

  it("garde l'audit COT seul d'une demande déjà envoyée", () => {
    expect(
      toSujetCotViseParDefaut({ etoile: 3, sujetEnvoye: SujetDemandeEnum.COT })
    ).toBe(SujetDemandeEnum.COT);
  });
});

describe('isLabellisationVisee', () => {
  it("ne vise pas de labellisation pour l'audit COT seul", () => {
    expect(isLabellisationVisee(SujetDemandeEnum.COT)).toBe(false);
  });

  it('vise une labellisation pour les deux autres sujets', () => {
    expect(isLabellisationVisee(SujetDemandeEnum.LABELLISATION)).toBe(true);
    expect(isLabellisationVisee(SujetDemandeEnum.LABELLISATION_COT)).toBe(true);
  });
});
