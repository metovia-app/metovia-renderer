import { createElement } from 'react';
import {
  mountBrowserContent,
  type BrowserLifecycle,
} from '@metovia/renderer-contracts/browser-mount';
import {
  AuthorRenderer,
  AuthorState,
  type AuthorRendererOptions,
  validateAuthorData,
} from './index';
import styles from './styles.css';

export type AuthorConfig = AuthorRendererOptions &
  BrowserLifecycle & { view: string; data: unknown };

export async function init(config: AuthorConfig) {
  const options = {
    target: config.target,
    onError: config.onError,
  };
  const mount = (render: Parameters<typeof mountBrowserContent>[2]) =>
    mountBrowserContent(options, config.theme === 'unstyled', render, styles);
  let content;
  try {
    content = validateAuthorData(config, config.publicationId);
  } catch {
    config.onError?.('invalid_configuration');
    return mount(() => createElement(AuthorState, { state: 'error' }));
  }
  let unavailable = false;
  const loading = mountBrowserContent(
    {
      target: config.target,
      onError: () => {
        unavailable = true;
        config.onError?.('target_unavailable');
      },
    },
    config.theme === 'unstyled',
    () => createElement(AuthorState, { state: 'loading' }),
    styles,
  );
  if (unavailable) return loading;
  await Promise.resolve();
  loading.destroy();
  return mountBrowserContent(
    { ...options, onReady: config.onReady },
    config.theme === 'unstyled',
    () => createElement(AuthorRenderer, { ...config, ...content }),
    styles,
  );
}
