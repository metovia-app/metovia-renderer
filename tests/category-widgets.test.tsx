import { afterEach, expect, it, vi } from 'vitest';
import { render, screen, cleanup, act } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  CategoryArticleList,
  CategoryNavigationWidget,
} from '@metovia/article-renderer';
import { init as categoryInit } from '../packages/article-renderer/src/browser-category';
import { init as navigationInit } from '../packages/article-renderer/src/browser-category-navigation';
import type { PublicArticleCard } from '@metovia/renderer-contracts/content';

const publicationId = 'e9c1d655-88be-4aba-8f96-13dfb70aaa82';
const category = {
  id: '7c690cf3-10d4-4100-a166-cc2f56619731',
  name: 'Kultur',
  slug: 'kultur',
  articleCount: 1,
};
const article: PublicArticleCard = {
  id: '0c690cf3-10d4-4100-a166-cc2f56619731',
  publicationId,
  title: 'Titel',
  slug: 'titel',
  excerpt: 'Auszug',
  publishedAt: '2026-11-15T10:00:00Z',
  status: 'published',
  canonicalUrl: 'https://magazin.example/articles/titel',
  category,
  cover: null,
  author: 'Redaktion',
};
afterEach(cleanup);
it('SSR uses the same cards, safe links, themes and bounded page navigation', () => {
  const html = renderToStaticMarkup(
    <CategoryArticleList
      publicationId={publicationId}
      category={category}
      articles={[article]}
      nextPageUrl="/categories/kultur?cursor=signed"
      theme={{ mode: 'dark' }}
      branding={false}
    />,
  );
  expect(html).toContain('Kultur');
  expect(html).toContain('Titel');
  expect(html).toContain('rel="next"');
  expect(html).not.toContain('Powered by');
  expect(html).toContain('color-scheme:dark');
  const unsafe = renderToStaticMarkup(
    <CategoryNavigationWidget
      categories={[category]}
      link={() => 'javascript:alert(1)'}
    />,
  );
  expect(unsafe).not.toContain('href="javascript:');
});
it('handles empty, unavailable, loading and foreign category content without leaks', () => {
  const view = render(
    <CategoryArticleList
      publicationId={publicationId}
      category={null}
      articles={[]}
    />,
  );
  expect(screen.getByRole('status')).toHaveTextContent('nicht verfügbar');
  view.rerender(
    <CategoryArticleList
      publicationId={publicationId}
      category={category}
      articles={[]}
    />,
  );
  expect(screen.getByRole('status')).toHaveTextContent('Keine Artikel');
  view.rerender(
    <CategoryArticleList
      publicationId={publicationId}
      category={category}
      articles={[{ ...article, publicationId: category.id }]}
    />,
  );
  expect(screen.queryByText('Titel')).toBeNull();
  expect(screen.getByRole('status')).toHaveTextContent('nicht verfügbar');
  view.rerender(
    <CategoryArticleList
      publicationId={publicationId}
      category={category}
      articles={[article]}
      state="loading"
    />,
  );
  expect(screen.queryByText('Titel')).toBeNull();
  expect(screen.getByRole('status')).toHaveTextContent('geladen');
});
it('standalone widgets coexist, clean up and remount without API requests or shared scripts', async () => {
  const fetcher = vi.spyOn(globalThis, 'fetch');
  const target = document.createElement('div'),
    nav = document.createElement('div');
  document.body.append(target, nav);
  let first: { destroy: () => void }, second: { destroy: () => void };
  const ready = vi.fn(),
    error = vi.fn();
  await act(async () => {
    first = await categoryInit({
      target,
      publicationId,
      category,
      articles: [article],
      theme: 'unstyled',
      onReady: ready,
    });
    second = await navigationInit({
      target: nav,
      publicationId,
      categories: [category],
      link: (s) => '/categories/' + s,
      theme: 'unstyled',
    });
  });
  expect(target.textContent).toContain('Titel');
  expect(nav.textContent).toContain('Kultur');
  expect(ready).toHaveBeenCalledOnce();
  await act(async () => {
    await navigationInit({
      target,
      publicationId,
      categories: [],
      link: (s) => s,
      onError: error,
    });
  });
  expect(error).toHaveBeenCalledWith('invalid_configuration');
  expect(target.textContent).toContain('Titel');
  await act(async () => {
    first!.destroy();
    first!.destroy();
    second!.destroy();
  });
  expect(target.textContent).toBe('');
  expect(target.hasAttribute('data-metovia-mounted')).toBe(false);
  await act(async () => {
    first = await categoryInit({
      target,
      publicationId,
      category,
      articles: [article],
      theme: 'unstyled',
    });
  });
  expect(target.textContent).toContain('Titel');
  await act(async () => first!.destroy());
  expect(fetcher).not.toHaveBeenCalled();
  fetcher.mockRestore();
  target.remove();
  nav.remove();
});
it('a rejected widget leaves its host reusable for another independent widget', async () => {
  const target = document.createElement('div');
  document.body.append(target);
  const error = vi.fn();
  await act(async () => {
    await categoryInit({
      target,
      publicationId,
      category,
      articles: [{ ...article, publicationId: category.id }],
      onError: error,
    });
  });
  expect(error).toHaveBeenCalled();
  expect(target.children.length).toBe(0);
  let widget: { destroy: () => void };
  await act(async () => {
    widget = await navigationInit({
      target,
      publicationId,
      categories: [category],
      link: (s) => '/' + s,
      theme: 'unstyled',
    });
  });
  expect(target.textContent).toContain('Kultur');
  await act(async () => widget!.destroy());
  target.remove();
});
