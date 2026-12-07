import { it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  ArticleContentView,
  ExternalEmbed,
  ArticleList,
  articleMediaUrls,
} from '@metovia/article-renderer';
import {
  resolveEmbed,
  defaultEmbedProviders,
  embedFrame,
  type ContentNode,
} from '@metovia/renderer-contracts/content';
const samples = [
  'https://youtu.be/dQw4w9WgXcQ',
  'https://open.spotify.com/track/1234567890123456789012',
  'https://vimeo.com/123456',
  'https://www.figma.com/design/abcdef123',
  'https://codepen.io/test/pen/abc123',
  'https://soundcloud.com/artist/track',
  'https://www.instagram.com/p/ABC123/',
  'https://www.tiktok.com/@artist/video/1234567890123456',
  'https://www.twitch.tv/channel',
];
afterEach(cleanup);
it.each(samples)('provider remains network-free before consent: %s', (url) => {
  const embed = resolveEmbed(url)!;
  const fetcher = vi.spyOn(globalThis, 'fetch');
  const { container } = render(<ExternalEmbed value={embed} />);
  expect(container.querySelector('iframe')).toBeNull();
  expect(container.querySelector('img')).toBeNull();
  expect(fetcher).not.toHaveBeenCalled();
  const button = screen.queryByRole('button', {
    name: `Inhalt von ${embed.provider} laden`,
  });
  if (defaultEmbedProviders.includes(embed.provider)) {
    expect(button).not.toBeNull();
    fireEvent.click(button!);
    expect(container.querySelector('iframe')?.src).toBe(embedFrame(embed)?.src);
    fireEvent.click(
      screen.getByRole('button', { name: 'Einwilligung zurücknehmen' }),
    );
    expect(container.querySelector('iframe')).toBeNull();
  } else expect(button).toBeNull();
  fetcher.mockRestore();
});
it('SSR renders rich blocks safely, respects tables and rejects unsafe links', () => {
  const text = (text: string) => ({ type: 'text', text });
  const content: ContentNode = {
    type: 'doc',
    content: [
      { type: 'heading', attrs: { level: 2 }, content: [text('Überschrift')] },
      {
        type: 'paragraph',
        content: [
          {
            ...text('<script>alert(1)</script>'),
            marks: [
              { type: 'bold' },
              { type: 'link', attrs: { href: 'javascript:alert(1)' } },
            ],
          },
        ],
      },
      {
        type: 'bulletList',
        content: [
          {
            type: 'listItem',
            content: [{ type: 'paragraph', content: [text('Liste')] }],
          },
        ],
      },
      {
        type: 'blockquote',
        content: [{ type: 'paragraph', content: [text('Zitat')] }],
      },
      {
        type: 'infoBox',
        attrs: { kind: 'warning' },
        content: [{ type: 'paragraph', content: [text('Hinweis')] }],
      },
      {
        type: 'table',
        content: [
          {
            type: 'tableRow',
            content: [
              {
                type: 'tableHeader',
                attrs: { colspan: 2 },
                content: [{ type: 'paragraph', content: [text('Kopf')] }],
              },
            ],
          },
        ],
      },
    ],
  };
  const html = renderToStaticMarkup(<ArticleContentView content={content} />);
  expect(html).toContain('<h2');
  expect(html).toContain('<ul>');
  expect(html).toContain('<blockquote>');
  expect(html).toMatch(/colspan="2"/i);
  expect(html).toContain('&lt;script&gt;');
  expect(html).not.toContain('href="javascript:');
  expect(html).not.toContain('<script>');
});
it.each(['futureBlock', '__proto__', 'constructor'])(
  'unknown block %s falls back without inherited component invocation',
  (type) => {
    expect(() =>
      renderToStaticMarkup(
        <ArticleContentView content={{ type: 'doc', content: [{ type }] }} />,
      ),
    ).not.toThrow();
  },
);
it('media mapping includes a cover absent from the media array and never uses protected API URLs', () => {
  const id = 'e9c1d655-88be-4aba-8f96-13dfb70aaa82';
  const urls = articleMediaUrls(
    { cover: { id, url: '/v1/media/private/file', alt: 'Cover' }, media: [] },
    (id) => '/images/' + id,
  );
  expect(urls).toEqual({ [id]: '/images/' + id });
  expect(JSON.stringify(urls)).not.toContain('/v1/');
});
it('empty list remains accessible and renderer never fetches API data', () => {
  const fetcher = vi.spyOn(globalThis, 'fetch');
  render(<ArticleList articles={[]} />);
  expect(screen.getByRole('status')).toHaveTextContent(
    'Keine Artikel verfügbar',
  );
  expect(fetcher).not.toHaveBeenCalled();
  fetcher.mockRestore();
});
