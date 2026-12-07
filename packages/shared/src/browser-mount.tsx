import type { ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';

export type BrowserLifecycle = {
  target: string | Element;
  onReady?: () => void;
  onError?: (code: string) => void;
};

// Bundled into each entry point; no shared browser script is required. The DOM
// reservation also prevents different independent bundles mounting one target.
export function mountBrowserContent(
  config: BrowserLifecycle,
  unstyled: boolean,
  render: () => ReactNode,
  stylesheet: string,
) {
  let dispose: (() => void) | undefined;
  try {
    const target =
      typeof config.target === 'string'
        ? document.querySelector(config.target)
        : config.target;
    if (!target || target.hasAttribute('data-metovia-mounted'))
      throw new Error('target_unavailable');
    const content = render();
    const element = document.createElement('div');
    (target.shadowRoot ?? target).append(element);
    target.setAttribute('data-metovia-mounted', '');
    const host = unstyled ? element : element.attachShadow({ mode: 'open' });
    const container = document.createElement('div');
    host.append(container);
    if (!unstyled) {
      const style = document.createElement('style');
      style.textContent = stylesheet;
      host.prepend(style);
    }
    const root = createRoot(container);
    let destroyed = false;
    dispose = () => {
      if (destroyed) return;
      destroyed = true;
      root.unmount();
      element.remove();
      target.removeAttribute('data-metovia-mounted');
    };
    flushSync(() => root.render(content));
    config.onReady?.();
    return { destroy: dispose };
  } catch {
    dispose?.();
    config.onError?.('invalid_configuration');
    return { destroy() {} };
  }
}
