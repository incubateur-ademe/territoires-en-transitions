import { Workbook } from 'exceljs';
import { CollectiviteAvecType } from '@tet/domain/collectivites';
import {
  ActionCategorie,
  ActionCategorieEnum,
  ActionType,
  ActionTypeEnum,
  ScoreComputeMode,
  ScoreComputeModeEnum,
  ScoreSnapshot,
  ScoresPayload,
  SnapshotJalonEnum,
  StatutAvancementEnum,
} from '@tet/domain/referentiels';
import { buildRows } from './build-rows';
import {
  buildColumns,
  formatActionStatut,
  getColumnIndex,
} from './build-columns';
import {
  buildScoreRows,
  ExportMode,
  ScoreComparisonData,
  ScoreRow,
} from './load-score-comparison.service';

function createSnapshot(
  mode: ScoreComputeMode = ScoreComputeModeEnum.RECALCUL
): ScoreSnapshot {
  return {
    collectiviteId: 1,
    referentielId: 'eci',
    etoiles: null,
    ref: 'snapshot-test',
    nom: 'Test Snapshot',
    jalon: SnapshotJalonEnum.COURANT,
    date: '2024-01-01',
    pointFait: 0,
    pointProgramme: 0,
    pointPasFait: 0,
    pointPotentiel: 0,
    referentielVersion: null,
    auditId: null,
    createdAt: '2024-01-01',
    createdBy: null,
    modifiedAt: '2024-01-01',
    modifiedBy: null,
    scoresPayload: {
      collectiviteId: 1,
      referentielId: 'eci',
      referentielVersion: '1.0',
      collectiviteInfo: {
        nom: 'Test Collectivité',
      } as Partial<CollectiviteAvecType> as CollectiviteAvecType,
      date: '2024-01-01',
      scores: {
        actionId: 'eci',
        nom: 'ECI',
        identifiant: 'eci',
        categorie: null,
      } as ScoresPayload['scores'],
      jalon: SnapshotJalonEnum.COURANT,
      mode,
    },
    personnalisationReponses: {},
  };
}

function createScoreComparisonData(
  mode: ScoreComputeMode = ScoreComputeModeEnum.RECALCUL,
  scoreRows: ScoreRow[] = []
): ScoreComparisonData {
  return {
    collectiviteName: 'Test Collectivité',
    referentielId: 'eci',
    exportMode: ExportMode.SINGLE_SNAPSHOT,
    exportTitle: 'Export état des lieux actuel',
    exportFileName: 'test.xlsx',
    snapshot1: createSnapshot(mode),
    snapshot2: null,
    snapshot1Label: 'Snapshot 1',
    snapshot2Label: '',
    scoreRows,
    auditeurs: null,
    descriptions: {},
    adaptationNiveaux: {},
    actionTags: {},
    pilotes: {},
    services: {},
    fichesActionLiees: {},
    personnalisationQuestions: [],
  };
}

function createScoreRow(
  actionId: string,
  actionType: ActionType,
  score: Partial<ScoresPayload['scores']['score']> & {
    actionsEnfant?: Array<{
      score: { actionId: string; concerne: boolean; avancement: string };
    }>;
    [key: string]: unknown;
  }
) {
  return {
    actionId,
    actionType,
    score1: {
      actionId,
      actionType,
      points: score.pointReferentiel ?? 0,
      level: actionId.split(/[_.]/).length - 1,
      identifiant: actionId.split('_')[1] || actionId,
      nom: `Action ${actionId}`,
      categorie: null,
      score: {
        actionId,
        pointReferentiel: score.pointReferentiel || 0,
        pointPotentiel: score.pointPotentiel || 0,
        pointPotentielPerso: null,
        pointFait: score.pointFait ?? 0,
        pointPasFait: score.pointPasFait ?? 0,
        pointNonRenseigne: score.pointNonRenseigne ?? 0,
        pointProgramme: score.pointProgramme ?? 0,
        totalTachesCount: score.totalTachesCount ?? 1,
        completedTachesCount: score.completedTachesCount ?? 0,
        faitTachesAvancement: score.faitTachesAvancement ?? 0,
        programmeTachesAvancement: score.programmeTachesAvancement ?? 0,
        pasFaitTachesAvancement: score.pasFaitTachesAvancement ?? 0,
        pasConcerneTachesAvancement: score.pasConcerneTachesAvancement ?? 0,
        concerne: score.concerne ?? true,
        desactive: score.desactive ?? false,
        renseigne: score.renseigne ?? false,
        ...(score as Record<string, unknown>),
      },
      actionsEnfant: (score.actionsEnfant as never) || [],
      preuves: [],
      scoresTag: {},
    } as ScoresPayload['scores'],
    score2: null as ScoreRow['score2'],
  } satisfies ScoreRow;
}

