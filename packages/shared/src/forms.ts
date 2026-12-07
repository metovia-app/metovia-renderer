import { z } from 'zod';

export const formFieldTypes = [
  'text',
  'textarea',
  'email',
  'number',
  'date',
  'select',
  'multiselect',
  'checkbox',
] as const;
const fieldId = z.string().regex(/^f_[a-zA-Z0-9_-]{1,64}$/);
const answer = z.union([
  z.string().max(10000),
  z.number().finite(),
  z.boolean(),
  z.array(z.string().max(200)).max(50),
]);
export const formAnswersSchema = z.record(fieldId, answer);
export type FormAnswers = z.infer<typeof formAnswersSchema>;
export const formFieldSchema = z.strictObject({
  id: fieldId,
  type: z.enum(formFieldTypes),
  label: z.string().trim().min(1).max(200),
  placeholder: z.string().max(200).default(''),
  help: z.string().max(1000).default(''),
  required: z.boolean().default(false),
  maxLength: z.number().int().min(1).max(10000).default(1000),
  min: z.number().finite().optional(),
  max: z.number().finite().optional(),
  options: z.array(z.string().trim().min(1).max(200)).max(50).default([]),
  condition: z
    .strictObject({
      fieldId,
      operator: z.enum(['equals', 'not_equals', 'contains']),
      value: z.union([z.string().max(200), z.boolean(), z.number().finite()]),
    })
    .optional(),
});
export type FormField = z.infer<typeof formFieldSchema>;
const color = z.string().regex(/^#[0-9a-fA-F]{6}$/);
export const formThemeSchema = z.strictObject({
  primary: color.optional(),
  background: color.optional(),
  text: color.optional(),
  font: z.enum(['system', 'serif', 'monospace']).optional(),
  spacing: z.number().int().min(8).max(32).optional(),
  radius: z.number().int().min(0).max(24).optional(),
  border: color.optional(),
});
export const formDefinitionSchema = z
  .strictObject({
    schemaVersion: z.literal(1),
    title: z.string().trim().min(1).max(200),
    description: z.string().max(2000).default(''),
    introduction: z.string().max(3000).default(''),
    submitLabel: z.string().trim().min(1).max(80).default('Absenden'),
    successMessage: z
      .string()
      .trim()
      .min(1)
      .max(2000)
      .default('Vielen Dank! Deine Einreichung wurde empfangen.'),
    privacy: z.string().max(3000).default(''),
    fields: z.array(formFieldSchema).min(1).max(40),
    presentation: z
      .strictObject({
        mode: z.enum(['default', 'custom', 'unstyled']).default('default'),
        branding: z.boolean().default(true),
        tokens: formThemeSchema.default({}),
      })
      .default({ mode: 'default', branding: true, tokens: {} }),
  })
  .superRefine((form, ctx) => {
    const seen = new Set<string>();
    form.fields.forEach((f, i) => {
      if (seen.has(f.id) || (f.condition && !seen.has(f.condition.fieldId)))
        ctx.addIssue({
          code: 'custom',
          path: ['fields', i],
          message:
            'Eindeutige IDs und Bedingungen auf vorherige Felder erforderlich.',
        });
      if (f.min !== undefined && f.max !== undefined && f.min > f.max)
        ctx.addIssue({
          code: 'custom',
          path: ['fields', i, 'min'],
          message: 'Minimum liegt über Maximum.',
        });
      if (
        new Set(f.options).size !== f.options.length ||
        (['select', 'multiselect'].includes(f.type) && !f.options.length)
      )
        ctx.addIssue({
          code: 'custom',
          path: ['fields', i, 'options'],
          message: 'Eindeutige Auswahlwerte erforderlich.',
        });
      seen.add(f.id);
    });
  });
export type FormDefinition = z.infer<typeof formDefinitionSchema>;

export function visibleFormFields(
  definition: FormDefinition,
  answers: FormAnswers,
) {
  const visible = new Set<string>();
  return definition.fields.filter((f) => {
    const c = f.condition;
    const value = c && answers[c.fieldId];
    const matches =
      !c ||
      (visible.has(c.fieldId) &&
        (c.operator === 'equals'
          ? value === c.value
          : c.operator === 'not_equals'
            ? value !== undefined && value !== c.value
            : Array.isArray(value) && value.includes(String(c.value))));
    if (matches) visible.add(f.id);
    return matches;
  });
}
export function validateFormAnswers(
  definition: FormDefinition,
  input: unknown,
) {
  const parsed = formAnswersSchema.safeParse(input);
  const errors: Record<string, string> = {};
  const values: FormAnswers = {};
  if (
    !parsed.success ||
    Object.keys(parsed.data).some(
      (id) => !definition.fields.some((f) => f.id === id),
    )
  )
    return { values, errors: { _form: 'Ungültige Formularfelder.' } };
  for (const f of visibleFormFields(definition, parsed.data)) {
    const v = parsed.data[f.id];
    const empty =
      v === undefined ||
      (v === '' && f.type !== 'checkbox') ||
      (f.type === 'multiselect' && Array.isArray(v) && !v.length) ||
      (f.type === 'checkbox' && v === false);
    if (empty) {
      if (f.required) errors[f.id] = 'Bitte fülle dieses Feld aus.';
      // Retain explicit empty controllers so repeated browser/server validation
      // evaluates equals(false)/equals('')/contains with the same input state.
      else if (v !== undefined) values[f.id] = v;
      continue;
    }
    const valid =
      f.type === 'checkbox'
        ? typeof v === 'boolean'
        : f.type === 'number'
          ? typeof v === 'number' &&
            (f.min === undefined || v >= f.min) &&
            (f.max === undefined || v <= f.max)
          : f.type === 'multiselect'
            ? Array.isArray(v) &&
              new Set(v).size === v.length &&
              v.every((o) => f.options.includes(o))
            : typeof v === 'string' &&
              v.length <= f.maxLength &&
              (f.type !== 'email' || z.email().safeParse(v).success) &&
              (f.type !== 'date' || z.iso.date().safeParse(v).success) &&
              (f.type !== 'select' || f.options.includes(v));
    if (!valid)
      errors[f.id] = 'Bitte prüfe den Wert und die erlaubten Grenzen.';
    else values[f.id] = v;
  }
  return { values, errors };
}

export const publicFormSchema = z.strictObject({
  formId: z.uuid(),
  version: z.number().int().positive(),
  acceptingSubmissions: z.boolean(),
  definition: formDefinitionSchema,
});
export type PublicForm = z.infer<typeof publicFormSchema>;
export const formSubmissionSchema = z.strictObject({
  version: z.number().int().positive(),
  idempotencyKey: z.uuid(),
  answers: formAnswersSchema,
  website: z.string().max(200).default(''),
});

export const formReceiptSchema = z.object({
  submissionId: z.uuid(),
  status: z.enum(['received', 'processed', 'failed']),
  replayed: z.boolean(),
});
export type FormReceipt = z.infer<typeof formReceiptSchema>;
