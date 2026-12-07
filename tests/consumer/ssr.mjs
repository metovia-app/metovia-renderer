import assert from 'node:assert/strict';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ArticleContentView } from '@metovia/article-renderer';
import { EditionRenderer } from '@metovia/edition-renderer';
import { FormRenderer } from '@metovia/forms-renderer';
import { AsatPreview } from '@metovia/asat-renderer';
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