describe('formatActionStatut', () => {
  describe('Mode DEPUIS_SAUVEGARDE', () => {
    it('retourne "Non disponible" quand le mode est DEPUIS_SAUVEGARDE', () => {
      const row = createScoreRow('eci_1.1', ActionTypeEnum.SOUS_ACTION, {
        avancement: StatutAvancementEnum.FAIT,
        pointReferentiel: 10,
        pointPotentiel: 10,
      });
      const data = createScoreComparisonData(
        ScoreComputeModeEnum.DEPUIS_SAUVEGARDE,
        [row]
      );

      const result = formatActionStatut(row, data, 1);

      expect(result).toBe('Non disponible');
    });
  });

  describe('Données manquantes', () => {
    it('retourne une chaîne vide si actionScore est undefined', () => {
      const row = {
        actionId: 'eci_1.1',
        actionType: ActionTypeEnum.SOUS_ACTION,
        score1: undefined,
        score2: null,
      } as unknown as ScoreRow;
      const data = createScoreComparisonData();

      const result = formatActionStatut(row, data, 1);

      expect(result).toBe('');
    });
  });

  describe("Types d'action non concernés", () => {
    it('retourne une chaîne vide pour les axes', () => {
      const row = createScoreRow('eci_5', ActionTypeEnum.AXE, {});
      const data = createScoreComparisonData(undefined, [row]);

      expect(formatActionStatut(row, data, 1)).toBe('');
    });

    it('retourne une chaîne vide pour les sous-axes', () => {
      const row = createScoreRow('eci_5.1', ActionTypeEnum.SOUS_AXE, {});
      const data = createScoreComparisonData(undefined, [row]);

      expect(formatActionStatut(row, data, 1)).toBe('');
    });

    it('retourne une chaîne vide pour les actions', () => {
      const row = createScoreRow('eci_1', ActionTypeEnum.ACTION, {});
      const data = createScoreComparisonData(undefined, [row]);

      expect(formatActionStatut(row, data, 1)).toBe('');
    });
  });

  describe('Statut "Non concerné"', () => {
    it('retourne "Non concerné" quand concerne est false', () => {
      const row = createScoreRow('eci_1.1', ActionTypeEnum.SOUS_ACTION, {
        concerne: false,
      });
      const data = createScoreComparisonData(undefined, [row]);

      expect(formatActionStatut(row, data, 1)).toBe('Non concerné');
    });

    it('retourne "Non concerné" quand desactive est true', () => {
      const row = createScoreRow('eci_1.1', ActionTypeEnum.SOUS_ACTION, {
        desactive: true,
      });
      const data = createScoreComparisonData(undefined, [row]);

      expect(formatActionStatut(row, data, 1)).toBe('Non concerné');
    });
  });

  describe('Libellés des statuts', () => {
    it('retourne "Fait" pour le statut fait', () => {
      const row = createScoreRow('eci_1.1', ActionTypeEnum.SOUS_ACTION, {
        avancement: StatutAvancementEnum.FAIT,
      });
      const data = createScoreComparisonData(undefined, [row]);

      expect(formatActionStatut(row, data, 1)).toBe('Fait');
    });

    it('retourne "Pas fait" pour le statut pas_fait', () => {
      const row = createScoreRow('eci_1.1', ActionTypeEnum.SOUS_ACTION, {
        avancement: StatutAvancementEnum.PAS_FAIT,
      });
      const data = createScoreComparisonData(undefined, [row]);

      expect(formatActionStatut(row, data, 1)).toBe('Pas fait');
    });

    it('retourne "Programmé" pour le statut programme', () => {
      const row = createScoreRow('eci_1.1', ActionTypeEnum.SOUS_ACTION, {
        avancement: StatutAvancementEnum.PROGRAMME,
      });
      const data = createScoreComparisonData(undefined, [row]);

      expect(formatActionStatut(row, data, 1)).toBe('Programmé');
    });

    it('retourne "Non renseigné" pour le statut non_renseigne', () => {
      const row = createScoreRow('eci_1.1', ActionTypeEnum.SOUS_ACTION, {
        avancement: StatutAvancementEnum.NON_RENSEIGNE,
      });
      const data = createScoreComparisonData(undefined, [row]);

      expect(formatActionStatut(row, data, 1)).toBe('Non renseigné');
    });

    it('retourne "Détaillé au %" pour le statut detaille', () => {
      const row = createScoreRow('eci_1.1', ActionTypeEnum.SOUS_ACTION, {
        avancement: StatutAvancementEnum.DETAILLE_AU_POURCENTAGE,
      });
      const data = createScoreComparisonData(undefined, [row]);

      expect(formatActionStatut(row, data, 1)).toBe('Détaillé au %');
    });
  });

  describe('Statut non renseigné', () => {
    it('retourne "Non renseigné" quand avancement est undefined', () => {
      const row = createScoreRow('eci_1.1', ActionTypeEnum.SOUS_ACTION, {
        avancement: undefined,
      });
      const data = createScoreComparisonData(undefined, [row]);

      expect(formatActionStatut(row, data, 1)).toBe('Non renseigné');
    });
  });

  describe('Sous-actions avec avancement détaillé', () => {
    it('retourne "Détaillé à la tâche" quand une sous-action sans statut a des enfants avec statut', () => {
      const row = createScoreRow('eci_1.1', ActionTypeEnum.SOUS_ACTION, {
        avancement: StatutAvancementEnum.NON_RENSEIGNE,
        actionsEnfant: [
          {
            score: {
              actionId: 'eci_1.1.1',
              concerne: true,
              avancement: StatutAvancementEnum.FAIT,
            },
          },
        ],
      });
      const data = createScoreComparisonData(undefined, [row]);

      expect(formatActionStatut(row, data, 1)).toBe('Détaillé à la tâche');
    });

    it('retourne le statut normal si une sous-action a un statut valide', () => {
      const row = createScoreRow('eci_1.1', ActionTypeEnum.SOUS_ACTION, {
        avancement: StatutAvancementEnum.FAIT,
      });
      const data = createScoreComparisonData(undefined, [row]);

      expect(formatActionStatut(row, data, 1)).toBe('Fait');
    });
  });

  describe('Tâches', () => {
    it('retourne le statut de la tâche quand elle a un statut', () => {
      const row = createScoreRow('eci_1.1.1.1', ActionTypeEnum.TACHE, {
        avancement: StatutAvancementEnum.PROGRAMME,
      });
      const data = createScoreComparisonData(undefined, [row]);

      expect(formatActionStatut(row, data, 1)).toBe('Programmé');
    });

    it('retourne "Non renseigné" pour une tâche sans statut dont le parent est non renseigné', () => {
      const parent = createScoreRow('eci_1.1.1', ActionTypeEnum.SOUS_ACTION, {
        avancement: StatutAvancementEnum.NON_RENSEIGNE,
      });
      const row = createScoreRow('eci_1.1.1.1', ActionTypeEnum.TACHE, {
        avancement: undefined,
      });
      const data = createScoreComparisonData(undefined, [parent, row]);

      expect(formatActionStatut(row, data, 1)).toBe('Non renseigné');
    });

    it('retourne une chaîne vide pour une tâche sans statut dont le parent a un statut valide', () => {
      const parent = createScoreRow('eci_1.1.1', ActionTypeEnum.SOUS_ACTION, {
        avancement: StatutAvancementEnum.FAIT,
      });
      const row = createScoreRow('eci_1.1.1.1', ActionTypeEnum.TACHE, {
        avancement: undefined,
      });
      const data = createScoreComparisonData(undefined, [parent, row]);

      expect(formatActionStatut(row, data, 1)).toBe('');
    });

    it('retourne une chaîne vide pour une tâche sans statut dont le parent est non concerné', () => {
      const parent = createScoreRow('eci_1.1.1', ActionTypeEnum.SOUS_ACTION, {
        concerne: false,
      });
      const row = createScoreRow('eci_1.1.1.1', ActionTypeEnum.TACHE, {
        avancement: undefined,
      });
      const data = createScoreComparisonData(undefined, [parent, row]);

      expect(formatActionStatut(row, data, 1)).toBe('');
    });

    it('retourne une chaîne vide pour une tâche sans statut dont le parent est détaillé', () => {
      const parent = createScoreRow('eci_1.1.1', ActionTypeEnum.SOUS_ACTION, {
        avancement: StatutAvancementEnum.DETAILLE_AU_POURCENTAGE,
      });
      const row = createScoreRow('eci_1.1.1.1', ActionTypeEnum.TACHE, {
        avancement: undefined,
      });
      const data = createScoreComparisonData(undefined, [parent, row]);

      expect(formatActionStatut(row, data, 1)).toBe('');
    });

    it('retourne une chaîne vide pour une tâche avec un statut dont le parent est détaillé', () => {
      const parent = createScoreRow('eci_1.1.1', ActionTypeEnum.SOUS_ACTION, {
        avancement: StatutAvancementEnum.DETAILLE_AU_POURCENTAGE,
      });
      const row = createScoreRow('eci_1.1.1.1', ActionTypeEnum.TACHE, {
        avancement: StatutAvancementEnum.FAIT,
      });
      const data = createScoreComparisonData(undefined, [parent, row]);

      expect(formatActionStatut(row, data, 1)).toBe('');
    });
  });

  describe('Snapshot 2', () => {
    it('utilise score2 quand snapshotIndex est 2', () => {
      const row = createScoreRow('eci_1.1', ActionTypeEnum.SOUS_ACTION, {
        avancement: StatutAvancementEnum.PROGRAMME,
      });
      // Créer score2 avec avancement PROGRAMME
      row.score2 = {
        ...row.score1,
        score: {
          ...row.score1.score,
          avancement: StatutAvancementEnum.PROGRAMME,
        },
      };
      const data = createScoreComparisonData(undefined, [row]);

      const result = formatActionStatut(row, data, 2);

      expect(result).toBe('Programmé');
    });
  });
});

