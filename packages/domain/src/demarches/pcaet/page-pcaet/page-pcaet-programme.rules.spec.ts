import { describe, expect, it } from 'vitest';
import {
  toPagePcaetFiche,
  toPagePcaetProgramme,
  type PagePcaetFicheSource,
} from './page-pcaet-programme.rules';

const ficheSource = (id: number): PagePcaetFicheSource => ({
  id,
  titre: `Fiche ${id}`,
  priorite: 'Élevé',
  statut: 'En cours',
  dateDebut: '2025-01-01T00:00:00Z',
  dateFin: '2028-12-31T00:00:00Z',
  pilotes: [{ nom: 'Élise Martin' }],
  modifiedAt: '2026-10-02T09:00:00Z',
  jauge: 40,
  jaugeModifiedAt: '2026-09-01T09:00:00Z',
});

describe('toPagePcaetFiche', () => {
  it('ne garde que les champs de la liste autorisée', () => {
    const ficheComplete = {
      ...ficheSource(1),
      description: 'Description',
      notes: 'Note interne',
      restreint: false,
      budgetPrevisionnel: '120000',
      createdBy: '17440546-f389-4d4f-bfdb-b0c94a1bd0f9',
      collectiviteId: 3,
      pilotes: [
        {
          nom: 'Élise Martin',
          userId: '17440546-f389-4d4f-bfdb-b0c94a1bd0f9',
          tagId: null,
        },
      ],
    };

    const fiche = toPagePcaetFiche(ficheComplete);

    expect(Object.keys(fiche).sort()).toEqual(
      [
        'dateDebut',
        'dateFin',
        'id',
        'jauge',
        'jaugeModifieeLe',
        'modifieLe',
        'pilotes',
        'priorite',
        'statut',
        'titre',
      ].sort()
    );
    expect(fiche.pilotes).toEqual([{ nom: 'Élise Martin' }]);
    expect(fiche).toMatchObject({
      modifieLe: '2026-10-02T09:00:00Z',
      jaugeModifieeLe: '2026-09-01T09:00:00Z',
    });
  });
});

describe('toPagePcaetProgramme', () => {
  const plan = {
    id: 10,
    nom: 'Programme',
    status: 'active' as const,
    fiches: [{ id: 1 }, { id: 2 }],
    axes: [
      { id: 11, nom: 'Axe 1', depth: 1, fiches: [{ id: 1 }, { id: 3 }] },
      { id: 12, nom: 'Axe 1.1', depth: 2, fiches: [{ id: 4 }] },
    ],
  };

  it('écarte les fiches absentes des fiches publiques', () => {
    const programme = toPagePcaetProgramme(
      [plan],
      new Map([1, 3].map((id) => [id, ficheSource(id)]))
    );

    const [resultat] = programme.plans;
    expect(resultat.fiches.map(({ id }) => id)).toEqual([1]);
    expect(resultat.axes.map((axe) => axe.fiches.map(({ id }) => id))).toEqual([
      [1, 3],
      [],
    ]);
  });

  it('compte chaque fiche affichée une seule fois', () => {
    const programme = toPagePcaetProgramme(
      [plan],
      new Map([1, 2, 3, 4].map((id) => [id, ficheSource(id)]))
    );

    expect(programme.plans[0].nbFiches).toBe(4);
  });

  it('garde les axes vides, sans fiche', () => {
    const programme = toPagePcaetProgramme([plan], new Map());

    expect(programme.plans[0]).toMatchObject({
      nbFiches: 0,
      fiches: [],
      axes: [
        { id: 11, nom: 'Axe 1', depth: 1, fiches: [] },
        { id: 12, nom: 'Axe 1.1', depth: 2, fiches: [] },
      ],
    });
  });
});
