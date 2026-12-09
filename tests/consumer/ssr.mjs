import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ArticleContentView } from '@metovia/article-renderer';
import { EditionRenderer } from '@metovia/edition-renderer';
import { FormRenderer } from '@metovia/forms-renderer';
import { AsatPreview } from '@metovia/asat-renderer';
import { AuthorRenderer } from '@metovia/author-renderer';
import { validateAuthorData } from '@metovia/author-renderer/headless';
import { formsApiBase } from '@metovia/forms-renderer/headless';
import { asatApiBase } from '@metovia/asat-renderer/headless';
import edition from './edition.json' with { type: 'json' };

const html = renderToStaticMarkup(
  createElement(ArticleContentView, {
    headingOffset: 1,
    content: {
      type: 'doc',
      content: [
        {
          type: 'heading',
          attrs: { level: 1 },
          content: [{ type: 'text', text: 'Article' }],
        },
      ],
    },
  }),
);
assert.match(html, /<h2 id="heading-1">Article<\/h2>/);
assert.match(
  renderToStaticMarkup(
    createElement(EditionRenderer, {
      view: 'detail',
      data: edition,
      publicationId: edition.publicationId,
      theme: 'unstyled',
    }),
  ),
  /Inhaltsverzeichnis/,
);
assert.equal(typeof FormRenderer, 'function');
assert.equal(typeof AsatPreview, 'function');
assert.equal(formsApiBase(), 'https://api.metovia.de/v1');
assert.equal(asatApiBase(), 'https://api.metovia.de/v1');
const author = {
  id: '439718b5-bfff-4fb9-93d6-57ebed613236',
  publicationId: edition.publicationId,
  slug: 'nora-beispiel',
  displayName: 'Nora Beispiel',
  biography: '<script>Autorin</script>',
  website: 'https://example.org/nora',
};
const profile = {
  view: 'profile',
  data: author,
  publicationId: author.publicationId,
};
assert.doesNotMatch(
  renderToStaticMarkup(createElement(AuthorRenderer, profile)),
  /<script>/,
);
assert.match(
  renderToStaticMarkup(createElement(AuthorRenderer, profile)),
  /https:\/\/example\.org\/nora/,
);
assert.throws(() =>
  validateAuthorData(profile, 'd5661993-dda9-4adf-9545-470cbbb9d233'),
);
