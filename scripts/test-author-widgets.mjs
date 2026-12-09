import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { chromium, firefox, webkit, expect } from '@playwright/test';
import { checkAccessibility } from './check-accessibility.mjs';

const script = await readFile(
  new URL('../packages/author-renderer/dist/author.js', import.meta.url),
);
const server = createServer((request, response) => {
  if (request.url === '/author.js') {
    response.writeHead(200, { 'Content-Type': 'text/javascript' }).end(script);
    return;
  }
  response
    .writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
    .end(
      '<!doctype html><html lang="de"><head><title>Autorenprofile</title><meta name="viewport" content="width=device-width, initial-scale=1"></head><body><main><h1>Autorenprofile</h1><div id="one"></div><div id="two"></div><div id="three"></div><div id="four"></div></main><script src="/author.js"></script></body></html>',
    );
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const origin = 'http://127.0.0.1:' + server.address().port;
const publicationId = randomUUID();
const author = {
  id: randomUUID(),
  publicationId,
  slug: 'nora',
  displayName: 'Nora Beispiel',
  biography: 'Redaktion und Recherche.',
};
try {
  for (const engine of [chromium, firefox, webkit]) {
    const browser = await engine.launch();
    try {
      const page = await browser.newPage({
        viewport: { width: 360, height: 780 },
      });
      await page.goto(origin);
      await page.evaluate(
        async ({ author, publicationId }) => {
          const base = { publicationId, branding: false };
          const mount = (target, view, data, options) =>
            window.MetoviaAuthor.init({
              ...base,
              ...options,
              target,
              view,
              data,
            });
          const instance = await mount('#one', 'profile', author, {
            theme: { mode: 'dark' },
          });
          await mount('#two', 'compact', author, {
            theme: 'unstyled',
            authorLink: () => '/autoren/nora',
          });
          await mount('#three', 'directory', {
            data: [],
            page: { nextCursor: null },
          });
          await mount('#four', 'articles', {
            data: [],
            page: { nextCursor: null },
          });
          window.unmountProfile = instance.destroy;
        },
        { author, publicationId },
      );
      await expect(page.getByText('Redaktion und Recherche.')).toBeVisible();
      const link = page.getByRole('link', { name: author.displayName });
      await expect(link).toHaveAttribute('href', '/autoren/nora');
      await link.focus();
      await expect(link).toBeFocused();
      await expect(page.getByRole('status')).toHaveCount(2);
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth),
        360,
      );
      await checkAccessibility(
        page,
        '.audit/author-widgets/accessibility.json',
        engine.name(),
      );
      await page.evaluate(() => window.unmountProfile());
      await expect(page.locator('#one')).toBeEmpty();
      await link.press('Enter');
      await expect(page).toHaveURL(origin + '/autoren/nora');
    } finally {
      await browser.close();
    }
  }
} finally {
  await new Promise((resolve) => server.close(resolve));
}
console.log(
  'PASS Author Renderer: Chromium, Firefox and WebKit, mobile layout, accessibility, multiple instances and keyboard navigation.',
);