describe('buildColumns', () => {
  const getTitles = (columns: ReturnType<typeof buildColumns>) =>
    columns.map((col) => col.title);

  it('inclut "Potentiel max" et "Potentiel personnalisé" pour les anciens référentiels', () => {
    const titles = getTitles(buildColumns(ExportMode.COMPARISON, 'eci'));

    expect(titles).toContain('Potentiel max');
    expect(titles.filter((t) => t === 'Potentiel personnalisé')).toHaveLength(
      2
    );
    expect(titles).not.toContain('Points potentiels');
  });

  it.each([ExportMode.SINGLE_SNAPSHOT, ExportMode.COMPARISON])(
    'exclut "Potentiel max" et renomme le potentiel en "Points potentiels" pour le référentiel CR (%s)',
    (exportMode) => {
      const titles = getTitles(buildColumns(exportMode, 'te'));

      expect(titles).not.toContain('Potentiel max');
      expect(titles).not.toContain('Potentiel personnalisé');
      expect(titles.filter((t) => t === 'Points potentiels')).toHaveLength(
        exportMode === ExportMode.SINGLE_SNAPSHOT ? 1 : 2
      );
    }
  );

  it.each([
    { referentielId: 'eci' as const, formula: 'IFERROR(G8/F8,"")' },
    { referentielId: 'te' as const, formula: 'IFERROR(I8/H8,"")' },
  ])(
    'référence la bonne colonne de potentiel dans les formules ($referentielId)',
    ({ referentielId, formula }) => {
      const columns = buildColumns(ExportMode.SINGLE_SNAPSHOT, referentielId);
      const row = createScoreRow(`${referentielId}_1`, ActionTypeEnum.ACTION, {
        pointPotentiel: 10,
        pointFait: 5,
      });
      const data = createScoreComparisonData(undefined, [row]);
      const colFait = columns[getColumnIndex(columns, 'Fait1')];

      expect(
        colFait.getValue({ data, scoreRow: row, scoreRowIndex: 0, rowIndex: 8 })
      ).toEqual({ result: 0.5, formula });
    }
  );

  it("libelle le score indicatif d'une sauvegarde antérieure à la périodicité", () => {
    const columns = buildColumns(ExportMode.SINGLE_SNAPSHOT, 'eci');
    const row = createScoreRow('eci_1', ActionTypeEnum.ACTION, {});
    row.score1.scoreIndicatif = {
      unite: '%',
      fait: {
        score: 0,
        valeursUtilisees: [
          {
            indicateurId: 315,
            identifiantReferentiel: 'cae_5',
            valeur: 82.52,
            dateValeur: '2022-01-01',
            sourceLibelle: 'INSEE',
            sourceMetadonnee: {
              sourceId: 'insee',
              dateVersion: '2025-04-29T00:00:00',
            },
          },
        ],
      },
      programme: null,
    } as never;
    const data = createScoreComparisonData(undefined, [row]);
    const column = columns.find(
      (col) => col.title === 'Score lié à un indicateur'
    );

    expect(
      column?.getValue({ data, scoreRow: row, scoreRowIndex: 0, rowIndex: 8 })
    ).toBe(
      'Pourcentage indicatif Fait de 0% calculé sur la base de : 82.52 % en 2022 (source : INSEE)'
    );
  });

  it("n'inclut pas les colonnes Volets, Thématiques, Adaptation et Labellisation Gold pour les anciens référentiels", () => {
    const titles = getTitles(buildColumns(ExportMode.SINGLE_SNAPSHOT, 'eci'));

    expect(titles).not.toContain('Volets');
    expect(titles).not.toContain('Thématiques');
    expect(titles).not.toContain('Adaptation');
    expect(titles).not.toContain('Labellisation Gold');
  });

  it('place Volets, Thématiques et Adaptation après Phase, et Labellisation Gold en dernier pour le référentiel CR', () => {
    const titles = getTitles(buildColumns(ExportMode.COMPARISON, 'te'));

    expect(titles.slice(3, 7)).toEqual([
      'Phase',
      'Volets',
      'Thématiques',
      'Adaptation',
    ]);
    expect(titles.at(-1)).toBe('Labellisation Gold');
  });

  describe('valeurs des colonnes du référentiel CR', () => {
    const columns = buildColumns(ExportMode.SINGLE_SNAPSHOT, 'te');
    const getColumn = (title: string) => {
      const column = columns.find((col) => col.title === title);
      if (!column) throw new Error(`colonne ${title} absente`);
      return column;
    };

    const mesure = createScoreRow('te_1.1.1', ActionTypeEnum.ACTION, {});
    const autreMesure = createScoreRow('te_1.1.2', ActionTypeEnum.ACTION, {});
    const sousMesureForte = createScoreRow(
      'te_1.1.1.1',
      ActionTypeEnum.SOUS_ACTION,
      {}
    );
    const sousMesurePartielle = createScoreRow(
      'te_1.1.1.2',
      ActionTypeEnum.SOUS_ACTION,
      {}
    );
    const sousMesureFaible = createScoreRow(
      'te_1.1.1.3',
      ActionTypeEnum.SOUS_ACTION,
      {}
    );
    const data: ScoreComparisonData = {
      ...createScoreComparisonData(undefined, [
        mesure,
        autreMesure,
        sousMesureForte,
        sousMesurePartielle,
        sousMesureFaible,
      ]),
      referentielId: 'te',
      adaptationNiveaux: {
        'te_1.1.1.1': 'exposition_forte',
        'te_1.1.1.2': 'exposition_partielle',
        'te_1.1.1.3': 'exposition_faible',
      },
      actionTags: {
        'te_1.1.1': {
          labels: ['te_cae', 'te_eci'],
          isCoremeasure: true,
          thematiques: [
            { ref: 'dechets', nom: 'Déchets' },
            { ref: 'eau', nom: 'Eau' },
          ],
        },
        'te_1.1.2': { labels: [], isCoremeasure: false, thematiques: [] },
        'te_1.1.1.1': {
          labels: ['te_eci'],
          isCoremeasure: false,
          thematiques: [],
        },
      },
    };
    const getValue = (title: string, scoreRow: ScoreRow) =>
      getColumn(title).getValue({
        data,
        scoreRow,
        scoreRowIndex: 0,
        rowIndex: 8,
      });

    it('liste les volets de la ligne', () => {
      expect(getValue('Volets', mesure)).toBe('CAE, ECi');
      expect(getValue('Volets', sousMesureForte)).toBe('ECi');
      expect(getValue('Volets', autreMesure)).toBe('');
    });

    it('liste les noms des thématiques de la ligne', () => {
      expect(getValue('Thématiques', mesure)).toBe('Déchets, Eau');
      expect(getValue('Thématiques', autreMesure)).toBe('');
    });

    it("affiche le niveau d'exposition sauf l'exposition faible", () => {
      expect(getValue('Adaptation', sousMesureForte)).toBe('Enjeu fort');
      expect(getValue('Adaptation', sousMesurePartielle)).toBe('Enjeu partiel');
      expect(getValue('Adaptation', sousMesureFaible)).toBeUndefined();
      expect(getValue('Adaptation', mesure)).toBeUndefined();
    });

    it('affiche "Avec" ou "Sans" sur les mesures uniquement', () => {
      expect(getValue('Labellisation Gold', mesure)).toBe('Avec');
      expect(getValue('Labellisation Gold', autreMesure)).toBe('Sans');
      expect(getValue('Labellisation Gold', sousMesureForte)).toBeUndefined();
    });
  });

  describe('colonne Phase', () => {
    const columns = buildColumns(ExportMode.COMPARISON, 'te');
    const phaseColumn = columns[columns.findIndex((c) => c.title === 'Phase')];
    const getPhase = (
      categorie1: ActionCategorie | null,
      categorie2?: ActionCategorie | null
    ) => {
      const row = createScoreRow('te_1.1.1.1', ActionTypeEnum.SOUS_ACTION, {});
      row.score1.categorie = categorie1;
      if (categorie2 !== undefined) {
        row.score2 = { ...row.score1, categorie: categorie2 };
      }
      return phaseColumn.getValue({
        data: createScoreComparisonData(undefined, [row]),
        scoreRow: row,
        scoreRowIndex: 0,
        rowIndex: 8,
      });
    };

    it.each([
      { categorie: ActionCategorieEnum.BASES, label: "S'engager" },
      { categorie: ActionCategorieEnum.MISE_EN_OEUVRE, label: 'Concrétiser' },
      { categorie: ActionCategorieEnum.EFFETS, label: 'Mesurer les effets' },
    ])(
      'affiche "$label" pour la phase "$categorie"',
      ({ categorie, label }) => {
        expect(getPhase(categorie)).toBe(label);
      }
    );

    it("laisse la cellule vide quand la ligne n'a pas de phase", () => {
      expect(getPhase(null)).toBe('');
    });

    it("reprend la phase du second snapshot quand le premier n'en a pas", () => {
      expect(getPhase(null, ActionCategorieEnum.EFFETS)).toBe(
        'Mesurer les effets'
      );
    });
  });

  describe('colonnes pilotes et services', () => {
    const columns = buildColumns(ExportMode.SINGLE_SNAPSHOT, 'cae');
    const getValue = (
      title: string,
      row: ScoreRow,
      data: ScoreComparisonData
    ) =>
      columns
        .find((col) => col.title === title)
        ?.getValue({ data, scoreRow: row, scoreRowIndex: 0, rowIndex: 8 });

    const total = createScoreRow('cae', ActionTypeEnum.REFERENTIEL, {});
    const mesure = createScoreRow('cae_1.1.1', ActionTypeEnum.ACTION, {});
    const sousMesure = createScoreRow(
      'cae_1.1.1.1',
      ActionTypeEnum.SOUS_ACTION,
      {}
    );
    const tache = createScoreRow('cae_1.1.1.1.1', ActionTypeEnum.TACHE, {});
    const rows = [total, mesure, sousMesure, tache];

    const pilote = { nom: 'Camille Martin', userId: null, tagId: 1 };
    const service = { id: 1, nom: 'Service urbanisme', collectiviteId: 1 };
    const data: ScoreComparisonData = {
      ...createScoreComparisonData(undefined, rows),
      pilotes: Object.fromEntries(rows.map((r) => [r.actionId, [pilote]])),
      services: Object.fromEntries(rows.map((r) => [r.actionId, [service]])),
    };

    it("n'affiche les pilotes et services que sur les mesures", () => {
      expect(getValue('Personnes pilotes', mesure, data)).toBe(
        'Camille Martin'
      );
      expect(getValue('Services ou Directions pilotes', mesure, data)).toBe(
        'Service urbanisme'
      );
    });

    it('laisse vides les colonnes pilotes et services de la ligne Total', () => {
      expect(getValue('Personnes pilotes', total, data)).toBe('');
      expect(getValue('Services ou Directions pilotes', total, data)).toBe('');
    });

    // pas de cellule écrite, comme pour une mesure sans pilote
    it.each([
      ['une sous-mesure', sousMesure],
      ['une tâche', tache],
    ])("n'écrit pas les pilotes et services posés sur %s", (_, row) => {
      expect(getValue('Personnes pilotes', row, data)).toBeUndefined();
      expect(
        getValue('Services ou Directions pilotes', row, data)
      ).toBeUndefined();
    });
  });
});

