// @vitest-environment node
import { expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  EditionRenderer,
  editionMediaUrls,
  validateEditionData,
} from '@metovia/edition-renderer';
import {
  publicEditionSchema,
  editionOptionsSchema,
} from '@metovia/renderer-contracts/content';
import fixture from './fixtures/edition.json';
const edition = publicEditionSchema.parse(fixture);
const publicationId = edition.publicationId;
it('renders independent SSR detail with ordered linked teasers and host media only', () => {
  const data = { view: 'detail' as const, data: edition };
  const html = renderToStaticMarkup(
    <EditionRenderer
      {...data}
      publicationId={publicationId}
      mediaUrls={editionMediaUrls(data, (id) => '/images/' + id)}
      articleLink={(a) => '/articles/' + a.slug}
      pageLink={(p) => '/editions?cursor=' + p.cursor}
    />,
  );
  expect(html).toContain('Inhaltsverzeichnis');
  expect(html.indexOf('Neue Perspektiven')).toBeLessThan(
    html.indexOf('Kultur verbindet'),
  );
  expect(html).toContain('href="/articles/neue-perspektiven"');
  expect(html).toContain('alt="Abstrakte Herbstlandschaft"');
  expect(html).not.toContain('/v1/media');
  expect(html).toContain('Weitere Artikel');
  expect(html).toContain('Powered by Metovia');
});
it('supports grid/list, missing cover, empty editions and independent branding', () => {
  for (const layout of ['grid', 'list'] as const) {
    const html = renderToStaticMarkup(
      <EditionRenderer
        view="list"
        data={{
          data: [{ ...edition, cover: null }],
          page: { nextCursor: null },
        }}
        publicationId={publicationId}
        layout={layout}
        branding={false}
      />,
    );
    expect(html).toContain(`data-layout="${layout}"`);
    expect(html).toContain('Kein Cover verfügbar');
    expect(html).not.toContain('Powered by');
  }
  expect(
    renderToStaticMarkup(
      <EditionRenderer
        view="list"
        data={{ data: [], page: { nextCursor: null } }}
        publicationId={publicationId}
      />,
    ),
  ).toContain('Keine Ausgaben verfügbar.');
  expect(
    renderToStaticMarkup(
      <EditionRenderer
        view="detail"
        data={{
          ...edition,
          articles: { data: [], page: { nextCursor: null } },
          articleCount: 0,
        }}
        publicationId={publicationId}
      />,
    ),
  ).toContain('Keine Artikel verfügbar.');
});
it('keeps Unstyled semantic without forced styles or branding and validates custom tokens', () => {
  const html = renderToStaticMarkup(
    <EditionRenderer
      view="detail"
      data={edition}
      publicationId={publicationId}
      theme="unstyled"
    />,
  );
  expect(html).not.toContain('style=');
  expect(html).not.toContain('Powered by');
  expect(html).toContain('<nav aria-label="Inhaltsverzeichnis">');
  for (const theme of [
    { width: 2 },
    { color: 'url(https://evil.invalid)' },
    { font: 'url(x)' },
    { coverRatio: '1;display:none' },
  ])
    expect(() => editionOptionsSchema.parse({ theme })).toThrow();
});
it('escapes content, rejects executable links and rejects wrong publication or invalid JSON', () => {
  const html = renderToStaticMarkup(
    <EditionRenderer
      view="detail"
      data={{ ...edition, title: '<script>alert(1)</script>' }}
      publicationId={publicationId}
      articleLink={() => 'javascript:alert(1)'}
      mediaUrls={{ [edition.cover!.id]: '//evil.invalid/image' }}
    />,
  );
  expect(html).not.toContain('<script>');
  expect(html).not.toContain('javascript:');
  expect(html).not.toContain('<img');
  for (const data of [
    null,
    {},
    { ...edition, publicationId: edition.id },
    {
      ...edition,
      articles: {
        data: [{ ...edition.articles.data[0], publicationId: edition.id }],
        page: { nextCursor: null },
      },
    },
  ])
    expect(() =>
      validateEditionData({ view: 'detail', publicationId, data }),
    ).toThrow();
});
