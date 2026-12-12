'use client';

import { useEffect, useRef } from 'react';

export type RendererAnalytics = {
  target: { resource: string; resourceId: string; publicationId: string };
  mount(element: HTMLElement): () => void;
};

export function matchesAnalytics(
  controller: RendererAnalytics | undefined,
  resource: 'article' | 'edition',
  resourceId: string,
  publicationId: string,
) {
  return (
    controller?.target?.resource === resource &&
    controller.target.resourceId === resourceId &&
    controller.target.publicationId === publicationId &&
    typeof controller.mount === 'function'
  );
}

export function AnalyticsMount({
  controller,
}: {
  controller: RendererAnalytics;
}) {
  const marker = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const root = marker.current?.parentElement;
    if (!root) return;
    let active = true;
    let dispose: (() => void) | undefined;
    queueMicrotask(() => {
      if (!active) return;
      try {
        dispose = controller.mount(root);
      } catch {
        /* Analytics is optional. */
      }
    });
    return () => {
      active = false;
      try {
        dispose?.();
      } catch {
        /* Keep renderer cleanup independent. */
      }
    };
  }, [controller]);
  return <span hidden aria-hidden ref={marker} />;
}