describe("Export d'un audit externe partiel", () => {
  function audit() {
    const snapshot = createSnapshot();
    snapshot.jalon = SnapshotJalonEnum.AUDIT_EXTERNE_PARTIEL;
    snapshot.scoresPayload.jalon = snapshot.jalon;
    snapshot.scoresPayload.scores = createScoreRow(
      'cae',
      ActionTypeEnum.REFERENTIEL,
      {
        pointReferentiel: 500,
        pointPotentiel: 437.5,
        pointFait: 137.58,
      }
    ).score1;
    snapshot.scoresPayload.scores.actionsEnfant.push(
      createScoreRow('cae_1', ActionTypeEnum.AXE, {
        pointPotentiel: 91.5,
        pointFait: 32.08,
      }).score1
    );
    return snapshot;
  }

  function complete() {
    const snapshot = createSnapshot();
    const root = createScoreRow('cae', ActionTypeEnum.REFERENTIEL, {
      pointPotentiel: 500,
      pointFait: 40,
    }).score1;
    const axe = createScoreRow('cae_1', ActionTypeEnum.AXE, {
      pointPotentiel: 100,
      pointFait: 40,
    }).score1;
    axe.actionsEnfant.push(
      createScoreRow('cae_1.1', ActionTypeEnum.SOUS_AXE, {
        pointPotentiel: 90,
        pointFait: 40,
      }).score1
    );
    root.actionsEnfant.push(axe);
    snapshot.scoresPayload.scores = root;
    return snapshot;
  }

  it.each([1, 2] as const)(
    "conserve les mesures et les formules du côté complet avec l'audit en position %i",
    async (index) => {
      const data = createScoreComparisonData();
      data.referentielId = 'cae';
      data.exportMode = ExportMode.COMPARISON;
      data.snapshot1 = index === 1 ? audit() : complete();
      data.snapshot2 = index === 2 ? audit() : complete();
      data.scoreRows = buildScoreRows(data.snapshot1, data.snapshot2, true);
      expect(data.scoreRows.map(({ actionId }) => actionId)).toEqual([
        'cae',
        'cae_1',
        'cae_1.1',
      ]);

      const columns = buildColumns(data.exportMode, data.referentielId);
      const workbook = new Workbook();
      const sheet = workbook.addWorksheet('Scores');
      buildRows(data, sheet);
      const total = sheet.rowCount - 2;
      const start = getColumnIndex(columns, `potentiel${index}`) + 1;
      const other =
        getColumnIndex(columns, index === 1 ? 'pointFait2' : 'pointFait1') + 1;
      expect(sheet.getCell(total, start).value).toBe(437.5);
      expect(sheet.getCell(total, start + 1).value).toBe(137.58);
      expect(sheet.getCell(total, start + 2).value).toBe(0.3145);
      expect(sheet.getCell(total, start + 2).numFmt).toBe('0.00%');
      expect(sheet.getCell(total + 1, start + 1).value).toBe(32.08);
      for (let offset = 0; offset < 7; offset++) {
        if (offset >= 3)
          expect(sheet.getCell(total, start + offset).value).toBeNull();
        expect(sheet.getCell(total + 2, start + offset).value).toBeNull();
      }
      const detail = sheet.getCell(total + 2, other);
      expect(detail.value).toBe(40);
      expect(sheet.getCell(total + 1, other).formula).toBe(detail.address);
      const csv = Buffer.from(await workbook.csv.writeBuffer()).toString();
      expect(csv).toContain('437.5,137.58,0.3145,,,,,');
    }
  );
});
