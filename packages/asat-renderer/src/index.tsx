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
  asatTokensSchema,
  type AsatDefinition,
  type AsatTheme,
  type AsatTokens,
  type AsatReceipt,
} from '@metovia/renderer-contracts/asat';
import { AsatError, loadAsat, submitAsatFeedback } from './client';
import {
  previousAttempt,
  rateArticle,
  type ActiveAsat,
  type Rating,
} from './interaction';

export type AsatEvent =
  | {
      type:
        | 'loading'
        | 'ready'
        | 'disabled'
        | 'submit'
        | 'success'
        | 'feedback'
        | 'destroy';
    }
  | { type: 'error'; code: string };
export type AsatAppearance = {
  theme?: AsatTheme;
  tokens?: AsatTokens;
  branding?: boolean;
};
export type AsatWidgetProps = AsatAppearance & {
  articleId: string;
  apiBase?: string;
  onEvent?: (event: AsatEvent) => void;
};
export type AsatEmbedOptions = AsatWidgetProps & {
  target: string | HTMLElement;
};
export type AsatInstance = { ready: Promise<void>; destroy(): void };
export type AsatBrowserApi = { init(options: AsatEmbedOptions): AsatInstance };

export function emitAsatEvent(
  listener: AsatWidgetProps['onEvent'],
  event: AsatEvent,
) {
  try {
    listener?.(event);
  } catch {
    /* A host callback cannot interrupt the widget. */
  }
}

function styleTokens(tokens: AsatTokens): CSSProperties {
  return Object.fromEntries(
    Object.entries(tokens)
      .filter(([key]) => key !== 'icons')
      .map(([key, value]) => [
        '--metovia-asat-' + key.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase()),
        typeof value === 'number' ? value + 'px' : value,
      ]),
  );
}

export function AsatUnavailable() {
  return <p role="status">Eine Bewertung ist derzeit nicht möglich.</p>;
}

