import { createElement } from 'react';
import { z } from 'zod';
import { editionOptionsSchema } from '@metovia/renderer-contracts/content';
import { mountBrowserContent } from '@metovia/renderer-contracts/browser-mount';
import {
  EditionRenderer,
  EditionState,
  validateEditionData,
  type EditionData,
} from './index';
import styles from './styles.css';

import type { EditionConfig, EditionInstance, EditionEvent } from './types';
export type { EditionConfig, EditionInstance, EditionEvent } from './types';

// Data only. Pagination is delegated to the host; this module never fetches.
export async function init(config: EditionConfig): Promise<EditionInstance> {
  if (!config || typeof config !== 'object')
    return {
      destroy() {},
      async update() {
        return false;
      },
    };
  let mounted: { destroy: () => void } | undefined;
  let target: Element | null = null;
  let destroyed = false;
  let failed = false;
  const emit = (event: EditionEvent) => {
    try {
      config.onEvent?.(event);
    } catch {
      /* Host callbacks cannot break lifecycle cleanup. */
    }
    if (target)
      target.dispatchEvent(
        new CustomEvent('metovia:edition', { detail: event }),
      );
  };
  const error = (code: 'invalid_configuration' | 'target_unavailable') => {
    emit({ type: 'error', code, view: config.view });
    try {
      config.onError?.(code);
    } catch {
      /* Host callback. */
    }
  };
  const draw = (content: EditionData | 'loading' | 'error') => {
    mounted?.destroy();
    mounted = mountBrowserContent(
      {
        target: target!,
        onError() {
          failed = true;
          error('target_unavailable');
        },
      },
      config.theme === 'unstyled',
      () =>
        typeof content === 'string'
          ? createElement(EditionState, { state: content })
          : createElement(EditionRenderer, { ...config, ...content }),
      styles,
    );
  };
  const parse = (data: unknown) => {
    // Reject credentials and undocumented options before mounting anything.
    const allowed = new Set([
      'target',
      'view',
      'data',
      'publicationId',
      'theme',
      'branding',
      'locale',
      'layout',
      'showDescription',
      'showGuestLabel',
      'mediaUrls',
      'editionLink',
      'articleLink',
      'authorLink',
      'pageLink',
      'onPageChange',
      'onArticleClick',
      'onEditionClick',
      'onReady',
      'onError',
      'onEvent',
      'analytics',
    ]);
    if (Object.keys(config).some((key) => !allowed.has(key)))
      throw new Error('invalid_configuration');
    editionOptionsSchema.parse({
      theme: config.theme,
      branding: config.branding,
      locale: config.locale,
      layout: config.layout,
      showDescription: config.showDescription,
      showGuestLabel: config.showGuestLabel,
    });
    z.record(z.string(), z.string().max(2000))
      .optional()
      .parse(config.mediaUrls);
    for (const name of [
      'editionLink',
      'articleLink',
      'authorLink',
      'pageLink',
      'onPageChange',
      'onArticleClick',
      'onEditionClick',
      'onReady',
      'onError',
      'onEvent',
    ] as const) {
      if (config[name] !== undefined && typeof config[name] !== 'function')
        throw new Error('invalid_configuration');
    }
    return validateEditionData({
      view: config.view,
      publicationId: config.publicationId,
      data,
    });
  };
  try {
    target =
      typeof config.target === 'string'
        ? document.querySelector(config.target)
        : config.target instanceof Element
          ? config.target
          : null;
    if (!target || target.hasAttribute('data-metovia-mounted')) {
      error('target_unavailable');
      failed = true;
    } else {
      const data = parse(config.data);
      draw('loading');
      emit({ type: 'loading', view: config.view });
      await Promise.resolve();
      draw(data);
      if (!failed) {
        emit({ type: 'ready', view: config.view });
        try {
          config.onReady?.();
        } catch {
          /* Host callback. */
        }
      }
    }
  } catch {
    failed = true;
    if (target && !target.hasAttribute('data-metovia-mounted')) draw('error');
    error('invalid_configuration');
  }
  return {
    destroy() {
      if (destroyed) return;
      destroyed = true;
      mounted?.destroy();
      emit({ type: 'destroyed', view: config.view });
    },
    async update(data) {
      if (destroyed || failed || !target?.hasAttribute('data-metovia-mounted'))
        return false;
      try {
        const focus =
          target.shadowRoot?.activeElement ?? document.activeElement;
        const restoreFocus =
          target.contains(focus) ||
          !!target.querySelector('div')?.shadowRoot?.contains(focus);
        draw(parse(data));
        if (restoreFocus) {
          const root = target.querySelector('div')?.shadowRoot ?? target;
          const section = root.querySelector('section');
          section?.setAttribute('tabindex', '-1');
          section?.focus();
        }
        emit({ type: 'ready', view: config.view });
        return !failed;
      } catch {
        draw('error');
        error('invalid_configuration');
        return false;
      }
    },
  };
}
