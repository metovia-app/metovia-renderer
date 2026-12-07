import { useEffect } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { FormRenderer, type FormsEvent, type FormRendererProps } from './index';
import { loadForm, formsApiBase, FormsError } from './client';
import styles from './styles.css';
import type { FormsConfig, FormsInstance } from './types';
export type { FormsConfig, FormsInstance } from './types';
const instances = new WeakMap<HTMLElement, FormsInstance>();
function MountedForm(props: FormRendererProps & { onReady: () => void }) {
  useEffect(props.onReady, [props.onReady]);
  return <FormRenderer {...props} />;
}
export function init(config: FormsConfig): FormsInstance {
  const target =
    typeof config.target === 'string'
      ? document.querySelector<HTMLElement>(config.target)
      : config.target;
  if (
    !(target instanceof HTMLElement) ||
    !/^[0-9a-f-]{36}$/i.test(config.formId) ||
    (config.theme && !['default', 'custom', 'unstyled'].includes(config.theme))
  )
    throw new Error('invalid_configuration');
  const apiBase = formsApiBase(config.apiBase);
  instances.get(target)?.destroy();
  const host = document.createElement('div');
  target.append(host);
  const controller = new AbortController();
  let root: Root | undefined;
  let destroyed = false,
    settled = false;
  let resolveReady!: () => void, rejectReady!: (error: Error) => void;
  const ready = new Promise<void>((resolve, reject) => {
    resolveReady = resolve;
    rejectReady = reject;
  });
  void ready.catch(() => undefined);
  function event(value: FormsEvent) {
    if (destroyed) return;
    if (value.type === 'ready' && !settled) {
      settled = true;
      resolveReady();
    }
    if (value.type === 'error' && !settled) {
      settled = true;
      rejectReady(new Error(value.code));
    }
    target!.dispatchEvent(
      new CustomEvent('metovia:forms', {
        detail: value,
        bubbles: true,
        composed: true,
      }),
    );
    try {
      config.onEvent?.(value);
    } catch {
      /* Isolate callbacks owned by the host. */
    }
  }
  const instance: FormsInstance = {
    ready,
    destroy() {
      if (destroyed) return;
      event({ type: 'destroy' });
      destroyed = true;
      controller.abort();
      root?.unmount();
      host.remove();
      if (!settled) {
        settled = true;
        rejectReady(new Error('destroyed'));
      }
      if (instances.get(target!) === instance) instances.delete(target!);
    },
  };
  instances.set(target, instance);
  async function mount() {
    if (destroyed) return;
    host.textContent = 'Formular wird geladen …';
    host.setAttribute('role', 'status');
    event({ type: 'loading' });
    try {
      const form = await loadForm(config.formId, {
        apiBase,
        signal: controller.signal,
      });
      if (destroyed) return;
      host.replaceChildren();
      host.removeAttribute('role');
      // Published Unstyled settings also select light DOM without an override.
      const mode = config.theme ?? form.definition.presentation.mode;
      const container =
        mode === 'unstyled' ? host : host.attachShadow({ mode: 'open' });
      if (container instanceof ShadowRoot) {
        const style = document.createElement('style');
        style.textContent = styles;
        container.append(style);
      }
      const mount = document.createElement('div');
      container.append(mount);
      root = createRoot(mount);
      root.render(
        <MountedForm
          form={form}
          apiBase={apiBase}
          theme={mode}
          branding={config.branding}
          onEvent={event}
          onReady={() => event({ type: 'ready' })}
        />,
      );
    } catch (error) {
      if (destroyed) return;
      host.replaceChildren();
      host.setAttribute('role', 'alert');
      const message = document.createElement('p');
      message.textContent =
        error instanceof FormsError
          ? error.message
          : 'Formular nicht verfügbar.';
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.textContent = 'Erneut laden';
      retry.addEventListener('click', () => {
        void mount();
      });
      host.append(message, retry);
      event({
        type: 'error',
        code: error instanceof FormsError ? error.code : 'load_failed',
      });
    }
  }
  void mount();
  return instance;
}
