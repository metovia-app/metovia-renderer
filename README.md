# Metovia Renderer

Official Metovia renderers for articles, editions, author profiles, forms and
Article Satisfaction. React and SSR hosts and standalone browser scripts
use the same renderer contracts. The host owns its layout, navigation and
media URLs. Fetch Content API data on your server and pass the published data
to the renderer.

| Package                                                                                | Views and features                                                 | Browser and headless exports                          |
| -------------------------------------------------------------------------------------- | ------------------------------------------------------------------ | ----------------------------------------------------- |
| [`@metovia/article-renderer`](https://www.npmjs.com/package/@metovia/article-renderer) | Articles, category lists and navigation                            | `article.js`, `category.js`, `category-navigation.js` |
| [`@metovia/edition-renderer`](https://www.npmjs.com/package/@metovia/edition-renderer) | Edition archive and table of contents                              | `edition.js`                                          |
| [`@metovia/author-renderer`](packages/author-renderer)                                 | Compact author box, full profile, directory and published articles | `author.js`, `/headless`                              |
| [`@metovia/forms-renderer`](https://www.npmjs.com/package/@metovia/forms-renderer)     | Public forms and submissions                                       | `forms.js`, `/headless`                               |
| [`@metovia/asat-renderer`](https://www.npmjs.com/package/@metovia/asat-renderer)       | Binary and scale ratings                                           | `asat.js`, `/headless`                                |

## Installation

Install the exact npm version you have tested. The package links above show
the published versions. For the Author Renderer, check the
[npm registry entry](https://www.npmjs.com/package/@metovia/author-renderer)
for availability. You can install a locally built release tarball while a
version awaits publication.

Use the [integration guide](docs/integration.md) for React, SSR, browser
embeds, themes and host-provided author links. The [release guide](docs/release.md)
covers publication and verification.

## Development

Use Node.js 22.18+ and pnpm 10.34.6.

```sh
pnpm install --frozen-lockfile
pnpm lint
pnpm typecheck
pnpm test
pnpm build
pnpm pack:release
pnpm test:consumer
pnpm exec playwright install
pnpm test:browser
```

Each renderer's `dist` is a standalone installable artifact. The internal
shared workspace holds only renderer-side validation
and display helpers. It is bundled into the artifacts and has no npm release.
Use the [public API documentation](https://developer.metovia.de/) when changing
consumer contracts. The server-side Content SDK has a separate release cycle.

Licensed under [MIT](LICENSE).
