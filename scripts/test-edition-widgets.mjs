import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { chromium, firefox, webkit, expect } from '@playwright/test';
import { checkAccessibility } from './check-accessibility.mjs';
const root = '.audit/edition';
await mkdir(root, { recursive: true });
const edition = JSON.parse(
  await readFile('tests/fixtures/edition.json', 'utf8'),
);
const script = await readFile('packages/edition-renderer/dist/edition.js');
const ssrStyles = await readFile(
  'packages/edition-renderer/src/styles.css',
  'utf8',
);
const articleScript = await readFile(
  'packages/article-renderer/dist/article.js',
);
const svg =
  '<svg xmlns="http://www.w3.org/2000/svg" width="600" height="800" viewBox="0 0 600 800"><rect width="600" height="800" fill="#efe7d6"/><circle cx="400" cy="300" r="190" fill="#b75e3f"/><path d="M0 550 Q250 220 600 500 V800 H0Z" fill="#315a4a"/><text x="44" y="96" font-family="Georgia" font-size="50" fill="#181818">Perspektiven</text><text x="44" y="145" font-family="Arial" font-size="20" fill="#181818">HERBST 2026 · AUSGABE 4</text></svg>';
const server = createServer((req, res) => {
  if (req.url === '/edition.js' || req.url === '/article.js') {
    res.writeHead(200, { 'Content-Type': 'text/javascript' });
    res.end(req.url === '/edition.js' ? script : articleScript);
  } else if (req.url === '/cover.svg') {
    res.writeHead(200, { 'Content-Type': 'image/svg+xml' });
    res.end(svg);
  } else {
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end(
      '<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Edition-Referenz</title><style>body{margin:0;font-family:system-ui}main{max-width:1200px;margin:auto}#host-marker{color:rgb(10,20,30)}img{max-width:100%}</style></head><body><main><h1>Edition-Referenz</h1><p id="host-marker">Unabhängige Kundenwebsite</p><div id="edition"></div><div id="second"></div><div id="broken"></div><div id="article"></div></main><script src="/edition.js"></script></body></html>',
    );
  }
});
await new Promise((resolve, reject) => {
  server.once('error', reject);
  server.listen(3133, '127.0.0.1', resolve);
});
const results = [];
try {
  for (const [engineName, engine] of Object.entries({
    chromium,
    firefox,
    webkit,
  })) {
    const browser = await engine.launch({ headless: true });
    try {
      for (const width of [390, 768, 1440])
        for (const colorScheme of ['light', 'dark']) {
          const page = await browser.newPage({
            viewport: { width, height: 1000 },
            colorScheme,
          });
          const requests = [],
            errors = [];
          page.on('request', (r) => requests.push(r.url()));
          page.on('pageerror', (e) => errors.push(e.message));
          await page.goto('http://127.0.0.1:3133');
          // SSR hosts may import the stylesheet for another styled instance.
          // Unstyled must remain unstyled even in that shared document.
          await page.addStyleTag({ content: ssrStyles });
          for (const variant of [
            'grid',
            'list',
            'detail',
            'custom',
            'unstyled',
          ]) {
            await page.evaluate(
              async ({ edition, variant }) => {
                window.widget?.destroy();
                const list = variant === 'grid' || variant === 'list';
                window.events = [];
                window.articleClicks = [];
                window.widget = await window.MetoviaEdition.init({
                  target: '#edition',
                  publicationId: edition.publicationId,
                  view: list ? 'list' : 'detail',
                  data: list
                    ? {
                        data: [
                          edition,
                          {
                            ...edition,
                            id: '44444444-4444-4444-8444-444444444444',
                            title: 'Sommerausgabe',
                            cover: null,
                          },
                        ],
                        page: { nextCursor: 'next' },
                      }
                    : edition,
                  theme:
                    variant === 'custom'
                      ? {
                          mode: 'auto',
                          font: 'Georgia',
                          radius: 16,
                          coverRatio: '2/3',
                          spacing: 24,
                        }
                      : variant === 'unstyled'
                        ? 'unstyled'
                        : 'default',
                  layout: variant === 'list' ? 'list' : 'grid',
                  mediaUrls: { [edition.cover.id]: '/cover.svg' },
                  articleLink: (a) => '/articles/' + a.slug,
                  editionLink: (e) => '/editions/' + e.slug,
                  onArticleClick({ resource, event }) {
                    event.preventDefault();
                    window.articleClicks.push(resource.id);
                  },
                  onPageChange() {
                    window.pageRequested = true;
                  },
                  onEvent(e) {
                    window.events.push(e.type);
                  },
                });
              },
              { edition, variant },
            );
            const host = page.locator('#edition');
            if (variant === 'unstyled')
              assert.equal(
                await host
                  .locator('header')
                  .evaluate((e) => getComputedStyle(e).display),
                'block',
              );
            await expect(
              host.getByRole('heading', { name: edition.title }),
            ).toBeVisible();
            assert.equal(
              await host.locator('img').first().getAttribute('src'),
              '/cover.svg',
            );
            assert.deepEqual(await page.evaluate(() => window.events), [
              'loading',
              'ready',
            ]);
            assert.equal(
              await page
                .locator('#host-marker')
                .evaluate((e) => getComputedStyle(e).color),
              'rgb(10, 20, 30)',
            );
            assert.equal(
              await page.evaluate(
                () => document.documentElement.scrollWidth <= innerWidth + 1,
              ),
              true,
            );
            if (variant === 'detail') {
              await host
                .getByRole('link', { name: 'Neue Perspektiven' })
                .focus();
              await page.keyboard.press('Enter');
              assert.deepEqual(
                await page.evaluate(() => window.articleClicks),
                [edition.articles.data[0].id],
              );
              await host
                .getByRole('button', { name: 'Weitere Artikel' })
                .focus();
              await page.keyboard.press('Enter');
              assert.equal(
                await page.evaluate(() => window.pageRequested),
                true,
              );
              await page.evaluate(
                (edition) => window.widget.update(edition),
                edition,
              );
              await expect(host.locator('section')).toBeFocused();
            }
            await checkAccessibility(
              page,
              `${root}/accessibility.json`,
              `${engineName}-${width}-${colorScheme}-${variant}`,
            );
            if (
              engineName === 'chromium' &&
              ['grid', 'detail', 'custom'].includes(variant)
            )
              await page.screenshot({
                path: `${root}/${variant}-${width}-${colorScheme}.png`,
                fullPage: true,
              });
          }
          assert.ok(
            !requests.some((url) =>
              /\/v1\/|supabase|article\.js|asat\.js|forms\.js/.test(url),
            ),
          );
          const lifecycle = await page.evaluate(async (edition) => {
            let duplicateError = '';
            const duplicate = await window.MetoviaEdition.init({
              target: '#edition',
              publicationId: edition.publicationId,
              view: 'detail',
              data: edition,
              onError(e) {
                duplicateError = e;
              },
            });
            duplicate.destroy();
            let error = '';
            const broken = await window.MetoviaEdition.init({
              target: '#broken',
              publicationId: edition.publicationId,
              view: 'detail',
              data: { ...edition, publicationId: edition.id },
              onError(e) {
                error = e;
              },
            });
            broken.destroy();
            const second = await window.MetoviaEdition.init({
              target: '#second',
              publicationId: edition.publicationId,
              view: 'list',
              data: { data: [], page: { nextCursor: null } },
            });
            const invalid = await window.widget.update(null);
            const valid = await window.widget.update({
              ...edition,
              title: 'Aktualisierte Ausgabe',
            });
            const kept = document
              .querySelector('#edition')
              .textContent.includes('Aktualisierte Ausgabe');
            second.destroy();
            window.widget.destroy();
            window.widget.destroy();
            const afterDestroy = await window.widget.update(edition);
            await window.MetoviaEdition.init({
              target: '#edition',
              publicationId: edition.publicationId,
              view: 'detail',
              data: {
                ...edition,
                cover: null,
                articleCount: 0,
                articles: { data: [], page: { nextCursor: null } },
              },
            });
            return {
              duplicateError,
              error,
              invalid,
              valid,
              kept,
              afterDestroy,
              reserved: document
                .querySelector('#edition')
                .hasAttribute('data-metovia-mounted'),
            };
          }, edition);
          assert.deepEqual(lifecycle, {
            duplicateError: 'target_unavailable',
            error: 'invalid_configuration',
            invalid: false,
            valid: true,
            kept: true,
            afterDestroy: false,
            reserved: true,
          });
          await page.addScriptTag({ url: 'http://127.0.0.1:3133/article.js' });
          const coexist = await page.evaluate(async (edition) => {
            const a = {
              ...edition.articles.data[0],
              schemaVersion: 1,
              media: [],
              content: {
                type: 'doc',
                content: [
                  {
                    type: 'paragraph',
                    content: [{ type: 'text', text: 'Unabhängiger Artikel' }],
                  },
                ],
              },
              seo: {
                title: 'Artikel',
                description: '',
                canonicalUrl: null,
                image: null,
              },
            };
            let ready = false;
            const article = await window.MetoviaArticle.init({
              target: '#article',
              article: a,
              onReady() {
                ready = true;
              },
            });
            article.destroy();
            return (
              ready &&
              document
                .querySelector('#edition')
                .hasAttribute('data-metovia-mounted')
            );
          }, edition);
          assert.equal(coexist, true);
          assert.deepEqual(errors, []);
          results.push({
            engine: engineName,
            width,
            colorScheme,
            variants: 5,
            status: 'passed',
          });
          await page.close();
        }
    } finally {
      await browser.close();
    }
  }
} finally {
  await new Promise((resolve) => server.close(resolve));
  await writeFile(
    `${root}/browser-results.json`,
    JSON.stringify(results, null, 2),
  );
}
console.log(
  `PASS Edition widgets: ${results.length} browser/device/theme cases, five variants each.`,
);
