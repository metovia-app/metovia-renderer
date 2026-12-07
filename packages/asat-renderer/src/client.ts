import {
  asatConfigSchema,
  asatReceiptSchema,
  asatFeedbackReceiptSchema,
  asatErrorSchema,
  type AsatBinarySubmission,
  type AsatScaleSubmission,
  type AsatFeedback,
} from '@metovia/renderer-contracts/asat';
import type { ZodType } from 'zod';

export type {
  AsatBinarySubmission,
  AsatScaleSubmission,
  AsatFeedback,
  AsatConfig,
  AsatReceipt,
  AsatSubmissionContext,
  AsatModel,
  AsatTheme,
  AsatTokens,
} from '@metovia/renderer-contracts/asat';

export type AsatRequestOptions = { apiBase?: string; signal?: AbortSignal };
export class AsatError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly requestId?: string,
  ) {
    super(message);
    this.name = 'AsatError';
  }
}

export function asatApiBase(base = 'https://api.metovia.de/v1') {
  const url = new URL(base);
  const local =
    url.protocol === 'http:' &&
    ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if (
    (!local && url.protocol !== 'https:') ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  )
    throw new Error('Ungültige ASAT-API-Adresse.');
  return url.href.replace(/\/$/, '');
}

async function send<T>(
  path: string,
  schema: ZodType<T>,
  options: AsatRequestOptions,
  body?: object,
) {
  const response = await fetch(asatApiBase(options.apiBase) + '/asat/' + path, {
    cache: 'no-store',
    credentials: 'omit',
    signal: options.signal,
    ...(body
      ? {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        }
      : {}),
  });
  const json: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const error = asatErrorSchema.safeParse(json);
    throw new AsatError(
      response.status,
      error.data?.error.code ?? 'request_failed',
      error.data?.error.message ?? 'Bewertung vorübergehend nicht verfügbar.',
      error.data?.error.requestId ??
        response.headers.get('X-Request-ID') ??
        undefined,
    );
  }
  const data = schema.safeParse((json as { data?: unknown } | null)?.data);
  if (!data.success)
    throw new AsatError(
      503,
      'invalid_response',
      'Bewertung vorübergehend nicht verfügbar.',
    );
  return data.data;
}

export function loadAsat(articleId: string, options: AsatRequestOptions = {}) {
  return send(
    'articles/' + encodeURIComponent(articleId),
    asatConfigSchema,
    options,
  );
}
export function submitBinary(
  input: AsatBinarySubmission,
  options: AsatRequestOptions = {},
) {
  return send('binary', asatReceiptSchema, options, input);
}
export function submitScale(
  input: AsatScaleSubmission,
  options: AsatRequestOptions = {},
) {
  return send('scale', asatReceiptSchema, options, input);
}
export function submitAsatFeedback(
  input: AsatFeedback,
  options: AsatRequestOptions = {},
) {
  return send('feedback', asatFeedbackReceiptSchema, options, input);
}
