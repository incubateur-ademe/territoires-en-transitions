import { ConsoleLogger } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import ConfigurationService from '@tet/backend/utils/config/configuration.service';
import { initGoogleCloudCredentials } from '@tet/backend/utils/google-sheets/gcloud.helper';
import { LlmCallEvent, LlmObserver } from '@tet/backend/utils/llm/llm-observer';
import { LlmService } from '@tet/backend/utils/llm/llm.service';
import { failure } from '@tet/backend/utils/result.type';
import { AI_PLAN_IMPORT_DOCUMENT_FORMATS } from '@tet/domain/plans';
import { basename } from 'node:path';
import { InterpretElectrificationValues } from '../electrification/extract-plan/interpret-electrification-values';
import { ElectrificationExtractionErrors } from '../electrification/extract-plan/electrification-extraction.errors';
import { AiPlanImportProfileEnum } from '../models/import-profile';
import { analyzeWorkbook } from '../pipeline/analyze-workbook/analyze-workbook';
import { computeLlmCallMetrics } from '../pipeline/compute-import-metrics';
import { ReadDocument } from '../pipeline/document/document-page';
import { buildLlmOcrPage } from '../pipeline/read-document/llm-ocr-page';
import { readDocument } from '../pipeline/read-document/read-document';
import { readImportSource } from '../pipeline/read-document/read-import-source';
import { runImportPipeline } from '../pipeline/run-import-pipeline';
import {
  type ActionLevelDoubt,
  type ImportChoice,
  proposedChoiceOf,
  toReadingChoices,
} from '../models/import-question';
import { detectReadingDoubts } from '../pipeline/segment-document/segment-document';
import { describeWorkbookAnalysis } from './describe-workbook-analysis';
import {
  buildEvalOutput,
  buildEvalTrace,
  type EvalTrace,
  print,
  printEvalSummary,
  writeOutput,
} from './eval-output';
import { EvalModule } from './eval.module';
import type { EvalInput, GenericEvalInput } from './read-eval-input';

type ReportStep = (step: string) => void;
type EvalLlmContext = {
  llm: LlmService;
  events: LlmCallEvent[];
  provider: string;
  model: string | undefined;
  close: () => Promise<void>;
};

class CollectingLlmObserver extends LlmObserver {
  readonly events: LlmCallEvent[] = [];

  onCall(event: LlmCallEvent): void {
    this.events.push(event);
  }
}

export const evaluateImport = async (
  input: EvalInput,
  reportStep: ReportStep
): Promise<number> => {
  switch (input.mode) {
    case 'electrification':
      return evaluateElectrification(input, reportStep);
    case 'workbook':
      return printWorkbookAnalysis(input);
    case 'generic':
      return evaluateGenericImport(input, reportStep);
  }
};

/** Le parcours générique a besoin du fournisseur dès la lecture (OCR). */
const withEvalLlm = async <T>(
  evaluate: (context: EvalLlmContext) => Promise<T>
): Promise<T> => {
  const context = await createEvalLlm();
  try {
    return await evaluate(context);
  } finally {
    await context.close();
  }
};

const createEvalLlm = async (): Promise<EvalLlmContext> => {
  // Comme main.ts : Vertex utilise le compte de service du .env, pas le
  // compte gcloud personnel du poste.
  initGoogleCloudCredentials();
  const observer = new CollectingLlmObserver();
  const moduleRef = await Test.createTestingModule({ imports: [EvalModule] })
    // Garder visibles les réponses tronquées et les erreurs du fournisseur.
    .setLogger(new ConsoleLogger({ logLevels: ['error', 'warn'] }))
    .overrideProvider(LlmObserver)
    .useValue(observer)
    .compile();
  const app = moduleRef.createNestApplication();
  try {
    await app.init();
    const llm = app.get(LlmService);
    const config = app.get(ConfigurationService);
    const provider = config.get('LLM_PROVIDER');
    const model = llm.modelFor('strong');
    print(
      `⚠ Appels réels possibles à ${provider} (${model ?? 'modèle non défini'})`
    );
    return {
      llm,
      events: observer.events,
      provider,
      model,
      close: () => app.close(),
    };
  } catch (error) {
    await app.close();
    throw error;
  }
};

