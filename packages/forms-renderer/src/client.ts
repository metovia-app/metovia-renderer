import {
  publicFormSchema,
  formReceiptSchema,
  formSubmissionSchema,
  type FormAnswers,
  type PublicForm,
  type FormReceipt,
} from '@metovia/renderer-contracts/forms';
export type { FormAnswers, PublicForm, FormReceipt };
export class FormsError extends Error {
  constructor(
    public code: string,
    message: string,
    public fields: Record<string, string> = {},
    public retryAfter?: string,
  ) {
    super(message);
    this.name = 'FormsError';
  }
}
export function formsApiBase(input = 'https://api.metovia.de/v1') {
  const url = new URL(
    input,
    typeof location === 'undefined' ? undefined : location.href,
  );
  if (
    (url.protocol !== 'https:' &&
      !(
        url.protocol === 'http:' &&
        ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)
      )) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  )
    throw new FormsError('invalid_configuration', 'Ungültige API-Adresse.');
  return url.href.replace(/\/$/, '');
}
async function responseData(response: Response): Promise<unknown> {
  const json = await response.json();
  if (!response.ok)
    throw new FormsError(
      json.error?.code ?? 'service_unavailable',
      json.error?.message ?? 'Formular nicht verfügbar.',
      json.error?.fields ?? {},
      response.headers.get('retry-after') ?? undefined,
    );
  return json.data;
}
export async function loadForm(
  formId: string,
  options: { apiBase?: string; signal?: AbortSignal } = {},
) {
  const response = await fetch(
    `${formsApiBase(options.apiBase)}/forms/${encodeURIComponent(formId)}`,
    { cache: 'no-store', credentials: 'omit', signal: options.signal },
  );
  return publicFormSchema.parse(await responseData(response));
}
export async function submitForm(
  form: PublicForm,
  answers: FormAnswers,
  idempotencyKey: string,
  options: { apiBase?: string; signal?: AbortSignal; website?: string } = {},
) {
  const body = formSubmissionSchema.parse({
    version: form.version,
    answers,
    idempotencyKey,
    website: options.website ?? '',
  });
  const response = await fetch(
    `${formsApiBase(options.apiBase)}/forms/${encodeURIComponent(form.formId)}/submissions`,
    {
      method: 'POST',
      credentials: 'omit',
      cache: 'no-store',
      signal: options.signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    },
  );
  return formReceiptSchema.parse(await responseData(response));
}
