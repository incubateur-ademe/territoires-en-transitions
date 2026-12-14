import { describe, expect, it } from 'vitest';
import type { DemarchePcaetExportSnapshotRow } from '../download-exports/resolve-demarche-pcaet-exports.rules';
import {
  buildPlansArchiveFilename,
  buildPlansArchiveManifest,
  resolvePlanSource,
  SANS_PLAN_A_LA_SOUMISSION,
  SANS_PLAN_ABOUTI,
} from './export-dossiers-plans.rules';
import { ExclusionReasonEnum } from './export-dossiers.rules';
import { makeLigne } from './export-dossiers.test-fixture';

let nextId = 1;
const row = (
  attributs: Partial<DemarchePcaetExportSnapshotRow>
): DemarchePcaetExportSnapshotRow => ({
  id: nextId++,
  transition: 'publier',
  type: 'plan',
  createdAt: '2026-11-20T10:00:00Z',
  storagePath: `1/publier/essai/${attributs.type ?? 'plan'}.xlsx`,
  filename: 'PCAET_Agglo_Plan_publie_2026-11-20.xlsx',
  ...attributs,
});

const publie = { demarcheStatus: 'publie' as const };

describe('resolvePlanSource', () => {
  it('prend le plan complet de la dernière transition, jamais sa variante expurgée', () => {
    expect(
      resolvePlanSource(
        publie,
        [
          row({
            transition: 'transmettre_pour_avis',
            createdAt: '2026-10-01T10:00:00Z',
            storagePath: 'ancien.xlsx',
          }),
          row({ type: 'plan_expurge', storagePath: 'expurge.xlsx' }),
          row({ storagePath: 'complet.xlsx' }),
        ],
        true
      )
    ).toEqual({
      type: 'fige',
      transition: 'publier',
      storagePath: 'complet.xlsx',
      date: new Date('2026-11-20T10:00:00Z'),
    });
  });

  it('sans plan figé à la dernière transition, ne va pas chercher celui du jour', () => {
    expect(
      resolvePlanSource(publie, [row({ type: 'indicateurs' })], true)
    ).toEqual({ type: 'sans_plan', reason: SANS_PLAN_A_LA_SOUMISSION });
  });

  it('sans export figé, construit le plan du jour s’il en a un abouti', () => {
    expect(resolvePlanSource(publie, [], true)).toEqual({ type: 'base' });
    expect(resolvePlanSource(publie, [], false)).toEqual({
      type: 'sans_plan',
      reason: SANS_PLAN_ABOUTI,
    });
  });
});

describe('buildPlansArchiveManifest', () => {
  it('une ligne par dossier absent de l’archive, avec son motif, par nom', () => {
    expect(
      buildPlansArchiveManifest(
        [
          {
            ligne: makeLigne({ nom: 'CC Zeta' }),
            reason: ExclusionReasonEnum.NON_TRANSMIS,
          },
        ],
        [{ ligne: makeLigne({ nom: 'CA\nAlpha' }), reason: SANS_PLAN_ABOUTI }]
      )
    ).toBe(
      `CA Alpha — ${SANS_PLAN_ABOUTI}\nCC Zeta — Dépôt non transmis à ce service\n`
    );
  });

  it('rien à dire, pas de manifeste', () => {
    expect(buildPlansArchiveManifest([], [])).toBeNull();
  });
});

describe('buildPlansArchiveFilename', () => {
  it('porte le nombre de dépôts et la date', () => {
    expect(buildPlansArchiveFilename(3, new Date('2026-12-13T10:00:00Z'))).toBe(
      'PCAET_Plans_3-depots_2026-12-13.zip'
    );
  });
});