const evaluateGenericImport = async (
  input: GenericEvalInput,
  reportStep: ReportStep
): Promise<number> => {
  const output = await withEvalLlm(async ({ llm, events, provider, model }) => {
    const ocrPage = buildLlmOcrPage(llm);
    reportStep('lecture du document');
    const document = await readDocument(input, {
      ocr: ocrPage ? { ocrPage } : undefined,
    });
    if (!document.success) {
      print(`✗ Lecture impossible : ${JSON.stringify(document.error)}`);
      return null;
    }
    printDocumentStats(document.data);
    const doubts =
      llm.capabilities.strategy === 'segmented'
        ? detectReadingDoubts(document.data)
        : [];
    const question =
      doubts.find(
        (doubt): doubt is ActionLevelDoubt => doubt.kind === 'action-level'
      ) ?? null;
    // Une réponse imposée prend la consigne de ce que dit le doute, comme
    // celle de l'utilisateur ; les autres doutes gardent le choix proposé.
    // Sans réponse imposée, le pipeline applique lui-même les choix proposés.
    const { choices: imposed, ...pipelineOptions } = input.options;
    const choices: ImportChoice[] = [
      ...doubts.map(
        (doubt) =>
          imposed.find(({ kind }) => kind === doubt.kind) ??
          proposedChoiceOf(doubt)
      ),
      ...imposed.filter(
        ({ kind }) => !doubts.some((doubt) => doubt.kind === kind)
      ),
    ];
    const readingChoices = toReadingChoices(doubts, choices);
    const options = {
      ...pipelineOptions,
      readingChoices: imposed.length > 0 ? readingChoices : undefined,
    };
    const themeDoubt = doubts.find(({ kind }) => kind === 'theme-grouping');
    if (themeDoubt?.kind === 'theme-grouping') {
      print(
        `Question : thèmes réunis par la synthèse, ${themeDoubt.groups
          .map(
            ({ label, labelPage, variants }) =>
              `« ${label} » (p. ${labelPage}) pour ${variants.length} thèmes`
          )
          .join(', ')}, proposé : ${themeDoubt.proposed}, retenu : ${
          readingChoices.themeGrouping?.grouping
        }`
      );
    }
    const withoutFicheDoubt = doubts.find(
      ({ kind }) => kind === 'actions-without-fiche'
    );
    if (withoutFicheDoubt?.kind === 'actions-without-fiche') {
      print(
        `Question : ${
          withoutFicheDoubt.listed
        } actions au récapitulatif (p. ${withoutFicheDoubt.tablePages.join(
          ', '
        )}), ${withoutFicheDoubt.withoutFiche} sans fiche, proposé : ${
          withoutFicheDoubt.proposed
        }, retenu : ${readingChoices.actionsWithoutFiche}`
      );
    }
    if (question) {
      print(
        `Question : action = « ${question.fiches.exampleTitle} » (${
          question.fiches.count
        }) ou « ${question.etapes.exampleTitle} » (${
          question.etapes.count
        }), proposé : ${question.proposed}, retenu : ${
          imposed.some(({ kind }) => kind === 'action-level')
            ? readingChoices.actionLevel
            : `${question.proposed} (proposé)`
        }`
      );
    }

    const startedAt = Date.now();
    let trace: EvalTrace | null = null;
    let allUnits: Parameters<typeof buildEvalTrace>[0]['allUnits'] = null;
    const titlesByStep: Parameters<typeof buildEvalTrace>[0]['titlesByStep'] =
      {};
    const outcome = await runImportPipeline(llm, {
      document: document.data,
      ...options,
      disabledFields: [],
      // Sans base, aucun effet attendu ; le profil PCAET conserve ses secteurs.
      effetsAttendus: [],
      currentDate: new Date().toISOString(),
      onCheckpoint: async ({ skeleton, units, completedStep, progress }) => {
        if (completedStep === 'reading') {
          allUnits = units;
        }
        titlesByStep[completedStep] = progress.actions.map(
          (action) => action.titre
        );
        trace = buildEvalTrace({
          skeleton,
          units,
          allUnits,
          titlesByStep,
          questions: doubts.map((doubt) => ({
            doubt,
            choice: choices.find(({ kind }) => kind === doubt.kind) ?? null,
          })),
        });
      },
      onStepStatesChange: async (stepStates) => {
        const step = `pipeline ${JSON.stringify(stepStates)}, ${
          events.length
        } appel(s) au modèle`;
        reportStep(step);
        print(`  ${Math.round((Date.now() - startedAt) / 1000)} s · ${step}`);
      },
    });
    reportStep('écriture du résultat');
    return buildEvalOutput({
      input,
      readingChoices,
      outcome,
      trace,
      events,
      durationMs: Date.now() - startedAt,
      provider,
      model,
    });
  });
  if (!output) return 1;

  const outPath = await writeOutput(output, {
    file: input.file,
    out: input.out,
    provider: output.provider,
  });
  printEvalSummary(output);
  print(`→ ${outPath}`);
  return output.status === 'done' ? 0 : 1;
};

