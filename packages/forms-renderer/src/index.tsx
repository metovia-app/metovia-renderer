'use client';
import {
  useEffect,
  useId,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent,
} from 'react';
import {
  publicFormSchema,
  validateFormAnswers,
  visibleFormFields,
  type FormAnswers,
  type FormDefinition,
  type PublicForm,
  type FormReceipt,
} from '@metovia/renderer-contracts/forms';
import { loadForm, submitForm, FormsError } from './client';
export * from './client';
export type { FormsConfig, FormsInstance } from './types';
export type { FormDefinition };
export type FormsEvent = {
  type: 'loading' | 'ready' | 'submit' | 'success' | 'error' | 'destroy';
  code?: string;
  receipt?: FormReceipt;
};
export type FormRendererProps = {
  form: PublicForm;
  apiBase?: string;
  theme?: 'default' | 'custom' | 'unstyled';
  branding?: boolean;
  onEvent?: (event: FormsEvent) => void;
  onSubmit?: (answers: FormAnswers) => Promise<FormReceipt>;
};
export function FormRenderer({
  form: input,
  apiBase,
  theme,
  branding,
  onEvent,
  onSubmit,
}: FormRendererProps) {
  const form = publicFormSchema.parse(input);
  const definition = form.definition;
  const mode = theme ?? definition.presentation.mode;
  const showBranding =
    mode !== 'unstyled' && (branding ?? definition.presentation.branding);
  const id = useId();
  const [answers, setAnswers] = useState<FormAnswers>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, setPending] = useState(false);
  const [receipt, setReceipt] = useState<FormReceipt>();
  const busy = useRef(false),
    key = useRef<string | undefined>(undefined),
    sent = useRef<string | undefined>(undefined);
  const root = useRef<HTMLFormElement>(null),
    status = useRef<HTMLDivElement>(null),
    website = useRef<HTMLInputElement>(null);
  const mounted = useRef(true),
    controller = useRef<AbortController | null>(null);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      controller.current?.abort();
    };
  }, []);
  const set = (field: string, value: FormAnswers[string]) => {
    setAnswers((old) => ({ ...old, [field]: value }));
    setErrors({});
  };
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy.current || !form.acceptingSubmissions || receipt) return;
    const validated = validateFormAnswers(definition, answers);
    setErrors(validated.errors);
    if (Object.keys(validated.errors).length) {
      const first = Object.keys(validated.errors)[0];
      root.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
      return;
    }
    const serialized = JSON.stringify(validated.values);
    if (!key.current || sent.current !== serialized) {
      key.current = crypto.randomUUID();
      sent.current = serialized;
    }
    busy.current = true;
    setPending(true);
    onEvent?.({ type: 'submit' });
    controller.current = new AbortController();
    try {
      const saved = onSubmit
        ? await onSubmit(validated.values)
        : await submitForm(form, validated.values, key.current, {
            apiBase,
            website: website.current?.value,
            signal: controller.current.signal,
          });
      if (!mounted.current) return;
      setReceipt(saved);
      onEvent?.({ type: 'success', receipt: saved });
      requestAnimationFrame(() => status.current?.focus());
    } catch (error) {
      if (!mounted.current) return;
      const safe =
        error instanceof FormsError
          ? error
          : new FormsError(
              'network_error',
              'Die Übermittlung konnte nicht bestätigt werden. Bitte versuche es erneut.',
            );
      setErrors({ ...safe.fields, _form: safe.message });
      onEvent?.({ type: 'error', code: safe.code });
      requestAnimationFrame(() => status.current?.focus());
    } finally {
      busy.current = false;
      if (mounted.current) setPending(false);
    }
  }
  const tokens = definition.presentation.tokens;
  const styles =
    mode === 'custom'
      ? ({
          '--forms-primary': tokens.primary,
          '--forms-bg': tokens.background,
          '--forms-text': tokens.text,
          '--forms-border': tokens.border,
          '--forms-font':
            tokens.font === 'serif'
              ? 'Georgia, serif'
              : tokens.font === 'monospace'
                ? 'monospace'
                : 'system-ui, sans-serif',
          '--forms-gap':
            tokens.spacing === undefined ? undefined : `${tokens.spacing}px`,
          '--forms-radius':
            tokens.radius === undefined ? undefined : `${tokens.radius}px`,
        } as CSSProperties)
      : undefined;
  return (
    <form
      ref={root}
      className={mode === 'unstyled' ? undefined : 'metovia-form'}
      data-metovia-form=""
      style={styles}
      noValidate
      onSubmit={submit}
      aria-busy={pending}
    >
      <header>
        <h2>{definition.title}</h2>
        {definition.description && <p>{definition.description}</p>}
        {definition.introduction && <p>{definition.introduction}</p>}
      </header>
      {!form.acceptingSubmissions && (
        <p role="status">
          Dieses Formular nimmt derzeit keine Einreichungen an.
        </p>
      )}
      {receipt ? (
        <div ref={status} tabIndex={-1} role="status">
          <p>{definition.successMessage}</p>
          {receipt.status !== 'processed' && (
            <p>
              Die Einreichung ist gespeichert. Die Verarbeitung wird intern
              geprüft.
            </p>
          )}
          <p>Referenz: {receipt.submissionId}</p>
        </div>
      ) : (
        <>
          <div
            ref={status}
            tabIndex={-1}
            role={errors._form ? 'alert' : undefined}
          >
            {errors._form}
          </div>
          {visibleFormFields(definition, answers).map((f) => {
            const inputId = `${id}-${f.id}`,
              helpId = `${inputId}-help`,
              errorId = `${inputId}-error`;
            const common = {
              id: inputId,
              name: f.id,
              required: f.required,
              disabled: pending || !form.acceptingSubmissions,
              'aria-invalid': !!errors[f.id],
              'aria-describedby':
                [f.help ? helpId : '', errors[f.id] ? errorId : '']
                  .filter(Boolean)
                  .join(' ') || undefined,
            };
            const label = (
              <label htmlFor={inputId}>
                {f.label}
                {f.required ? ' *' : ''}
              </label>
            );
            return (
              <div className="metovia-form-field" key={f.id} data-field={f.id}>
                {f.type !== 'checkbox' && label}
                {f.type === 'textarea' ? (
                  <textarea
                    {...common}
                    maxLength={f.maxLength}
                    placeholder={f.placeholder}
                    value={String(answers[f.id] ?? '')}
                    onChange={(e) => set(f.id, e.target.value)}
                  />
                ) : f.type === 'select' || f.type === 'multiselect' ? (
                  <select
                    {...common}
                    multiple={f.type === 'multiselect'}
                    value={
                      f.type === 'multiselect'
                        ? Array.isArray(answers[f.id])
                          ? (answers[f.id] as string[])
                          : []
                        : String(answers[f.id] ?? '')
                    }
                    onChange={(e) =>
                      set(
                        f.id,
                        f.type === 'multiselect'
                          ? [...e.target.selectedOptions].map((o) => o.value)
                          : e.target.value,
                      )
                    }
                  >
                    {f.type === 'select' && (
                      <option value="">
                        {f.placeholder || 'Bitte auswählen'}
                      </option>
                    )}
                    {f.options.map((o) => (
                      <option key={o} value={o}>
                        {o}
                      </option>
                    ))}
                  </select>
                ) : f.type === 'checkbox' ? (
                  <div>
                    <input
                      {...common}
                      type="checkbox"
                      checked={answers[f.id] === true}
                      onChange={(e) => set(f.id, e.target.checked)}
                    />{' '}
                    {label}
                  </div>
                ) : (
                  <input
                    {...common}
                    type={f.type}
                    maxLength={f.maxLength}
                    min={f.min}
                    max={f.max}
                    step={f.type === 'number' ? 'any' : undefined}
                    placeholder={f.placeholder}
                    value={String(answers[f.id] ?? '')}
                    onChange={(e) =>
                      set(
                        f.id,
                        f.type === 'number' && e.target.value !== ''
                          ? Number(e.target.value)
                          : e.target.value,
                      )
                    }
                  />
                )}
                {f.help && <small id={helpId}>{f.help}</small>}
                {errors[f.id] && (
                  <p id={errorId} role="alert">
                    {errors[f.id]}
                  </p>
                )}
              </div>
            );
          })}
          <div hidden aria-hidden="true">
            <label htmlFor={`${id}-website`}>Website</label>
            <input
              ref={website}
              id={`${id}-website`}
              name="website"
              autoComplete="off"
              tabIndex={-1}
            />
          </div>
          {definition.privacy && (
            <p className="metovia-form-privacy">{definition.privacy}</p>
          )}
          <button
            type="submit"
            disabled={pending || !form.acceptingSubmissions}
          >
            {pending ? 'Wird übermittelt …' : definition.submitLabel}
          </button>
        </>
      )}
      {showBranding && (
        <footer>
          <a
            href="https://metovia.de"
            target="_blank"
            rel="noopener noreferrer"
          >
            Powered by Metovia
          </a>
        </footer>
      )}
    </form>
  );
}
export function RemoteForm({
  formId,
  apiBase,
  ...options
}: Omit<FormRendererProps, 'form'> & { formId: string }) {
  const [form, setForm] = useState<PublicForm>(),
    [error, setError] = useState(''),
    [attempt, setAttempt] = useState(0);
  const events = useRef(options.onEvent);
  useEffect(() => {
    events.current = options.onEvent;
  }, [options.onEvent]);
  useEffect(() => {
    const controller = new AbortController();
    setForm(undefined);
    setError('');
    events.current?.({ type: 'loading' });
    void loadForm(formId, { apiBase, signal: controller.signal })
      .then((form) => {
        if (!controller.signal.aborted) {
          setForm(form);
          events.current?.({ type: 'ready' });
        }
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setError(
            error instanceof FormsError
              ? error.message
              : 'Formular nicht verfügbar.',
          );
          events.current?.({ type: 'error', code: 'load_failed' });
        }
      });
    return () => controller.abort();
  }, [formId, apiBase, attempt]);
  if (error)
    return (
      <div role="alert">
        <p>{error}</p>
        <button onClick={() => setAttempt((a) => a + 1)}>Erneut laden</button>
      </div>
    );
  if (!form) return <p role="status">Formular wird geladen …</p>;
  return (
    <FormRenderer
      key={`${form.formId}:${form.version}`}
      form={form}
      apiBase={apiBase}
      {...options}
    />
  );
}