function FeedbackView({
  definition,
  theme,
  branding,
  tokens,
  submit,
  feedback,
  notify,
  onReload,
  starting,
}: AsatAppearance & {
  definition: Omit<AsatDefinition, 'enabled'>;
  submit: (value: Rating) => Promise<AsatReceipt>;
  feedback: (receipt: string, comment: string) => Promise<unknown>;
  notify?: AsatWidgetProps['onEvent'];
  onReload?: () => void;
  starting?: { value: Rating; saved?: boolean };
}) {
  const [selected, setSelected] = useState<Rating | undefined>(starting?.value);
  const [phase, setPhase] = useState<
    'ready' | 'sending' | 'saved' | 'commenting' | 'done' | 'disabled'
  >(starting?.saved ? 'saved' : 'ready');
  const [receipt, setReceipt] = useState<AsatReceipt>();
  const [error, setError] = useState<{ text: string; reload: boolean }>();
  const inProgress = useRef(false);
  const status = useRef<HTMLParagraphElement>(null);
  const focusStatus = useRef(false);
  const commentId = useId();
  const questionId = useId();
  const mode = theme ?? definition.presentation.mode;
  const styled = mode !== 'unstyled';
  const design =
    mode === 'custom'
      ? {
          ...definition.presentation.tokens,
          ...(asatTokensSchema.safeParse(tokens).data ?? {}),
        }
      : {};
  const showBrand = branding ?? (styled && definition.presentation.branding);
  const ratingOptions: Rating[] =
    definition.model === 'binary' ? [true, false] : [1, 2, 3, 4, 5];

  useEffect(() => {
    if (focusStatus.current && status.current) {
      status.current.focus();
      focusStatus.current = false;
    }
  }, [phase, error]);

  function failure(cause: unknown, next: 'ready' | 'saved') {
    const status = cause instanceof AsatError ? cause.status : 0;
    const code = cause instanceof AsatError ? cause.code : 'network_error';
    emitAsatEvent(notify, { type: 'error', code });
    if (code === 'already_rated') setPhase('saved');
    else if (status === 403 || status === 404) {
      setPhase('disabled');
      emitAsatEvent(notify, { type: 'disabled' });
    } else {
      setError({
        text:
          cause instanceof AsatError
            ? cause.message
            : 'Verbindung unterbrochen. Bitte versuche es erneut.',
        reload: status === 409 && next === 'ready',
      });
      setPhase(next);
    }
  }

  async function rate(value: Rating) {
    if (inProgress.current || phase !== 'ready') return;
    inProgress.current = true;
    setSelected(value);
    setError(undefined);
    setPhase('sending');
    emitAsatEvent(notify, { type: 'submit' });
    try {
      setReceipt(await submit(value));
      focusStatus.current = true;
      setPhase('saved');
      emitAsatEvent(notify, { type: 'success' });
    } catch (cause) {
      focusStatus.current = true;
      failure(cause, 'ready');
    } finally {
      inProgress.current = false;
    }
  }

  async function comment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inProgress.current || !receipt) return;
    const value = String(
      new FormData(event.currentTarget).get('comment') ?? '',
    ).trim();
    if (!value) return;
    inProgress.current = true;
    setPhase('commenting');
    setError(undefined);
    try {
      await feedback(receipt.receipt, value);
      focusStatus.current = true;
      setPhase('done');
      emitAsatEvent(notify, { type: 'feedback' });
    } catch (cause) {
      focusStatus.current = true;
      failure(cause, 'saved');
    } finally {
      inProgress.current = false;
    }
  }

  return (
    <section
      className={styled ? 'metovia-asat' : undefined}
      data-asat-state={phase}
      style={styled ? styleTokens(design) : undefined}
      aria-labelledby={questionId}
    >
      <h2 id={questionId}>{definition.question}</h2>
      {phase === 'disabled' && (
        <p ref={status} role="status" tabIndex={-1}>
          Eine Bewertung ist derzeit nicht möglich.
        </p>
      )}
      {(phase === 'ready' || phase === 'sending') && (
        <>
          <div
            role="group"
            aria-labelledby={questionId}
            aria-busy={phase === 'sending'}
            className={styled ? 'metovia-asat-options' : undefined}
          >
            {ratingOptions.map((value) => {
              const label =
                typeof value === 'boolean'
                  ? definition.labels[value ? 1 : 0]
                  : String(value);
              return (
                <button
                  type="button"
                  key={String(value)}
                  onClick={() => {
                    void rate(value);
                  }}
                  aria-label={
                    typeof value === 'boolean' ? label : `${value} von 5`
                  }
                  aria-pressed={selected === value}
                  disabled={
                    phase === 'sending' ||
                    !!error?.reload ||
                    (selected !== undefined && value !== selected)
                  }
                >
                  {typeof value === 'boolean' ? (
                    <>
                      {design.icons === 'symbols' && (
                        <span aria-hidden="true">{value ? '✓ ' : '− '}</span>
                      )}
                      {label}
                    </>
                  ) : design.icons === 'none' || !styled ? (
                    label
                  ) : (
                    <span aria-hidden="true">{label} ★</span>
                  )}
                </button>
              );
            })}
          </div>
          {definition.model === 'scale' && (
            <p>
              {definition.labels[0]} – {definition.labels[1]}
            </p>
          )}
          {phase === 'sending' && (
            <p role="status">Bewertung wird gesendet …</p>
          )}
        </>
      )}
      {(phase === 'saved' || phase === 'commenting' || phase === 'done') && (
        <p ref={!error ? status : undefined} role="status" tabIndex={-1}>
          {phase === 'done'
            ? 'Danke für dein Feedback.'
            : 'Danke für deine Bewertung.'}
        </p>
      )}
      {error && (
        <p ref={status} role="alert" tabIndex={-1}>
          {error.text}{' '}
          {phase === 'ready' &&
            (error.reload && onReload ? (
              <button type="button" onClick={onReload}>
                Neu laden
              </button>
            ) : (
              'Wähle dieselbe Bewertung für einen erneuten Versuch.'
            ))}
        </p>
      )}
      {(phase === 'saved' || phase === 'commenting') &&
        receipt?.feedbackAvailable &&
        definition.feedbackQuestion && (
          <form onSubmit={comment}>
            <label htmlFor={commentId}>
              {definition.feedbackQuestion} (optional)
            </label>
            <textarea
              id={commentId}
              name="comment"
              maxLength={1000}
              rows={3}
              required
              disabled={phase === 'commenting'}
            />
            <div className={styled ? 'metovia-asat-options' : undefined}>
              <button type="submit" disabled={phase === 'commenting'}>
                {phase === 'commenting' ? 'Wird gesendet …' : 'Feedback senden'}
              </button>
              <button
                type="button"
                disabled={phase === 'commenting'}
                onClick={() => {
                  setReceipt(undefined);
                  setError(undefined);
                  status.current?.focus();
                }}
              >
                Überspringen
              </button>
            </div>
          </form>
        )}
      {showBrand && (
        <a
          href="https://metovia.de"
          className={styled ? 'metovia-asat-brand' : undefined}
        >
          Powered by Metovia
        </a>
      )}
    </section>
  );
}

