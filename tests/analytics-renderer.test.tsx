import { act, render } from '@testing-library/react';
import { StrictMode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { expect, it, vi } from 'vitest';
import { ArticleContentView } from '@metovia/article-renderer';
import { EditionRenderer } from '@metovia/edition-renderer';
import { publicEditionSchema } from '@metovia/renderer-contracts/content';
import editionFixture from './fixtures/edition.json';

const edition = publicEditionSchema.parse(editionFixture);

it('marks semantic article blocks only when asked and preserves native HTML elements', () => {
  const content = {
    type: 'doc',
    content: [
      {
        type: 'heading',
        attrs: { level: 2 },
        content: [{ type: 'text', text: 'Titel' }],
      },
      { type: 'paragraph', content: [{ type: 'text', text: 'Text' }] },
    ],
  };
  expect(
    renderToStaticMarkup(<ArticleContentView content={content} />),
  ).not.toContain('data-metovia-block');
  const html = renderToStaticMarkup(
    <ArticleContentView content={content} analyticsBlocks />,
  );
  expect(html).toMatch(/<h2[^>]*data-metovia-block="b0"/);
  expect(html).toContain('<p data-metovia-block="b1"');
});

it('binds only the matching edition and cleans up once in React Strict Mode', async () => {
  const remove = vi.fn();
  const mount = vi.fn(() => remove);
  const target = {
    resource: 'edition',
    resourceId: edition.id,
    publicationId: edition.publicationId,
  };
  const props = {
    view: 'detail' as const,
    data: edition,
    publicationId: edition.publicationId,
  };
  const wrong = renderToStaticMarkup(
    <EditionRenderer
      {...props}
      analytics={{
        mount,
        target: { ...target, resourceId: edition.publicationId },
      }}
    />,
  );
  expect(wrong).not.toContain('data-metovia-block');
  const tree = render(
    <StrictMode>
      <EditionRenderer {...props} analytics={{ mount, target }} />
    </StrictMode>,
  );
  await act(async () => {});
  expect(mount).toHaveBeenCalledTimes(1);
  expect(
    tree.container.querySelector('[data-metovia-block="contents"]'),
  ).not.toBeNull();
  expect(
    tree.container.querySelector('[data-metovia-block^="item:"]'),
  ).not.toBeNull();
  tree.unmount();
  expect(remove).toHaveBeenCalledTimes(1);
});

it('marks a consented host activation surface for a native embed', () => {
  const content = {
    type: 'doc',
    content: [
      {
        type: 'embed',
        attrs: {
          version: 1,
          provider: 'youtube',
          contentType: 'video',
          contentId: 'abcdefghijk',
          canonicalUrl: 'https://www.youtube.com/watch?v=abcdefghijk',
          title: 'Video',
        },
      },
    ],
  };
  const html = renderToStaticMarkup(
    <ArticleContentView content={content} analyticsBlocks />,
  );
  expect(html).toContain('data-metovia-block="b0"');
  expect(html).toContain('data-metovia-embed-action=""');
  expect(html).not.toContain('<iframe');
});
