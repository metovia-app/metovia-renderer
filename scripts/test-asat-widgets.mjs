import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { readFile, mkdir, writeFile } from 'node:fs/promises';
import { chromium, firefox, webkit, expect } from '@playwright/test';
import { checkAccessibility } from './check-accessibility.mjs';

const root = '.audit/asat-widgets';
await mkdir(root, { recursive: true });
const files = Object.fromEntries(
  await Promise.all(
    [
      ['asat.js', 'asat-renderer'],
      ['headless.js', 'asat-renderer'],
      ['article.js', 'article-renderer'],
      ['edition.js', 'edition-renderer'],
      ['forms.js', 'forms-renderer'],
    ].map(async ([file, workspace]) => [
      file,
      await readFile(`packages/${workspace}/dist/${file}`),
    ]),
  ),
);
assert.ok(
  !/from["']react|react-dom|supabase|MetoviaArticle|MetoviaEdition|MetoviaForms/.test(
    files['headless.js'].toString(),
  ),
);
const ids = {
  binary: randomUUID(),
  scale: randomUUID(),
  disabled: randomUUID(),
};
const requests = [];
const server = createServer(async (req, res) => {
  const path = new URL(req.url, 'http://127.0.0.1').pathname;
  if (files[path.slice(1)]) {
    res.writeHead(200, { 'Content-Type': 'text/javascript' });
    res.end(files[path.slice(1)]);
    return;
  }
  if (path.startsWith('/v1/asat/')) {
    res.setHeader('Content-Type', 'application/json');
    if (req.method === 'POST') {
      let payload = '';
      for await (const bytes of req) payload += bytes;
      requests.push({ path, data: JSON.parse(payload) });
      res.end(
        JSON.stringify({
          data: path.endsWith('/feedback')
            ? { replayed: false }
            : {
                receipt: randomUUID(),
                replayed: false,
                feedbackAvailable: true,
              },
        }),
      );
    } else {
      const articleId = path.split('/').at(-1);
      if (articleId === ids.disabled) {
        res.end(
          JSON.stringify({ data: { articleId, acceptingRatings: false } }),
        );
        return;
      }
      const model = articleId === ids.binary ? 'binary' : 'scale';
      res.end(
        JSON.stringify({
          data: {
            articleId,
            acceptingRatings: true,
            version: 'a'.repeat(64),
            definition: {
              model,
              question: 'Was hältst du von diesem Artikel?',
              labels:
                model === 'binary' ? ['Nein', 'Ja'] : ['Schlecht', 'Sehr gut'],
              feedbackQuestion: 'Was können wir verbessern?',
              presentation: { mode: 'default', branding: true, tokens: {} },
            },
          },
        }),
      );
    }
    return;
  }
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(
    '<!doctype html><html lang="de"><head><meta name="viewport" content="width=device-width, initial-scale=1"><title>Article Satisfaction</title><style>body{margin:0;padding:12px;font:1rem system-ui;color-scheme:light dark} main{max-width:650px;margin:auto} button{background:rgb(255,230,0)}</style></head><body><main><h1>Testartikel</h1><div id="first"></div><div id="second"></div></main><script src="/asat.js"></script></body></html>',
  );
});
await new Promise((resolve, reject) => {
  server.once('error', reject);
  server.listen(0, '127.0.0.1', resolve);
});
const url = 'http://127.0.0.1:' + server.address().port;
const results = [];
try {
  for (const [engine, launcher] of Object.entries({
    chromium,
    firefox,
    webkit,
  })) {
    const browser = await launcher.launch();
    try {
      for (const colorScheme of ['light', 'dark']) {
        for (const width of [390, 768, 1440]) {
          const context = await browser.newContext({
            viewport: { width, height: 850 },
            colorScheme,
          });
          try {
            const page = await context.newPage();
            for (const model of ['binary', 'scale']) {
              for (const theme of ['default', 'custom', 'unstyled']) {
                const loaded = [];
                const logRequest = (request) => loaded.push(request.url());
                page.on('request', logRequest);
                await page.goto(url);
                await page.evaluate(
                  ({ articleId, theme, url }) => {
                    window.events = [];
                    window.widget = window.MetoviaASAT.init({
                      target: '#first',
                      articleId,
                      theme,
                      apiBase: url + '/v1',
                      onEvent: (event) => window.events.push(event.type),
                      ...(theme === 'custom'
                        ? {
                            branding: false,
                            tokens: {
                              surface: '#425688',
                              text: '#ffffff',
                              radius: 16,
                              icons: 'none',
                            },
                          }
                        : {}),
                    });
                    return window.widget.ready;
                  },
                  { articleId: ids[model], theme, url },
                );
                const choice = page.getByRole('button', {
                  name: model === 'binary' ? 'Ja' : '4 von 5',
                  exact: true,
                });
                await expect(choice).toBeVisible();
                const branding = page.getByRole('link', {
                  name: 'Powered by Metovia',
                });
                if (theme === 'default') await expect(branding).toBeVisible();
                else await expect(branding).toHaveCount(0);
                assert.equal(
                  await page.evaluate(
                    () => !!document.querySelector('#first > div')?.shadowRoot,
                  ),
                  theme !== 'unstyled',
                );
                if (theme === 'unstyled')
                  await expect(choice).toHaveCSS(
                    'background-color',
                    'rgb(255, 230, 0)',
                  );
                if (theme === 'custom') {
                  await expect(choice).toHaveCSS(
                    'background-color',
                    'rgb(66, 86, 136)',
                  );
                  await expect(choice).toHaveCSS('border-radius', '16px');
                }
                assert.equal(
                  await page.evaluate(
                    () => document.documentElement.scrollWidth > innerWidth,
                  ),
                  false,
                );
                if (
                  theme === 'default' &&
                  colorScheme === 'light' &&
                  width === 390
                )
                  await checkAccessibility(
                    page,
                    `${root}/accessibility.json`,
                    `${engine} ${model} mobile`,
                  );
                await choice.focus();
                await page.keyboard.press('Space');
                const success = page.getByText('Danke für deine Bewertung.');
                await expect(success).toBeFocused();
                await page.evaluate(() => {
                  window.widget.destroy();
                  window.widget.destroy();
                });
                await expect(page.locator('#first')).toBeEmpty();
                assert.deepEqual(await page.evaluate(() => window.events), [
                  'loading',
                  'ready',
                  'submit',
                  'success',
                  'destroy',
                ]);
                assert.ok(
                  loaded.every(
                    (resource) =>
                      !/\/(article|edition|forms)\.js$/.test(resource),
                  ),
                );
                page.off('request', logRequest);
                await page.evaluate(() => sessionStorage.clear());
                results.push({
                  engine,
                  model,
                  theme,
                  colorScheme,
                  width,
                  status: 'passed',
                });
              }
            }
          } finally {
            await context.close();
          }
        }
      }
      const page = await browser.newPage();
      await page.goto(url);
      const headless = await page.evaluate(
        async ({ url, ids }) => {
          const { loadAsat, submitBinary, submitScale, submitAsatFeedback } =
            await import(url + '/headless.js');
          const opts = { apiBase: url + '/v1' };
          const data = [];
          for (const [model, articleId] of Object.entries(ids)) {
            const config = await loadAsat(articleId, opts);
            if (!config.acceptingRatings) {
              data.push('disabled');
              continue;
            }
            const payload = {
              articleId,
              version: config.version,
              idempotencyKey: crypto.randomUUID(),
              readerId: crypto.randomUUID(),
            };
            const result =
              model === 'binary'
                ? await submitBinary({ ...payload, value: false }, opts)
                : await submitScale({ ...payload, value: 5 }, opts);
            await submitAsatFeedback(
              { articleId, receipt: result.receipt, comment: 'Headless-Test' },
              opts,
            );
            data.push(config.definition.model);
          }
          return data;
        },
        { url, ids },
      );
      assert.deepEqual(headless, ['binary', 'scale', 'disabled']);
      const before = requests.length;
      await page.route(
        '**/v1/asat/binary',
        async (route) => {
          await route.fetch(); // The server consumes the request before the client loses the response.
          await route.abort('failed');
        },
        { times: 1 },
      );
      await page.evaluate(
        ({ ids, url }) => {
          const common = { articleId: ids.binary, apiBase: url + '/v1' };
          window.widgets = ['#first', '#second'].map((target) =>
            window.MetoviaASAT.init({ target, ...common }),
          );
          return Promise.all(window.widgets.map((widget) => widget.ready));
        },
        { ids, url },
      );
      await page.locator('#first').getByRole('button', { name: 'Ja' }).click();
      await expect(page.locator('#first').getByRole('alert')).toBeVisible();
      assert.equal(requests.length - before, 1);
      await page.evaluate(() => {
        for (const selector of ['#first', '#second']) {
          const host = document.querySelector(selector + ' > div');
          host.shadowRoot.querySelector('button').click();
        }
      });
      await expect(page.getByText('Danke für deine Bewertung.')).toHaveCount(2);
      assert.equal(requests.length - before, 2);
      assert.deepEqual(requests[before], requests[before + 1]);
      await page.evaluate(() =>
        window.widgets.forEach((widget) => widget.destroy()),
      );
      for (const file of ['article.js', 'edition.js', 'forms.js'])
        await page.addScriptTag({ url: url + '/' + file });
      const standalone = await page.evaluate(
        ({ url, ids }) => {
          const widget = window.MetoviaASAT.init({
            target: '#first',
            articleId: ids.disabled,
            apiBase: url + '/v1',
          });
          const premature = window.MetoviaASAT.init({
            target: '#second',
            articleId: ids.binary,
            apiBase: url + '/v1',
          });
          premature.destroy();
          return widget.ready.then(() => [
            typeof window.MetoviaArticle?.init,
            typeof window.MetoviaEdition?.init,
            typeof window.MetoviaForms?.init,
          ]);
        },
        { url, ids },
      );
      assert.deepEqual(standalone, ['function', 'function', 'function']);
      await expect(page.locator('#first')).toHaveText(
        'Eine Bewertung ist derzeit nicht möglich.',
      );
      await expect(page.locator('#second')).toBeEmpty();
      results.push({
        engine,
        headless: true,
        retry: true,
        lifecycle: true,
        coexistence: true,
        status: 'passed',
      });
    } finally {
      await browser.close();
    }
  }
  console.log(
    `PASS ASAT Widget: ${results.length - 3} visual-mode cases, 3 Headless/Lifecycle suites.`,
  );
} finally {
  await writeFile(`${root}/results.json`, JSON.stringify(results, null, 2));
  await new Promise((resolve) => server.close(resolve));
}