export function ConfiguredAsat({
  config,
  apiBase,
  onEvent,
  onReload,
  ...appearance
}: AsatAppearance & {
  config: ActiveAsat;
  apiBase?: string;
  onEvent?: AsatWidgetProps['onEvent'];
  onReload?: () => void;
}) {
  return (
    <FeedbackView
      key={config.version}
      {...appearance}
      definition={config.definition}
      starting={previousAttempt(config, apiBase)}
      notify={onEvent}
      onReload={onReload}
      submit={(value) => rateArticle(config, value, apiBase)}
      feedback={(receipt, comment) =>
        submitAsatFeedback(
          { articleId: config.articleId, receipt, comment },
          { apiBase },
        )
      }
    />
  );
}

export function AsatWidget({
  articleId,
  apiBase,
  onEvent,
  ...appearance
}: AsatWidgetProps) {
  return (
    <LiveAsat
      key={JSON.stringify([articleId, apiBase])}
      {...appearance}
      articleId={articleId}
      apiBase={apiBase}
      onEvent={onEvent}
    />
  );
}

function LiveAsat({
  articleId,
  apiBase,
  onEvent,
  ...appearance
}: AsatWidgetProps) {
  const [config, setConfig] = useState<ActiveAsat | false>();
  const [error, setError] = useState(false);
  const [generation, setGeneration] = useState(0);
  const listener = useRef(onEvent);
  useEffect(() => {
    listener.current = onEvent;
  }, [onEvent]);
  useEffect(() => {
    const controller = new AbortController();
    emitAsatEvent(listener.current, { type: 'loading' });
    void loadAsat(articleId, { apiBase, signal: controller.signal })
      .then((data) => {
        if (controller.signal.aborted) return;
        setConfig(data.acceptingRatings && data);
        emitAsatEvent(listener.current, {
          type: data.acceptingRatings ? 'ready' : 'disabled',
        });
      })
      .catch((cause: unknown) => {
        if (controller.signal.aborted) return;
        if (cause instanceof AsatError && cause.status === 404) {
          setConfig(false);
          emitAsatEvent(listener.current, { type: 'disabled' });
        } else {
          setError(true);
          emitAsatEvent(listener.current, {
            type: 'error',
            code: cause instanceof AsatError ? cause.code : 'load_failed',
          });
        }
      });
    return () => controller.abort();
  }, [articleId, apiBase, generation]);
  function reload() {
    setError(false);
    setConfig(undefined);
    setGeneration((n) => n + 1);
  }
  if (config === false) return <AsatUnavailable />;
  if (error)
    return (
      <p role="alert">
        Bewertung vorübergehend nicht verfügbar.{' '}
        <button type="button" onClick={reload}>
          Erneut laden
        </button>
      </p>
    );
  if (!config) return <p role="status">Bewertung wird geladen …</p>;
  return (
    <ConfiguredAsat
      {...appearance}
      config={config}
      apiBase={apiBase}
      onReload={reload}
      onEvent={onEvent}
    />
  );
}

export function AsatPreview({ definition }: { definition: AsatDefinition }) {
  if (!definition.enabled) return <AsatUnavailable />;
  return (
    <FeedbackView
      key={JSON.stringify(definition)}
      definition={definition}
      submit={async () => ({
        receipt: '',
        replayed: false,
        feedbackAvailable: !!definition.feedbackQuestion,
      })}
      feedback={async () => undefined}
    />
  );
}
