import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { build } from 'esbuild';
import { chromium, firefox, webkit, expect } from '@playwright/test';
import { checkAccessibility } from './check-accessibility.mjs';
const root = '.audit/forms-widgets';
await mkdir(root, { recursive: true });
const formId = '00000000-0000-4000-8000-000000000084';
await build({
  stdin: {
    contents: "export * from './packages/shared/src/forms';",
    resolveDir: process.cwd(),
  },
  outfile: `${root}/contract.mjs`,
  bundle: true,
  format: 'esm',
  platform: 'node',
});
const { formDefinitionSchema } =
  await import('../.audit/forms-widgets/contract.mjs');
const definition = formDefinitionSchema.parse({
  schemaVersion: 1,
  title: 'Kontakt',
  fields: [
    { id: 'f_title', type: 'text', label: 'Betreff', required: true },
    { id: 'f_check', type: 'checkbox', label: 'Zustimmung', required: true },
  ],
  presentation: {
    mode: 'default',
    branding: false,
    tokens: { primary: '#25497a', radius: 12, spacing: 24 },
  },
});
const script = await readFile('packages/forms-renderer/dist/forms.js');
const articleScript = await readFile(
  'packages/article-renderer/dist/article.js',
);
const editionScript = await readFile(
  'packages/edition-renderer/dist/edition.js',
);
const edition = JSON.parse(
  await readFile('tests/fixtures/edition.json', 'utf8'),
);
const headless = await readFile(
  'packages/forms-renderer/dist/headless.js',
  'utf8',
);
assert.ok(
  !/from["']react|react-dom|supabase|MetoviaArticle|MetoviaEdition/.test(
    headless,
  ),
);
let submissions = 0;
const keys = [];
const server = createServer(async (req, res) => {
  if (req.url === '/article.js' || req.url === '/edition.js') {
    res.writeHead(200, { 'Content-Type': 'text/javascript' });
    res.end(req.url === '/article.js' ? articleScript : editionScript);
    return;
  }
  if (req.url === '/forms.js') {
    res.writeHead(200, { 'Content-Type': 'text/javascript' });
    res.end(script);
    return;
  }
  if (req.url?.startsWith('/v1/forms/')) {
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Cache-Control', 'no-store');
    if (req.method === 'POST') {
      let raw = '';
      for await (const chunk of req) raw += chunk;
      keys.push(JSON.parse(raw).idempotencyKey);
      submissions++;
      if (submissions === 1) {
        req.socket.destroy();
        return;
      }
      res.end(
        JSON.stringify({
          data: { submissionId: formId, status: 'processed', replayed: true },
        }),
      );
      return;
    }
    const inherited = req.url.includes('00000000-0000-4000-8000-000000000085');
    res.end(
      JSON.stringify({
        data: {
          formId,
          version: 1,
          acceptingSubmissions: true,
          definition: {
            ...definition,
            presentation: {
              ...definition.presentation,
              mode: inherited ? 'unstyled' : definition.presentation.mode,
            },
          },
        },
      }),
    );
    return;
  }
  res.writeHead(200, { 'Content-Type': 'text/html' });
  res.end(
    '<!doctype html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Forms Widgets</title><style>body{font-family:system-ui;margin:1rem}input{background:rgb(255,0,0)}#marker{color:rgb(10,20,30)}</style></head><body><main><h1>Forms Integration</h1><p id="marker">Host-Website</p><div id="first"></div><div id="second"></div><div id="inherited"></div></main><script src="/forms.js"></script></body></html>',
  );
});
await new Promise((r) => server.listen(3135, '127.0.0.1', r));
const results = [];
try {
  for (const [name, engine] of Object.entries({ chromium, firefox, webkit })) {
    const browser = await engine.launch({ headless: true });
    try {
      for (const width of [390, 768, 1440])
        for (const colorScheme of ['light', 'dark']) {
          const page = await browser.newPage({
            viewport: { width, height: 900 },
            colorScheme,
          });
          const errors = [];
          page.on('pageerror', (e) => errors.push(e.message));
          await page.goto('http://127.0.0.1:3135');
          await page.addStyleTag({
            content:
              ':root { --foreground: rgb(255,0,0); --button-primary: rgb(255,0,0); --field-border: rgb(255,0,0); }',
          });
          for (const theme of ['default', 'custom', 'unstyled']) {
            await page.evaluate(
              async ({ formId, theme }) => {
                window.widgets?.forEach((w) => w.destroy());
                window.widgets = ['#first', '#second'].map((target) =>
                  window.MetoviaForms.init({
                    target,
                    formId,
                    theme,
                    apiBase: 'http://127.0.0.1:3135/v1',
                    onEvent() {
                      throw new Error('Isolated host callback');
                    },
                  }),
                );
                await Promise.all(window.widgets.map((w) => w.ready));
              },
              { formId, theme },
            );
            const first = page.locator('#first');
            await expect(
              first.getByRole('heading', { name: 'Kontakt', exact: true }),
            ).toBeVisible();
            const bg = await first
              .getByLabel('Betreff *')
              .evaluate((el) => getComputedStyle(el).backgroundColor);
            assert.equal(bg === 'rgb(255, 0, 0)', theme === 'unstyled');
            if (theme !== 'unstyled')
              assert.notEqual(
                await first
                  .locator('form')
                  .evaluate((el) => getComputedStyle(el).color),
                'rgb(255, 0, 0)',
              );
            if (theme === 'custom')
              assert.equal(
                await first
                  .locator('form')
                  .evaluate((el) =>
                    getComputedStyle(el)
                      .getPropertyValue('--forms-radius')
                      .trim(),
                  ),
                '12px',
              );
            await first.getByRole('button', { name: 'Absenden' }).click();
            await expect(first.getByLabel('Betreff *')).toBeFocused();
            await checkAccessibility(
              page,
              `${root}/axe.json`,
              `${name}-${width}-${colorScheme}-${theme}`,
            );
            results.push({ name, width, colorScheme, theme, status: 'passed' });
            if (name === 'chromium' && width === 390)
              await page.screenshot({
                path: `${root}/${theme}-${colorScheme}.png`,
                fullPage: true,
              });
          }
          await page.evaluate(async () => {
            window.inherited = window.MetoviaForms.init({
              target: '#inherited',
              formId: '00000000-0000-4000-8000-000000000085',
              apiBase: 'http://127.0.0.1:3135/v1',
            });
            await window.inherited.ready;
          });
          assert.equal(
            await page
              .locator('#inherited input')
              .first()
              .evaluate((el) => getComputedStyle(el).backgroundColor),
            'rgb(255, 0, 0)',
          );
          await page.evaluate(() => {
            window.inherited.destroy();
            window.widgets.forEach((w) => {
              w.destroy();
              w.destroy();
            });
            const early = window.MetoviaForms.init({
              target: '#first',
              formId: '00000000-0000-4000-8000-000000000084',
              apiBase: 'http://127.0.0.1:3135/v1',
            });
            early.destroy();
          });
          await expect(page.locator('#first form')).toHaveCount(0);
          assert.deepEqual(errors, []);
          await page.close();
        }
    } finally {
      await browser.close();
    }
  }
  // Real network loss: the renderer must resend the same intentional submission.
  submissions = 1;
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage();
    let loseResponse = true;
    await page.route('**/submissions', async (route) => {
      if (loseResponse) {
        loseResponse = false;
        await route.fetch();
        await route.abort('failed');
      } else await route.continue();
    });
    await page.goto('http://127.0.0.1:3135');
    await page.evaluate(async (formId) => {
      window.widget = window.MetoviaForms.init({
        target: '#first',
        formId,
        apiBase: 'http://127.0.0.1:3135/v1',
      });
      await window.widget.ready;
    }, formId);
    await page.locator('#first').getByLabel('Betreff *').fill('Retry');
    await page.locator('#first').getByLabel('Zustimmung *').check();
    await page
      .locator('#first')
      .getByRole('button', { name: 'Absenden' })
      .click();
    await expect(page.locator('#first').getByRole('alert')).toContainText(
      'erneut',
    );
    await page
      .locator('#first')
      .getByRole('button', { name: 'Absenden' })
      .click();
    await expect(
      page.locator('#first').getByText(definition.successMessage),
    ).toBeVisible();
    assert.equal(keys.length, 2);
    assert.equal(keys[0], keys[1]);
    await page.evaluate(() => {
      for (const id of ['article', 'edition']) {
        const div = document.createElement('div');
        div.id = id;
        document.querySelector('main').append(div);
      }
      window.MetoviaASAT = { sentinel: true };
    });
    await page.addScriptTag({ url: 'http://127.0.0.1:3135/article.js' });
    await page.addScriptTag({ url: 'http://127.0.0.1:3135/edition.js' });
    await page.evaluate(async (edition) => {
      const article = {
        ...edition.articles.data[0],
        schemaVersion: 1,
        media: [],
        content: {
          type: 'doc',
          content: [
            {
              type: 'paragraph',
              content: [{ type: 'text', text: 'Independent article content' }],
            },
          ],
        },
        seo: {
          title: 'Article',
          description: '',
          canonicalUrl: null,
          image: null,
        },
      };
      window.article = await window.MetoviaArticle.init({
        target: '#article',
        article,
      });
      window.edition = await window.MetoviaEdition.init({
        target: '#edition',
        publicationId: edition.publicationId,
        view: 'detail',
        data: edition,
      });
      window.widget.destroy();
    }, edition);
    await expect(
      page.locator('#article').getByText('Independent article content'),
    ).toBeVisible();
    await expect(
      page.locator('#edition').getByRole('heading', { name: edition.title }),
    ).toBeVisible();
    assert.equal(await page.evaluate(() => window.MetoviaASAT.sentinel), true);
    await page.evaluate(() => {
      window.article.destroy();
      window.edition.destroy();
    });
  } finally {
    await browser.close();
  }
  await writeFile(`${root}/results.json`, JSON.stringify(results, null, 2));
  console.log(
    `PASS Forms widgets: ${results.length} responsive/theme/engine cases, published Unstyled, early/double destroy, network retry and independent headless bundle.`,
  );
} finally {
  await new Promise((r) => server.close(r));
}
