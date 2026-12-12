import type { CSSProperties, ReactNode } from 'react';
import {
  safeLink,
  type PublicArticleCard,
  publicArticleByline,
  type PublicArticle,
  type PublicCategory,
  type EmbedProvider,
} from '@metovia/renderer-contracts/content';
import { ArticleContentView, type BlockComponent } from './content';
import {
  AnalyticsMount,
  matchesAnalytics,
  type RendererAnalytics,
} from '@metovia/renderer-contracts/analytics';
export type { RendererAnalytics };
import {
  AuthorByline,
  type AuthorBylineOptions,
} from '@metovia/renderer-contracts/byline';
export { ArticleContentView, type BlockComponent } from './content';
export type { ContentNode } from '@metovia/renderer-contracts/content';
export { ExternalEmbed } from './external-embed';
export type ArticleData = PublicArticle;
// Host routing is supplied explicitly; API media URLs need a server secret and
// must never be copied directly into an img src by the renderer.
export function articleMediaUrls(
  article: Pick<PublicArticle, 'cover' | 'media' | 'authorProfile'>,
  resolve: (id: string) => string,
): Record<string, string> {
  return Object.fromEntries(
    [
      ...new Set([
        ...article.media.map((m) => m.id),
        ...(article.cover ? [article.cover.id] : []),
        ...(article.authorProfile?.image
          ? [article.authorProfile.image.id]
          : []),
      ]),
    ].map((id) => [id, resolve(id)]),
  );
}
export type ArticleTheme = {
  mode?: 'light' | 'dark' | 'auto';
  font?: string;
  headingFont?: string;
  color?: string;
  background?: string;
  width?: string;
  spacing?: string;
};
function themeStyle(theme: ArticleTheme | 'unstyled'): CSSProperties {
  const tokens = theme === 'unstyled' ? {} : theme;
  return {
    '--metovia-font': tokens.font,
    '--metovia-heading-font': tokens.headingFont,
    '--metovia-color': tokens.color,
    '--metovia-bg': tokens.background,
    '--metovia-width': tokens.width,
    '--metovia-spacing': tokens.spacing,
    colorScheme: tokens.mode === 'auto' ? 'light dark' : tokens.mode,
  } as CSSProperties;
}
export type ArticleRendererProps = {
  article: ArticleData;
  theme?: ArticleTheme | 'unstyled';
  branding?: boolean;
  showGuestLabel?: boolean;
  authorLink?: AuthorBylineOptions['authorLink'];
  showAuthorBox?: boolean;
  variant?: 'full' | 'excerpt';
  mediaUrls?: Record<string, string>;
  components?: Record<string, BlockComponent>;
  enabledProviders?: readonly EmbedProvider[];
  twitchParents?: readonly string[];
  analytics?: RendererAnalytics;
};
export function ArticleRenderer({
  article,
  theme = {},
  branding = true,
  showGuestLabel = true,
  authorLink,
  showAuthorBox = false,
  variant = 'full',
  mediaUrls = {},
  components,
  enabledProviders,
  twitchParents,
  analytics,
}: ArticleRendererProps) {
  const tracked =
    variant === 'full' &&
    matchesAnalytics(analytics, 'article', article.id, article.publicationId);
  const style = themeStyle(theme);
  const mediaUrl = (id: string) => {
    return safeWebsiteLink(mediaUrls[id]);
  };
  return (
    <article
      className={theme === 'unstyled' ? undefined : 'metovia-article'}
      style={style}
    >
      <header>
        <h1>{article.title}</h1>
        <p>
          <AuthorByline
            article={article}
            authorLink={authorLink}
            showGuestLabel={showGuestLabel}
            mediaUrls={mediaUrls}
          />
        </p>
        <time dateTime={article.publishedAt}>
          {new Date(article.publishedAt).toLocaleDateString('de-DE', {
            timeZone: 'Europe/Berlin',
          })}
        </time>
        {article.cover && mediaUrl(article.cover.id) && (
          <figure>
            <img src={mediaUrl(article.cover.id)!} alt={article.cover.alt} />
            <figcaption>
              {article.cover.caption} {article.cover.copyright}
            </figcaption>
          </figure>
        )}
      </header>
      {variant === 'excerpt' ? (
        <p>{article.excerpt}</p>
      ) : (
        <ArticleContentView
          content={article.content}
          components={components}
          mediaUrl={mediaUrl}
          embedOptions={{ enabled: enabledProviders, twitchParents }}
          analyticsBlocks={tracked}
        />
      )}
      {variant === 'full' &&
        showAuthorBox &&
        article.authorProfile?.publicationId === article.publicationId && (
          <aside aria-label="Autorenprofil">
            <AuthorByline
              article={article}
              authorLink={authorLink}
              showGuestLabel={showGuestLabel}
              mediaUrls={mediaUrls}
            />
          </aside>
        )}
      {article.media?.some((m) => m.copyright) && (
        <aside aria-label="Bildnachweise">
          <h2>Bildnachweise</h2>
          <ul>
            {article.media
              .filter((m) => m.copyright)
              .map((m) => (
                <li key={m.id}>{m.copyright}</li>
              ))}
          </ul>
        </aside>
      )}
      {tracked && analytics && <AnalyticsMount controller={analytics} />}
      {branding && (
        <footer>
          <a href="https://metovia.de" rel="noopener noreferrer">
            Powered by Metovia
          </a>
        </footer>
      )}
    </article>
  );
}
export function ArticleList({
  articles,
  layout = 'grid',
  mediaUrls = {},
  link,
  showImages = true,
  showExcerpt = true,
  showGuestLabel = true,
}: {
  articles: readonly PublicArticleCard[];
  layout?: 'grid' | 'list';
  mediaUrls?: Record<string, string>;
  link?: (article: PublicArticleCard) => string | null;
  showImages?: boolean;
  showExcerpt?: boolean;
  showGuestLabel?: boolean;
}) {
  if (!articles.length) return <p role="status">Keine Artikel verfügbar.</p>;
  return (
    <ul className="metovia-article-list" data-layout={layout}>
      {articles.map((a) => {
        const href = safeWebsiteLink(link ? link(a) : a.canonicalUrl);
        const coverUrl = a.cover
          ? safeWebsiteLink(mediaUrls[a.cover.id])
          : null;
        return (
          <li key={a.id}>
            {showImages && a.cover && coverUrl && (
              <img src={coverUrl} alt={a.cover.alt} loading="lazy" />
            )}
            <h2>
              {href ? (
                <a href={href} tabIndex={0}>
                  {a.title}
                </a>
              ) : (
                a.title
              )}
            </h2>
            {showExcerpt && <p>{a.excerpt}</p>}
            {a.isGuest && <p>{publicArticleByline(a, showGuestLabel)}</p>}
            <time dateTime={a.publishedAt}>{a.publishedAt.slice(0, 10)}</time>
          </li>
        );
      })}
    </ul>
  );
}
export function CategoryNavigation({
  categories,
  link,
}: {
  categories: readonly PublicCategory[];
  link: (slug: string) => string;
}) {
  return (
    <nav aria-label="Kategorien">
      <ul>
        {categories.map((c) => {
          const href = safeWebsiteLink(link(c.slug));
          return (
            <li key={c.id}>
              <a href={href ?? undefined} tabIndex={href ? 0 : undefined}>
                {c.name} ({c.articleCount})
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
export type CategoryWidgetStyle = {
  theme?: ArticleTheme | 'unstyled';
  branding?: boolean;
};
export function CategoryNavigationWidget({
  categories,
  link,
  theme = {},
  branding = true,
}: {
  categories: readonly PublicCategory[];
  link: (slug: string) => string;
} & CategoryWidgetStyle) {
  return (
    <section
      className={theme === 'unstyled' ? undefined : 'metovia-category'}
      style={themeStyle(theme)}
    >
      {categories.length ? (
        <CategoryNavigation categories={categories} link={link} />
      ) : (
        <ContentState state="empty" />
      )}
      {branding && (
        <p>
          <a href="https://metovia.de" rel="noopener noreferrer" tabIndex={0}>
            Powered by Metovia
          </a>
        </p>
      )}
    </section>
  );
}
export type CategoryArticleListProps = CategoryWidgetStyle & {
  publicationId: string;
  category: PublicCategory | null;
  articles: readonly PublicArticleCard[];
  layout?: 'grid' | 'list';
  mediaUrls?: Record<string, string>;
  link?: (article: PublicArticleCard) => string | null;
  nextPageUrl?: string | null;
  showImages?: boolean;
  showExcerpt?: boolean;
  showGuestLabel?: boolean;
  state?: 'loading' | 'error' | 'empty' | 'ready';
};
export function CategoryArticleList({
  publicationId,
  category,
  articles,
  theme = {},
  branding = true,
  nextPageUrl,
  state = 'ready',
  ...list
}: CategoryArticleListProps) {
  const valid =
    category !== null &&
    articles.every(
      (a) =>
        a.publicationId === publicationId && a.category?.id === category.id,
    );
  const href = safeWebsiteLink(nextPageUrl);
  return (
    <section
      className={theme === 'unstyled' ? undefined : 'metovia-category'}
      style={themeStyle(theme)}
      aria-label={valid ? category.name : 'Kategorie'}
    >
      <ContentState
        state={state !== 'ready' ? state : valid ? 'ready' : 'error'}
      >
        {category && <h1>{category.name}</h1>}
        <ArticleList articles={articles} {...list} />
        {href && (
          <a href={href} rel="next" tabIndex={0}>
            Weitere Artikel
          </a>
        )}
      </ContentState>
      {branding && (
        <p>
          <a href="https://metovia.de" rel="noopener noreferrer">
            Powered by Metovia
          </a>
        </p>
      )}
    </section>
  );
}
function safeWebsiteLink(value: string | null | undefined) {
  if (!value || /[\\\s<>]/.test(value)) return null;
  return safeLink(value) || /^\/(?!\/)/.test(value) ? value : null;
}
export function ContentState({
  state,
  children,
}: {
  state: 'loading' | 'error' | 'empty' | 'ready';
  children?: ReactNode;
}) {
  return state === 'ready' ? (
    children
  ) : (
    <p role="status">
      {
        {
          loading: 'Inhalte werden geladen …',
          error: 'Inhalte derzeit nicht verfügbar.',
          empty: 'Keine Inhalte verfügbar.',
        }[state]
      }
    </p>
  );
}
