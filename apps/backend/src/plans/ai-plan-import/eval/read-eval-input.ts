import {
  ElectrificationConfig,
  electrificationConfigSchema,
  AI_PLAN_IMPORT_DOCUMENT_FORMATS,
  ElectrificationImportFormatRules,
} from '@tet/domain/plans';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { parseArgs } from 'node:util';
import { detectSourceMimeType } from '../enqueue-import/detect-source-mime-type';
import {
  AiPlanImportProfileEnum,
  aiPlanImportProfileSchema,
} from '../models/import-profile';
import type { EvalRun, ManualReference } from './eval-metrics';
import {
  actionLevelSchema,
  actionsWithoutFicheSchema,
  type ImportChoice,
  themeGroupingSchema,
} from '../models/import-question';

const DECLARED_MIME_BY_EXTENSION: Record<string, string> = Object.fromEntries(
  Object.values(AI_PLAN_IMPORT_DOCUMENT_FORMATS).map(
    ({ extension, mimeType }) => [extension, mimeType]
  )
);

const USAGE = `Usage : run-ai-import-eval --file <${Object.keys(
  AI_PLAN_IMPORT_DOCUMENT_FORMATS
).join('|')}> [--out <json>] [--ref <json>]
  [--instructions "<consignes>"] [--no-verifications] [--no-sous-actions]
  [--profile generic|pcaet|annexe-3-electrification] [--catalogue <json>]
  [--type-plan "<libellé>"]   (hors PCAET : type du plan donné au modèle, ex. "Plan Mobilité")
  [--action-level fiche|etape]   (réponse à la question du niveau de l'action ; segmente à ce niveau même sans question)
  [--theme-grouping grouped|separate]   (réponse à la question des thèmes que la synthèse réunit, quand elle se pose)
  [--actions-without-fiche all|with-fiche]   (réponse à la question des actions qu'un récapitulatif liste sans fiche, quand elle se pose)
       --profile annexe-3-electrification --catalogue <json> : canevas ${
         ElectrificationImportFormatRules.label
       }, références non résolues
       (appels réels possibles : lancement humain uniquement)
       (incompatible avec --ref, --instructions, --no-verifications, --no-sous-actions, --action-level, --theme-grouping, --actions-without-fiche et --lecture-seule)
       run-ai-import-eval --file <xlsx|csv> --lecture-seule   (aucun appel au modèle)`;

type EvalFile = {
  file: string;
  out: string | undefined;
  buffer: Buffer;
  mimeType: string;
};

export type GenericEvalInput = EvalFile & {
  mode: 'generic';
  reference: EvalRun | ManualReference | null;
  options: {
    profile:
      | typeof AiPlanImportProfileEnum.GENERIC
      | typeof AiPlanImportProfileEnum.PCAET;
    withSecteurs: boolean;
    planTypeLabel: string | undefined;
    instructions: string;
    withVerifications: boolean;
    withSousActions: boolean;
    /**
     * Les réponses imposées aux doutes de la lecture, comme les donnerait
     * l'utilisateur ; un doute sans réponse imposée prend le choix proposé.
     */
    choices: ImportChoice[];
  };
};

export type EvalInput =
  | GenericEvalInput
  | (EvalFile & { mode: 'electrification'; catalogue: ElectrificationConfig })
  | (EvalFile & { mode: 'workbook' });

type EvalExit = { mode: 'exit'; code: number; message: string };

