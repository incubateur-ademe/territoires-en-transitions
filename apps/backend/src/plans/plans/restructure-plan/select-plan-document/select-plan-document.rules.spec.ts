import {
  PlanDocumentCandidate,
  selectPlanDocument,
} from './select-plan-document.rules';

let nextId = 1;
const candidate = (
  overrides: Partial<PlanDocumentCandidate>
): PlanDocumentCandidate => ({
  fichierId: nextId++,
  filename: 'document.pdf',
  hash: 'hash',
  slot: 'additionnel',
  etape: 'aval',
  sizeBytes: 1_000_000,
  ...overrides,
});

describe('selectPlanDocument', () => {
  it('prefers the programme slot, aval before amont', () => {
    const aval = candidate({ slot: 'pcaet_plan_actions', etape: 'aval' });
    const amont = candidate({ slot: 'pcaet_plan_actions', etape: 'amont' });
    const result = selectPlanDocument([amont, aval]);
    expect(result).toMatchObject({
      success: true,
      data: { fichierId: aval.fichierId, origin: 'case_programme' },
    });
  });

  it('falls back on the global slot', () => {
    const global = candidate({ slot: 'pcaet_document_global' });
    const result = selectPlanDocument([global]);
    expect(result).toMatchObject({
      success: true,
      data: { fichierId: global.fichierId, origin: 'case_global' },
    });
  });

  it('picks the additional PDF named after the programme', () => {
    const programme = candidate({
      filename: "GrandChatelleraultPland'actionadopté.pdf",
    });
    const other = candidate({ filename: 'Diagnostic.pdf' });
    const result = selectPlanDocument([other, programme]);
    expect(result).toMatchObject({
      success: true,
      data: {
        fichierId: programme.fichierId,
        origin: 'additionnel_programme',
      },
    });
  });

  it('excludes a bigger deliberation file', () => {
    const delib = candidate({
      filename: 'CCDombes_DELIB-23261_ApprobationProgrammeAction.pdf',
      sizeBytes: 4_000_000,
    });
    const fiches = candidate({
      filename: 'CCDombes_PCAET_FichesActions.pdf',
      sizeBytes: 300_000,
    });
    const result = selectPlanDocument([delib, fiches]);
    expect(result).toMatchObject({
      success: true,
      data: {
        fichierId: fiches.fichierId,
        origin: 'additionnel_programme',
      },
    });
  });

  it('accepts an additional spreadsheet named action', () => {
    const sheet = candidate({
      filename: "20220919_PCAET CCAM_Plan d'Actions_V2.xlsx",
    });
    const result = selectPlanDocument([sheet]);
    expect(result).toMatchObject({
      success: true,
      data: { fichierId: sheet.fichierId, origin: 'additionnel_tableur' },
    });
  });

  it('rejects a chosen document above 25 MB', () => {
    const big = candidate({
      filename: 'PCAET_complet.pdf',
      sizeBytes: 30 * 1024 * 1024,
    });
    expect(selectPlanDocument([big])).toMatchObject({
      success: false,
      error: 'document_trop_gros',
    });
  });

  it('rejects a chosen document with an unreadable format', () => {
    const zip = candidate({ filename: "Programme d'action PCAET.zip" });
    expect(selectPlanDocument([zip])).toMatchObject({
      success: false,
      error: 'format_non_lu',
    });
  });

  it('falls back on a lower-ranked readable document when the best one is unreadable', () => {
    const zip = candidate({
      filename: "Programme d'action PCAET.zip",
      slot: 'pcaet_plan_actions',
    });
    const pdf = candidate({ filename: 'PCAET_rapport_final.pdf' });
    expect(selectPlanDocument([zip, pdf])).toMatchObject({
      success: true,
      data: { fichierId: pdf.fichierId, origin: 'additionnel_pcaet' },
    });
  });

  it('returns sans_document when there is no candidate', () => {
    expect(selectPlanDocument([])).toMatchObject({
      success: false,
      error: 'sans_document',
    });
  });
});
