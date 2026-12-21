import { AI_PLAN_IMPORT_DOCUMENT_FORMATS } from '@tet/domain/plans';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { parseArgs } from 'node:util';
import type {
  EvalExit,
  EvalFile,
  EvalCliOption,
  EvalCliValues,
  EvalProfile,
  ProfileEvalInput,
} from './eval-profile.interface';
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
    ({ extension, mimeTypes }) => [extension, mimeTypes[0]]
  )
);

const GENERIC_OPTIONS = {
  ref: { type: 'string' },
  instructions: { type: 'string', default: '' },
  'type-plan': { type: 'string' },
  'action-level': { type: 'string' },
  'theme-grouping': { type: 'string' },
  'actions-without-fiche': { type: 'string' },
  'no-verifications': { type: 'boolean', default: false },
  'no-sous-actions': { type: 'boolean', default: false },
  'lecture-seule': { type: 'boolean', default: false },
} as const;

const formatOption = ([name, option]: [string, EvalCliOption]): string =>
  `--${name}${
    option.type === 'string' ? ` <${option.valueName ?? 'valeur'}>` : ''
  }`;

const getUsage = (
  profiles: readonly EvalProfile[]
) => `Usage : run-ai-import-eval --file <${Object.keys(
  AI_PLAN_IMPORT_DOCUMENT_FORMATS
).join('|')}> [--out <json>] [--ref <json>]
  [--instructions "<consignes>"] [--no-verifications] [--no-sous-actions]
  [--profile ${aiPlanImportProfileSchema.options.join('|')}]
  [--type-plan "<libellé>"]   (hors PCAET : type du plan donné au modèle, ex. "Plan Mobilité")
  [--action-level fiche|etape]   (réponse à la question du niveau de l'action ; segmente à ce niveau même sans question)
  [--theme-grouping grouped|separate]   (réponse à la question des thèmes que la synthèse réunit, quand elle se pose)
  [--actions-without-fiche all|with-fiche]   (réponse à la question des actions qu'un récapitulatif liste sans fiche, quand elle se pose)
       ${profiles
         .map(
           (profile) =>
             `--profile ${profile.profile} ${Object.entries(profile.options)
               .map((option) =>
                 option[1].required
                   ? formatOption(option)
                   : `[${formatOption(option)}]`
               )
               .join(' ')} : ${profile.description}
       (incompatible avec ${Object.keys(GENERIC_OPTIONS)
         .map((option) => `--${option}`)
         .join(', ')})`
         )
         .join('\n       ')}
       Les évaluations peuvent appeler le modèle : lancement humain uniquement.
       run-ai-import-eval --file <xlsx|csv> --lecture-seule   (aucun appel au modèle)`;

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
  | ProfileEvalInput
  | (EvalFile & { mode: 'workbook' });

/** Valide les options et les fichiers avant tout démarrage de Nest ou du modèle. */
export const readEvalInput = async ({
  profiles,
  args,
}: {
  profiles: readonly EvalProfile[];
  args?: string[];
}): Promise<EvalInput | EvalExit> => {
  const usage = getUsage(profiles);
  const profileOptions = Object.fromEntries(
    profiles.flatMap((profile) => Object.entries(profile.options))
  );
  const { values } = parseArgs({
    args,
    options: {
      ...GENERIC_OPTIONS,
      ...profileOptions,
      file: { type: 'string' },
      out: { type: 'string' },
      profile: { type: 'string', default: AiPlanImportProfileEnum.GENERIC },
      help: { type: 'boolean', default: false },
    },
  });
  if (values.help || !values.file) {
    return { mode: 'exit', code: values.help ? 0 : 1, message: usage };
  }
  const profile = aiPlanImportProfileSchema.safeParse(values.profile);
  if (!profile.success) {
    return {
      mode: 'exit',
      code: 1,
      message: `✗ Profil inconnu : ${values.profile}`,
    };
  }
  const adapter = profiles.find(
    (candidate) => candidate.profile === profile.data
  );
  const profileValues: EvalCliValues = values;
  const reserved = profiles
    .filter((candidate) => candidate !== adapter)
    .flatMap((candidate) =>
      Object.keys(candidate.options).map((option) => ({
        option,
        profile: candidate.profile,
      }))
    )
    .find(({ option }) => profileValues[option] !== undefined);
  if (reserved) {
    return {
      mode: 'exit',
      code: 1,
      message: `✗ --${reserved.option} est réservé au profil ${reserved.profile}.`,
    };
  }
  const file = values.file;
  const readSource = () => readEvalSource(file, values.out);
  if (adapter) {
    const unsupported = Object.entries(GENERIC_OPTIONS).find(
      ([name, option]) =>
        profileValues[name] !== undefined &&
        (!('default' in option) || profileValues[name] !== option.default)
    );
    if (unsupported) {
      return {
        mode: 'exit',
        code: 1,
        message: `✗ --${unsupported[0]} n'est pas applicable au profil ${adapter.label}.`,
      };
    }
    const missing = Object.entries(adapter.options).find(
      ([name, option]) =>
        option.required &&
        (profileValues[name] === undefined || profileValues[name] === '')
    );
    if (missing) {
      return {
        mode: 'exit',
        code: 1,
        message: `✗ ${formatOption(missing)} est obligatoire pour ${
          adapter.label
        }.`,
      };
    }
    return adapter.readInput(profileValues, readSource);
  }
  if (
    profile.data !== AiPlanImportProfileEnum.GENERIC &&
    profile.data !== AiPlanImportProfileEnum.PCAET
  ) {
    return {
      mode: 'exit',
      code: 1,
      message: `✗ Profil sans évaluateur : ${profile.data}`,
    };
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
    return { mode: 'exit', code: 1, message: usage };
  }
  const source = await readSource();
  if ('mode' in source) return source;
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

const readEvalSource = async (
  file: string,
  out?: string
): Promise<EvalFile | EvalExit> => {
  const buffer = await readFile(file);
  const declaredMime =
    DECLARED_MIME_BY_EXTENSION[extname(file).toLowerCase()] ?? '';
  const mimeType = detectSourceMimeType(buffer, declaredMime);
  return mimeType === null
    ? { mode: 'exit', code: 1, message: `✗ Format non supporté : ${file}` }
    : { file, out, buffer, mimeType };
};
