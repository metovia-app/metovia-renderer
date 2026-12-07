import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { chromium, firefox, webkit, expect } from '@playwright/test';
import { checkAccessibility } from './check-accessibility.mjs';

const root = '.audit/article-widgets';
await mkdir(root, { recursive: true });
const publicationId = 'e9c1d655-88be-4aba-8f96-13dfb70aaa82';
const category = {
  id: '7c690cf3-10d4-4100-a166-cc2f56619731',
  name: 'Kultur',
  slug: 'kultur',
  articleCount: 1,
};
const article = {
  id: '0c690cf3-10d4-4100-a166-cc2f56619731',
  publicationId,
  title: 'Öffentlicher Artikel',
  slug: 'artikel',
  excerpt: 'Auszug </script><script>window.injected=true</script>',
  publishedAt: '2026-11-15T10:00:00Z',
  status: 'published',
  canonicalUrl: 'https://magazin.example/articles/artikel',
  category,
  cover: null,
  author: 'Redaktion',
  schemaVersion: 1,
  media: [],
  content: {
    type: 'doc',
    content: [
      { type: 'paragraph', content: [{ type: 'text', text: 'Artikelinhalt' }] },
    ],
  },
  seo: {
    title: 'Öffentlicher Artikel',
    description: 'Beschreibung',
    canonicalUrl: null,
    image: null,
  },
};
const data = {
  publicationId,
  category,
  categories: [category],
  articles: [article],
  mediaUrls: {},
};
const html = (
  await readFile('examples/standalone-categories.html', 'utf8')
).replace('{{PUBLIC_CATEGORY_JSON}}', () =>
  JSON.stringify(data).replaceAll('<', '\\u003c'),
);
const assets = new Map(
  await Promise.all(
    ['article.js', 'category.js', 'category-navigation.js'].map(
      async (name) => [
        name,
        await readFile('packages/article-renderer/dist/' + name),
      ],
    ),
  ),
);
const init = await readFile('examples/categories-init.js');
const server = createServer((req, res) => {
  const name = req.url?.split('/').at(-1);
  if (assets.has(name)) {
    res.writeHead(200, { 'Content-Type': 'text/javascript' });
    res.end(assets.get(name));
  } else if (req.url === '/categories-init.js') {
    res.writeHead(200, { 'Content-Type': 'text/javascript' });
    res.end(init);
  } else {
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end(html);
  }
});
await new Promise((resolve, reject) => {
  server.once('error', reject);
  server.listen(3132, '127.0.0.1', resolve);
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
            viewport: { width, height: 900 },
            colorScheme,
          });
          const errors = [],
            requests = [];
          page.on('pageerror', (e) => errors.push(e.message));
          page.on('request', (r) => requests.push(r.url()));
          await page.goto('http://127.0.0.1:3132');
          await expect(
            page.locator('#category').getByRole('heading', { name: 'Kultur' }),
          ).toBeVisible();
          await expect(
            page
              .locator('#category')
              .getByRole('link', { name: 'Öffentlicher Artikel' }),
          ).toBeVisible();
          await expect(
            page
              .locator('#categories')
              .getByRole('navigation', { name: 'Kategorien' }),
          ).toBeVisible();
          assert.equal(await page.evaluate(() => window.injected), undefined);
          assert.equal(
            requests.some((url) => /\/v1\/|supabase|article\.js/.test(url)),
            false,
          );
          assert.equal(
            requests.some((url) => !url.startsWith('http://127.0.0.1:3132')),
            false,
          );
          await page.keyboard.press('Tab');
          await expect(
            page.locator('#categories').getByRole('link').first(),
          ).toBeFocused();
          const bounds = await page.evaluate(() => ({
            width: innerWidth,
            scroll: document.documentElement.scrollWidth,
          }));
          assert.ok(bounds.scroll <= bounds.width + 1);
          await checkAccessibility(
            page,
            `${root}/widget-accessibility.json`,
            `${engineName}-${width}-${colorScheme}`,
          );
          await page.screenshot({
            path: `${root}/categories-${engineName}-${width}-${colorScheme}.png`,
            fullPage: true,
          });
          await page.addScriptTag({ url: 'http://127.0.0.1:3132/article.js' });
          const states = await page.evaluate(
            async ({ article, category, publicationId }) => {
              const host = document.createElement('div');
              host.id = 'article';
              document.body.append(host);
              let articleReady = false,
                categoryError = false;
              const articleInstance = await window.MetoviaArticle.init({
                target: host,
                article,
                onReady() {
                  articleReady = true;
                },
              });
              const broken = document.createElement('div');
              document.body.append(broken);
              await window.MetoviaCategory.init({
                target: broken,
                publicationId,
                category,
                articles: [{ ...article, publicationId: category.id }],
                onError() {
                  categoryError = true;
                },
              });
              const kept = host.shadowRoot ?? host;
              const articleVisible =
                kept.textContent.includes('Artikelinhalt') ||
                host
                  .querySelector('div')
                  ?.shadowRoot?.textContent.includes('Artikelinhalt');
              window.categoryWidget.destroy();
              window.categoryWidget.destroy();
              const target = document.querySelector('#category');
              const empty = await window.MetoviaCategory.init({
                target,
                publicationId,
                category,
                articles: [],
                theme: 'unstyled',
                branding: false,
              });
              const emptyVisible = target.textContent.includes('Keine Artikel');
              empty.destroy();
              const unavailable = await window.MetoviaCategory.init({
                target,
                publicationId,
                category: null,
                articles: [],
                theme: 'unstyled',
              });
              const unavailableVisible =
                target.textContent.includes('nicht verfügbar');
              unavailable.destroy();
              const restored = await window.MetoviaCategory.init({
                target,
                publicationId,
                category,
                articles: [article],
                theme: 'unstyled',
              });
              const restoredVisible = target.textContent.includes(
                'Öffentlicher Artikel',
              );
              restored.destroy();
              articleInstance.destroy();
              window.categoryNavigation.destroy();
              const destroyed =
                !target.hasAttribute('data-metovia-mounted') &&
                !host.hasAttribute('data-metovia-mounted');
              host.remove();
              broken.remove();
              return {
                articleReady,
                categoryError,
                articleVisible,
                emptyVisible,
                unavailableVisible,
                restoredVisible,
                destroyed,
              };
            },
            { article, category, publicationId },
          );
          assert.ok(
            Object.values(states).every(Boolean),
            JSON.stringify(states),
          );
          assert.deepEqual(errors, []);
          results.push({
            engine: engineName,
            width,
            colorScheme,
            status: 'passed',
          });
          await page.close();
        }
    } finally {
      await browser.close();
    }
  }
  await writeFile(
    `${root}/widget-results.json`,
    JSON.stringify(results, null, 2),
  );
  console.log(
    `PASS ${results.length} standalone category/Article cases: 3 engines, 3 widths, 2 themes; no API requests, XSS, lifecycle and axe checks`,
  );
} finally {
  await new Promise((resolve) => server.close(resolve));
}
