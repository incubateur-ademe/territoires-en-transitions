import { z } from 'zod';

const id = z.string().min(1);
const field = { id, label: z.string().min(1) };
const interval = { start: z.iso.date(), end: z.iso.date() };

/** Questions regroupées par cellule source. Les valeurs proposées restent côté serveur. */
export const documentCorrectionSchema = z.discriminatedUnion('kind', [
  z.strictObject({ ...field, kind: z.literal('dates'), ...interval }),
  z.strictObject({ ...field, kind: z.literal('unit') }),
  z.strictObject({
    ...field,
    kind: z.literal('selection'),
    options: z
      .array(z.strictObject({ value: id, label: z.string().min(1) }))
      .min(1),
  }),
]);
export type DocumentCorrection = z.infer<typeof documentCorrectionSchema>;

const answer = z.discriminatedUnion('kind', [
  z.strictObject({
    id,
    kind: z.literal('dates'),
    dates: z
      .strictObject(interval)
      .refine(({ start, end }) => start <= end)
      .nullable(),
  }),
  z.strictObject({
    id,
    kind: z.literal('unit'),
    value: z
      .string()
      .trim()
      .min(1)
      .max(100)
      .regex(/^[^\r\n]+$/),
  }),
  z.strictObject({ id, kind: z.literal('selection'), value: id }),
]);

export const correctionsDoubtSchema = z.strictObject({
  kind: z.literal('document-corrections'),
  items: z.array(documentCorrectionSchema).min(1),
});
export const correctionsChoiceSchema = z.strictObject({
  kind: z.literal('document-corrections'),
  answers: z.array(answer).min(1),
});
export type CorrectionsChoice = z.output<typeof correctionsChoiceSchema>;

export const answersEveryCorrection = (
  items: DocumentCorrection[],
  choice: CorrectionsChoice
): boolean => {
  const parsed = correctionsChoiceSchema.safeParse(choice);
  if (!parsed.success || items.length !== parsed.data.answers.length)
    return false;
  const byId = new Map(
    parsed.data.answers.map((answer) => [answer.id, answer])
  );
  const selections = new Set<string>();
  return items.every((item) => {
    const response = byId.get(item.id);
    if (!response || response.kind !== item.kind) return false;
    byId.delete(item.id);
    if (item.kind !== 'selection') return true;
    if (response.kind !== 'selection' || selections.has(response.value))
      return false;
    selections.add(response.value);
    return item.options.some((option) => option.value === response.value);
  });
};
