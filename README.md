# Metovia Renderer

Official React and browser renderers for the Metovia Content API v1 and the
public Forms and Article Satisfaction endpoints. The host owns its layout,
navigation, data fetching and media URLs.

| Package                                                                                | First public release | Assets                                                |
| -------------------------------------------------------------------------------------- | -------------------- | ----------------------------------------------------- |
| [`@metovia/article-renderer`](https://www.npmjs.com/package/@metovia/article-renderer) | 1.1.0                | `article.js`, `category.js`, `category-navigation.js` |
| [`@metovia/edition-renderer`](https://www.npmjs.com/package/@metovia/edition-renderer) | 1.0.0                | `edition.js`                                          |
| [`@metovia/forms-renderer`](https://www.npmjs.com/package/@metovia/forms-renderer)     | 1.0.0                | `forms.js`, `/headless`                               |
| [`@metovia/asat-renderer`](https://www.npmjs.com/package/@metovia/asat-renderer)       | 1.0.0                | `asat.js`, `/headless`                                |

The Author Renderer is prepared as `@metovia/author-renderer@1.0.0`
with `author.js` and `/headless`. Its first registry release requires
package creation and Trusted Publishing setup.

See the [integration guide](docs/integration.md) for React, SSR, browser bundles
and styling, and [releasing](docs/release.md) for package verification and publication.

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