/** Valide les options et les fichiers avant tout démarrage de Nest ou du modèle. */
export const readEvalInput = async (): Promise<EvalInput | EvalExit> => {
  const { values } = parseArgs({
    options: {
      file: { type: 'string' },
      out: { type: 'string' },
      catalogue: { type: 'string' },
      ref: { type: 'string' },
      profile: { type: 'string', default: AiPlanImportProfileEnum.GENERIC },
      instructions: { type: 'string', default: '' },
      'type-plan': { type: 'string' },
      'action-level': { type: 'string' },
      'theme-grouping': { type: 'string' },
      'actions-without-fiche': { type: 'string' },
      'no-verifications': { type: 'boolean', default: false },
      'no-sous-actions': { type: 'boolean', default: false },
      'lecture-seule': { type: 'boolean', default: false },
      help: { type: 'boolean', default: false },
    },
  });
  if (values.help || !values.file) {
    return { mode: 'exit', code: values.help ? 0 : 1, message: USAGE };
  }
  const actionLevel = actionLevelSchema
    .optional()
    .safeParse(values['action-level']);
  const themeGrouping = themeGroupingSchema
    .optional()
    .safeParse(values['theme-grouping']);
  const actionsWithoutFiche = actionsWithoutFicheSchema
    .optional()
    .safeParse(values['actions-without-fiche']);
  if (
    !actionLevel.success ||
    !themeGrouping.success ||
    !actionsWithoutFiche.success
  ) {
    return { mode: 'exit', code: 1, message: USAGE };
  }
  const profile = aiPlanImportProfileSchema.safeParse(values.profile);
  if (!profile.success) {
    return {
      mode: 'exit',
      code: 1,
      message: `✗ Profil inconnu : ${values.profile}`,
    };
  }
  const electrification =
    profile.data === AiPlanImportProfileEnum.ELECTRIFICATION;
  if (
    electrification &&
    (values.ref !== undefined ||
      values.instructions !== '' ||
      values['type-plan'] !== undefined ||
      values['no-verifications'] ||
      values['no-sous-actions'] ||
      values['lecture-seule'] ||
      values['action-level'] !== undefined ||
      values['theme-grouping'] !== undefined ||
      values['actions-without-fiche'] !== undefined)
  ) {
    return {
      mode: 'exit',
      code: 1,
      message:
        '✗ Le profil Électrification accepte seulement --file, --out, --catalogue et --profile ; les options du parcours générique ne sont pas applicables.',
    };
  }

  if (electrification !== Boolean(values.catalogue)) {
    return {
      mode: 'exit',
      code: 1,
      message:
        '✗ --catalogue <json> est obligatoire pour Électrification et réservé à ce profil.',
    };
  }
  const catalogue = values.catalogue
    ? electrificationConfigSchema.parse(
        JSON.parse(await readFile(values.catalogue, 'utf-8'))
      )
    : null;
  const buffer = await readFile(values.file);
  const declaredMime =
    DECLARED_MIME_BY_EXTENSION[extname(values.file).toLowerCase()] ?? '';
  const mimeType = detectSourceMimeType(buffer, declaredMime);
  if (mimeType === null) {
    return {
      mode: 'exit',
      code: 1,
      message: `✗ Format non supporté : ${values.file}`,
    };
  }
  const source = { file: values.file, out: values.out, buffer, mimeType };
  if (profile.data === AiPlanImportProfileEnum.ELECTRIFICATION) {
    return ElectrificationImportFormatRules.isMimeTypeSupported(mimeType) &&
      catalogue
      ? {
          ...source,
          mode: 'electrification',
          catalogue,
        }
      : {
          mode: 'exit',
          code: 1,
          message: `✗ Le profil Électrification accepte les canevas officiels au format ${ElectrificationImportFormatRules.label}.`,
        };
  }
  if (values['lecture-seule']) {
    return { ...source, mode: 'workbook' };
  }
  // Une référence illisible arrête tout avant le premier appel payant.
  const reference = values.ref
    ? (JSON.parse(await readFile(values.ref, 'utf-8')) as
        | EvalRun
        | ManualReference)
    : null;
  return {
    ...source,
    mode: 'generic',
    reference,
    options: {
      profile: profile.data,
      withSecteurs: profile.data === AiPlanImportProfileEnum.PCAET,
      planTypeLabel:
        profile.data === AiPlanImportProfileEnum.PCAET
          ? undefined
          : values['type-plan'],
      instructions: values.instructions,
      withVerifications: !values['no-verifications'],
      withSousActions: !values['no-sous-actions'],
      choices: [
        ...(actionLevel.data
          ? [{ kind: 'action-level' as const, actionLevel: actionLevel.data }]
          : []),
        ...(themeGrouping.data
          ? [{ kind: 'theme-grouping' as const, grouping: themeGrouping.data }]
          : []),
        ...(actionsWithoutFiche.data
          ? [
              {
                kind: 'actions-without-fiche' as const,
                actions: actionsWithoutFiche.data,
              },
            ]
          : []),
      ],
    },
  };
};
