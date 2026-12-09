# Integrate the renderers

Install the packages your site uses from npm. React 19 and React DOM 19 are
peer dependencies.

```sh
npm install @metovia/article-renderer@1.1.0 @metovia/edition-renderer@1.0.0
npm install @metovia/forms-renderer@1.0.0 @metovia/asat-renderer@1.0.0
```

The versions above accept the v1 published Content API article and edition
responses, and v1 Forms and Article Satisfaction payloads. Pin the version you
validate. Each renderer has its own changelog.

## React and SSR

Article and Edition accept public payloads fetched on your server and render
with React, including with a framework's server components or
`react-dom/server`. Import each package's `styles.css` for the default design.
Use `theme="unstyled"` and omit the stylesheet for full CSS control. In the
Article renderer, `ArticleContentView` renders only the body. Use the
`headingOffset={1}` option when the host reserves the first heading level for
the title, and the `components` map for host-specific blocks such as images.

```tsx
import {
  ArticleRenderer,
  articleMediaUrls,
  type ArticleData,
} from '@metovia/article-renderer';
import '@metovia/article-renderer/styles.css';

export function PublishedArticle({ article }: { article: ArticleData }) {
  return (
    <ArticleRenderer
      article={article}
      mediaUrls={articleMediaUrls(article, (id) => '/media/' + id)}
      theme={{ color: '#202124', font: 'inherit', spacing: '1.25rem' }}
    />
  );
}
```

Article theme tokens cover body and heading fonts, foreground and background
colors, width and spacing. Edition also supports layouts, cover ratios and
host callbacks for links and pagination. With Forms use `FormRenderer` for
a supplied definition and host submission handler, or `RemoteForm` for the
public endpoint. ASAT offers `AsatWidget` for ratings and `AsatPreview` for
a preview with supplied definition. Forms and ASAT are interactive client
components with server-renderable initial markup. Use their theme options
and stylesheets, or their `/headless` exports for custom UI built on
`loadForm`, `submitForm`, `loadAsat`, `submitBinary`, `submitScale` and
`submitAsatFeedback`.

## Independent browser scripts

Serve the exported script from the installed package on your site. The scripts
register `MetoviaArticle`, `MetoviaCategory`, `MetoviaCategoryNavigation`,
`MetoviaEdition`, `MetoviaForms`, or `MetoviaASAT` according to the asset table
in the [README](../README.md). Each works independently. Use `init(config)`
and call `destroy()` when removing the mount. The styled Article, Category
and Edition bundles isolate their CSS in a shadow root. For custom site CSS,
initialize them with `theme: 'unstyled'`.

For content embeds, emit only the published data and authorized public media
links as JSON from your backend. Escape `<` as `\u003c` when serializing JSON
inside HTML. See the [server example](../examples/article.tsx).

## Delivery and media

Keep Content API keys on your backend. The Article and Edition renderers
take display data and host-provided media URLs. Implement a media route that
validates live access for the publication and follows the Content API cache
headers so withdrawn content disappears. For remote Forms and ASAT use their
public endpoints, authorized origins and public IDs. External media embeds
require consent and validated URLs. Keep the host's CSP and provider policy
when overriding their rendering.

# Author Renderer

The Author Renderer release artifact exposes `AuthorRenderer`, `AuthorState`,
`authorMediaUrls`, `validateAuthorData`, `/headless` and `author.js`.
Use an explicitly published version or install the verified release tarball.
The host fetches the profile and related articles on its backend.

```tsx
import { AuthorRenderer } from '@metovia/author-renderer';
import '@metovia/author-renderer/styles.css';

// profile is the data returned by the host's server-side integration.
<AuthorRenderer
  view="profile"
  publicationId={profile.publicationId}
  data={profile}
  mediaUrls={mediaUrls}
  theme={{ mode: 'auto', accent: '#24567a' }}
/>;
```

Use the `compact` view for a short profile, `directory` for a page of
authors, and `articles` for a page of released article cards. Use
`theme="unstyled"` for host CSS. Directory and article pages accept
`pageLink(cursor)` for the host's paging links. Pass `authorLink(profile)`
or `articleLink(article)` for navigation and map public image IDs to
authorized host URLs using `mediaUrls`. Browser embeds expose the same
options via `await MetoviaAuthor.init({ target, view, data, publicationId })`
and return a `destroy()` method for teardown. For Article and Edition
release artifacts, `authorLink` links the byline and Article also accepts
`showAuthorBox`. Existing plain bylines and guest labels remain supported.
