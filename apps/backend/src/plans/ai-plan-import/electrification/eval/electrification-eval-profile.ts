import {
  AI_PLAN_IMPORT_DOCUMENT_FORMATS,
  AiPlanImportProfileEnum,
  ElectrificationConfig,
  electrificationConfigSchema,
  ElectrificationImportFormatRules,
} from '@tet/domain/plans';
import { failure } from '@tet/backend/utils/result.type';
import assert from 'node:assert';
import { readFile } from 'node:fs/promises';
import { basename } from 'node:path';
import type {
  EvalCliValues,
  EvalContext,
  EvalExit,
  EvalFile,
  EvalLlmContext,
  EvalProfile,
  ProfileEvalInput,
} from '../../eval/eval-profile.interface';
import { print, writeOutput } from '../../eval/eval-output';
import { computeLlmCallMetrics } from '../../pipeline/compute-import-metrics';
import { readDocument } from '../../pipeline/read-document/read-document';
import { readPdfFormPages } from '../../pipeline/read-document/read-pdf';
import { readImportSource } from '../../pipeline/read-document/read-import-source';
import { ElectrificationExtractionErrors } from '../extract-plan/electrification-extraction.errors';
import { InterpretElectrificationValues } from '../extract-plan/interpret-electrification-values';

/** Options, validation et rapport propres à l'évaluation du canevas. */
export class ElectrificationEvalProfile implements EvalProfile {
  readonly profile = AiPlanImportProfileEnum.ELECTRIFICATION;
  readonly label = 'Électrification';
  readonly options = {
    catalogue: { type: 'string' as const, required: true, valueName: 'json' },
  };
  readonly description = `canevas ${ElectrificationImportFormatRules.label}, références non résolues`;

  async readInput(
    values: EvalCliValues,
    readSource: () => Promise<EvalFile | EvalExit>
  ): Promise<ProfileEvalInput | EvalExit> {
    assert(typeof values.catalogue === 'string');
    const catalogue = electrificationConfigSchema.parse(
      JSON.parse(await readFile(values.catalogue, 'utf-8'))
    );
    const source = await readSource();
    if ('mode' in source) return source;
    if (
      !ElectrificationImportFormatRules.isMimeTypeSupported(source.mimeType)
    ) {
      return {
        mode: 'exit',
        code: 1,
        message: `✗ Le profil ${this.label} accepte les canevas officiels au format ${ElectrificationImportFormatRules.label}.`,
      };
    }
    return {
      ...source,
      mode: 'profile',
      evaluate: (context) => this.evaluate({ ...source, catalogue }, context),
    };
  }

  /** Sans base ni worker : ce résultat ne qualifie pas la création du plan. */
  private async evaluate(
    input: EvalFile & { catalogue: ElectrificationConfig },
    { reportStep, createLlm, printDocumentStats }: EvalContext
  ): Promise<number> {
    reportStep('lecture du document');
    const startedAt = Date.now();
    let contextPromise: Promise<EvalLlmContext> | undefined;
    const interpretations: { request: unknown; response: unknown }[] = [];
    let stage: 'document' | 'extraction' = 'document';
    let result: Awaited<ReturnType<typeof InterpretElectrificationValues.run>>;
    try {
      // L'OCR dépend des capacités du fournisseur. Un PDF texte peut ensuite
      // se lire sans appel au modèle si sa grille est exploitable.
      if (input.mimeType === AI_PLAN_IMPORT_DOCUMENT_FORMATS.pdf.mimeTypes[0])
        contextPromise = createLlm();
      const pdfContext = await contextPromise;
      const document = pdfContext
        ? await readImportSource(pdfContext.llm, input, readPdfFormPages)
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
          `${this.label} : extraction sans résolution des références ni écriture.`
        );
        reportStep(`extraction ${this.label}`);
        result = await InterpretElectrificationValues.run({
          document: document.data,
          catalogue: input.catalogue,
          llm: {
            generateStructured: async (args) => {
              contextPromise ??= createLlm();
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
      profile: this.profile,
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
        : `✗ Extraction ${this.label} en échec.`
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
  }
}
