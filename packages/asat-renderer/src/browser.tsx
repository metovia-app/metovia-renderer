import { createRoot, type Root } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { asatApiBase, AsatError, loadAsat } from './client';
import {
  AsatUnavailable,
  ConfiguredAsat,
  emitAsatEvent,
  type AsatEvent,
  type AsatWidgetProps,
  type AsatEmbedOptions,
  type AsatInstance,
} from './index';
import styles from './styles.css';

export type { AsatEmbedOptions, AsatInstance } from './index';
const instances = new WeakMap<HTMLElement, AsatInstance>();

export function init(options: AsatEmbedOptions): AsatInstance {
  const target =
    typeof options.target === 'string'
      ? document.querySelector(options.target)
      : options.target;
  if (!(target instanceof HTMLElement))
    throw new Error('Ungültiges ASAT-Ziel.');
  const apiBase = asatApiBase(options.apiBase);
  instances.get(target)?.destroy();
  let host = document.createElement('div');
  target.append(host);
  let root: Root | undefined;
  let container: HTMLDivElement | undefined;
  const controller = new AbortController();
  const { signal } = controller;
  let resolve!: () => void;
  let reject!: (reason: Error) => void;
  const ready = new Promise<void>((ok, fail) => {
    resolve = ok;
    reject = fail;
  });
  void ready.catch(() => undefined);

  function event(value: AsatEvent) {
    if (signal.aborted && value.type !== 'destroy') return;
    target!.dispatchEvent(
      new CustomEvent('metovia:asat', {
        detail: value,
        bubbles: true,
        composed: true,
      }),
    );
    emitAsatEvent(options.onEvent, value);
  }

  const instance: AsatInstance = {
    ready,
    destroy() {
      if (signal.aborted) return;
      controller.abort();
      root?.unmount();
      host.remove();
      if (instances.get(target) === instance) instances.delete(target);
      reject(new Error('ASAT wurde entfernt.'));
      event({ type: 'destroy' });
    },
  };
  instances.set(target, instance);

  function show(mode: AsatWidgetProps['theme'], content: React.ReactNode) {
    if (!container) {
      container = document.createElement('div');
      if (mode === 'unstyled') host.append(container);
      else {
        const shadow = host.attachShadow({ mode: 'open' });
        const css = document.createElement('style');
        css.textContent = styles;
        shadow.append(css, container);
      }
      root = createRoot(container);
    }
    const mountedRoot = root;
    if (mountedRoot) flushSync(() => mountedRoot.render(content));
  }

  async function mount() {
    if (signal.aborted) return;
    if (root) {
      root.unmount();
      root = undefined;
      if (host.shadowRoot) {
        // Shadow roots cannot be removed. A new host lets a reload switch modes.
        const next = document.createElement('div');
        host.replaceWith(next);
        host = next;
      } else host.replaceChildren();
      container = undefined;
    }
    const loading = document.createElement('p');
    loading.textContent = 'Bewertung wird geladen …';
    loading.setAttribute('role', 'status');
    host.replaceChildren(loading);
    event({ type: 'loading' });
    try {
      const config = await loadAsat(options.articleId, { apiBase, signal });
      if (signal.aborted) return;
      host.replaceChildren();
      if (config.acceptingRatings) {
        const theme = options.theme ?? config.definition.presentation.mode;
        show(
          theme,
          <ConfiguredAsat
            config={config}
            apiBase={apiBase}
            theme={theme}
            tokens={options.tokens}
            branding={options.branding}
            onEvent={event}
            onReload={() => {
              void mount();
            }}
          />,
        );
        event({ type: 'ready' });
      } else {
        show('unstyled', <AsatUnavailable />);
        event({ type: 'disabled' });
      }
      resolve();
    } catch (cause) {
      if (signal.aborted) return;
      host.replaceChildren();
      if (cause instanceof AsatError && cause.status === 404) {
        show('unstyled', <AsatUnavailable />);
        event({ type: 'disabled' });
        resolve();
        return;
      }
      show(
        'unstyled',
        <p role="alert">
          Bewertung vorübergehend nicht verfügbar.{' '}
          <button
            type="button"
            onClick={() => {
              void mount();
            }}
          >
            Erneut laden
          </button>
        </p>,
      );
      event({
        type: 'error',
        code: cause instanceof AsatError ? cause.code : 'load_failed',
      });
      reject(new Error('Bewertung vorübergehend nicht verfügbar.'));
    }
  }
  void mount();
  return instance;
}
