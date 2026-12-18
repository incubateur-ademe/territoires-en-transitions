import type { LlmCallEvent } from '@tet/backend/utils/llm/llm-observer';
import type { LlmService } from '@tet/backend/utils/llm/llm.service';
import type { AiPlanImportProfile } from '@tet/domain/plans';
import type { ReadDocument } from '../pipeline/document/document-page';

export type EvalFile = {
  file: string;
  out: string | undefined;
  buffer: Buffer;
  mimeType: string;
};

export type EvalExit = { mode: 'exit'; code: number; message: string };
export type EvalCliValues = Record<string, string | boolean | undefined>;
export type EvalCliOption = {
  type: 'string' | 'boolean';
  required?: boolean;
  valueName?: string;
};
export type ReportStep = (step: string) => void;

export type EvalLlmContext = {
  llm: LlmService;
  events: LlmCallEvent[];
  provider: string;
  model: string | undefined;
  close: () => Promise<void>;
};

export type EvalContext = {
  createLlm: () => Promise<EvalLlmContext>;
  reportStep: ReportStep;
  printDocumentStats: (document: ReadDocument) => void;
};

/** Une évaluation préparée ne démarre le modèle qu'à l'exécution explicite. */
export type ProfileEvalInput = EvalFile & {
  mode: 'profile';
  evaluate: (context: EvalContext) => Promise<number>;
};

/** Extension CLI sans dépendance au démarrage de Nest ni au fournisseur réel. */
export interface EvalProfile {
  readonly profile: AiPlanImportProfile;
  readonly label: string;
  readonly options: Record<string, EvalCliOption>;
  readonly description: string;
  /** Les options requises et leur compatibilité sont validées par la CLI. */
  readInput(
    values: EvalCliValues,
    readSource: () => Promise<EvalFile | EvalExit>
  ): Promise<ProfileEvalInput | EvalExit>;
}