const printDocumentStats = ({ stats, ocrFailures }: ReadDocument): void => {
  print(
    `Document : ${stats.pageCount} page(s), ${stats.textPages} lue(s), ${stats.ocrPages} transcrite(s), ${stats.emptyPages} vide(s)`
  );
  if (ocrFailures.length > 0) {
    print(
      `  OCR en échec sur ${
        ocrFailures.length
      } page(s), gardées telles quelles : ${ocrFailures
        .map((f) => `p${f.pageIndex + 1} (${f.reason})`)
        .join(', ')}`
    );
  }
};

/** Sans base ni worker : ce résultat ne qualifie pas la création du plan. */
const evaluateElectrification = async (
  input: Extract<EvalInput, { mode: 'electrification' }>,
  reportStep: ReportStep
): Promise<number> => {
  reportStep('lecture du document');
  const startedAt = Date.now();
  let contextPromise: Promise<EvalLlmContext> | undefined;
  const interpretations: { request: unknown; response: unknown }[] = [];
  let stage: 'document' | 'extraction' = 'document';
  let result: Awaited<ReturnType<typeof InterpretElectrificationValues.run>>;
  try {
    // Le PDF nécessite le modèle pour sa disposition et éventuellement l'OCR.
    // La lecture Word conserve l'initialisation différée des appels ciblés.
    if (input.mimeType === AI_PLAN_IMPORT_DOCUMENT_FORMATS.pdf.mimeType)
      contextPromise = createEvalLlm();
    const document = contextPromise
      ? await readImportSource((await contextPromise).llm, input)
      : await readDocument(input);
    if (!document.success) {
      print(`✗ Lecture impossible : ${JSON.stringify(document.error)}`);
      result = failure([
        ElectrificationExtractionErrors.fromDocument(document.error),
      ]);
    } else {
      stage = 'extraction';
      printDocumentStats(document.data);
      print(
        'Électrification : extraction sans résolution des références ni écriture.'
      );
      reportStep('extraction Électrification');
      result = await InterpretElectrificationValues.run({
        document: document.data,
        catalogue: input.catalogue,
        llm: {
          generateStructured: async (args) => {
            contextPromise ??= createEvalLlm();
            const { llm } = await contextPromise;
            const completion = await llm.generateStructured(args);
            interpretations.push({
              request: JSON.parse(args.prompt),
              response: completion.success
                ? completion.data.data
                : { error: completion.error },
            });
            return completion;
          },
        },
      });
    }
  } finally {
    if (contextPromise) await (await contextPromise).close();
  }
  const context = await contextPromise;
  const provider = context?.provider ?? 'deterministic';
  const issues = result.success ? [] : result.error;
  const output = {
    file: basename(input.file),
    provider,
    model: context?.model,
    generatedAt: new Date().toISOString(),
    profile: AiPlanImportProfileEnum.ELECTRIFICATION,
    stage,
    referencesResolved: false,
    status: result.success ? 'done' : 'failed',
    checkpoint: result.success ? result.data : null,
    trace: { interpretations },
    report: { issues, qualitativeReview: null },
    metrics: {
      ...computeLlmCallMetrics(context?.events ?? []),
      durationMs: Date.now() - startedAt,
    },
  };
  reportStep('écriture du résultat');
  const outPath = await writeOutput(output, {
    file: input.file,
    out: input.out,
    provider,
  });
  print(
    result.success
      ? 'Extraction terminée. Les références, le catalogue et les permissions restent à valider par le résolveur.'
      : '✗ Extraction Électrification en échec.'
  );
  for (const issue of issues) {
    print(
      `  ${issue.code} : ${issue.message}${
        issue.location ? ` (${issue.location})` : ''
      }`
    );
  }
  print(
    `Appels ${output.metrics.calls} · tokens ${
      output.metrics.tokens.totalTokens
    } · interprétations ${
      result.success ? result.data.interpretations.length : 0
    }`
  );
  print(`→ ${outPath}`);
  return result.success ? 0 : 1;
};

/** Avant tout module Nest ; sans option d'OCR, aucun modèle n'est appelé. */
const printWorkbookAnalysis = async (
  input: Extract<EvalInput, { mode: 'workbook' }>
): Promise<number> => {
  const read = await readDocument(input);
  if (!read.success) {
    print(`✗ Lecture impossible : ${JSON.stringify(read.error)}`);
    return 1;
  }
  const { workbook } = read.data;
  if (!workbook) {
    print('✗ --lecture-seule ne lit que les tableurs (xlsx, csv).');
    return 1;
  }
  describeWorkbookAnalysis(analyzeWorkbook(workbook)).forEach(print);
  return 0;
};
