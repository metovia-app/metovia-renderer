import { z } from 'zod';

export const asatVersion = '1.0.0';
export const asatErrors = {
  400: ['invalid_request', 'Ungültige Anfrage.'],
  401: ['invalid_session', 'Eine aktive Sitzung ist erforderlich.'],
  403: ['unavailable', 'Diese Funktion ist derzeit nicht verfügbar.'],
  404: ['not_found', 'Bewertung nicht verfügbar.'],
  405: ['method_not_allowed', 'Methode nicht unterstützt.'],
  409: [
    'rating_conflict',
    'Die Bewertungseinstellungen oder Eingaben haben sich geändert.',
  ],
  413: ['payload_too_large', 'Die Eingabe ist zu groß.'],
  415: ['unsupported_media_type', 'Bitte sende JSON.'],
  422: ['invalid_rating', 'Bitte prüfe deine Eingabe.'],
  429: ['rate_limited', 'Zu viele Anfragen. Bitte warte eine Minute.'],
  503: ['service_unavailable', 'Bewertung vorübergehend nicht verfügbar.'],
} as const;
export const asatErrorSchema = z.object({
  error: z.object({
    code: z.string(),
    message: z.string(),
    requestId: z.uuid(),
  }),
});
export const asatModelSchema = z.enum(['binary', 'scale']);
const themeMode = z.enum(['default', 'custom', 'unstyled']);
const label = z.string().min(1).max(80);
const question = z.string().min(1).max(240);
const color = z.string().regex(/^#[a-fA-F0-9]{6}$/);
export const asatTokensSchema = z.strictObject({
  surface: color.optional(),
  text: color.optional(),
  accent: color.optional(),
  border: color.optional(),
  focus: color.optional(),
  selected: color.optional(),
  success: color.optional(),
  error: color.optional(),
  fontFamily: z
    .enum(['system-ui', 'serif', 'sans-serif', 'monospace'])
    .optional(),
  fontSize: z.number().int().min(14).max(24).optional(),
  spacing: z.number().int().min(4).max(48).optional(),
  radius: z.number().int().min(0).max(32).optional(),
  icons: z.enum(['none', 'symbols']).optional(),
});
const presentation = z.strictObject({
  mode: themeMode,
  branding: z.boolean(),
  tokens: asatTokensSchema,
});
export const asatDefinitionSchema = z.strictObject({
  enabled: z.boolean(),
  model: asatModelSchema,
  question,
  labels: z.tuple([label, label]),
  feedbackQuestion: question.nullable(),
  presentation,
});
export const defaultAsatDefinition = {
  enabled: false,
  model: 'binary',
  question: 'War dieser Artikel hilfreich?',
  labels: ['Nein', 'Ja'],
  feedbackQuestion: null,
  presentation: { mode: 'default', branding: true, tokens: {} },
} satisfies AsatDefinition;

const articleId = z.uuid();
const revision = z.string().regex(/^[0-9a-f]{64}$/);
export const asatConfigSchema = z.discriminatedUnion('acceptingRatings', [
  z.strictObject({ articleId, acceptingRatings: z.literal(false) }),
  z.strictObject({
    articleId,
    acceptingRatings: z.literal(true),
    version: revision,
    definition: asatDefinitionSchema.omit({ enabled: true }),
  }),
]);
export const asatSubmissionContextSchema = z.strictObject({
  articleId,
  version: revision,
  readerId: z.uuid(),
  idempotencyKey: z.uuid(),
  website: z.string().max(200).optional(),
});
export const asatBinarySchema = asatSubmissionContextSchema.extend({
  value: z.boolean(),
});
export const asatScaleSchema = asatSubmissionContextSchema.extend({
  value: z.union([
    z.literal(1),
    z.literal(2),
    z.literal(3),
    z.literal(4),
    z.literal(5),
  ]),
});
export const asatFeedbackSchema = z.strictObject({
  articleId,
  receipt: z.uuid(),
  comment: z.string().trim().min(1).max(1000),
});
export const asatReceiptSchema = z.strictObject({
  receipt: z.uuid(),
  replayed: z.boolean(),
  feedbackAvailable: z.boolean(),
});
export const asatFeedbackReceiptSchema = z.strictObject({
  replayed: z.boolean(),
});

export type AsatDefinition = z.infer<typeof asatDefinitionSchema>;
export type AsatConfig = z.infer<typeof asatConfigSchema>;
export type AsatModel = z.infer<typeof asatModelSchema>;
export type AsatTokens = z.infer<typeof asatTokensSchema>;
export type AsatTheme = z.infer<typeof themeMode>;
export type AsatSubmissionContext = z.infer<typeof asatSubmissionContextSchema>;
export type AsatBinarySubmission = z.infer<typeof asatBinarySchema>;
export type AsatScaleSubmission = z.infer<typeof asatScaleSchema>;
export type AsatFeedback = z.infer<typeof asatFeedbackSchema>;
export type AsatReceipt = z.infer<typeof asatReceiptSchema>;
