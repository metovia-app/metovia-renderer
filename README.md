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
| [`@metovia/author-renderer`](https://www.npmjs.com/package/@metovia/author-renderer)   | Compact author box, full profile, directory and published articles | `author.js`, `/headless`                              |
| [`@metovia/forms-renderer`](https://www.npmjs.com/package/@metovia/forms-renderer)     | Public forms and submissions                                       | `forms.js`, `/headless`                               |
| [`@metovia/asat-renderer`](https://www.npmjs.com/package/@metovia/asat-renderer)       | Binary and scale ratings                                           | `asat.js`, `/headless`                                |

## Installation

Install the exact npm version you have tested. The package links above show
the published versions.

```sh
npm install @metovia/author-renderer@1.0.0
```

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

# Analytics for Article and Edition

The full Article Renderer and the Edition detail renderer accept an optional
`analytics` controller from `@metovia/analytics`. It must target the same public
resource ID and publication. Mounting the same controller works in React and
with the standalone `init({ …, analytics: controller })` options.

```tsx
const controller = createAnalytics({ grant });
controller.consent(consentManager.hasAnalyticsConsent());
const unsubscribe = consentManager.onAnalyticsChange(controller.consent);

<ArticleRenderer article={article} analytics={controller} />;
// In the host cleanup, call unsubscribe() and controller.destroy().
```

In Next.js, pass the serializable tracking grant from the server to a Client
Component and initialize the controller there. Editor previews and examples
render without an analytics controller. The Content API key stays on the server.
