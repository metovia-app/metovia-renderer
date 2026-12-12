import type {
  CSSProperties,
  MouseEvent as ReactMouseEvent,
  ReactNode,
} from 'react';
import {
  editionOptionsSchema,
  editionWebsiteLink,
  publicEditionPageSchema,
  publicEditionSchema,
  publicIdSchema,
  type EditionOptions,
  type EditionTheme,
  type PublicEditionCard,
  type PublicEditionArticle,
  type PublicEdition,
} from '@metovia/renderer-contracts/content';
import { z } from 'zod';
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
export type {
  EditionOptions,
  EditionTheme,
  PublicEditionCard,
  PublicEditionArticle,
  PublicEdition,
};
export type { EditionConfig, EditionInstance, EditionEvent } from './types';
export type EditionPage = z.infer<typeof publicEditionPageSchema>;
export type EditionData =
  { view: 'list'; data: EditionPage } | { view: 'detail'; data: PublicEdition };
export type EditionNavigation = { view: 'list' | 'detail'; cursor: string };
export type EditionLinkEvent<T> = {
  resource: T;
  event: ReactMouseEvent<HTMLAnchorElement>;
};
export type EditionRendererProps = EditionData &
  Partial<EditionOptions> & {
    publicationId: string;
    mediaUrls?: Record<string, string>;
    editionLink?: (edition: PublicEditionCard) => string | null;
    articleLink?: (article: PublicEditionArticle) => string | null;
    authorLink?: AuthorBylineOptions['authorLink'];
    pageLink?: (page: EditionNavigation) => string | null;
    onPageChange?: (page: EditionNavigation) => void;
    onArticleClick?: (event: EditionLinkEvent<PublicEditionArticle>) => void;
    onEditionClick?: (event: EditionLinkEvent<PublicEditionCard>) => void;
    analytics?: RendererAnalytics;
  };
export function validateEditionData(input: {
  view: string;
  data: unknown;
  publicationId: string;
}): EditionData {
  publicIdSchema.parse(input.publicationId);
  const scoped = (item: PublicEditionCard | PublicEditionArticle) =>
    item.publicationId === input.publicationId;
  if (input.view === 'list') {
    const data = publicEditionPageSchema
      .refine((p) => p.data.every(scoped))
      .parse(input.data);
    return { view: 'list', data };
  }
  if (input.view !== 'detail') throw new Error('invalid_configuration');
  const data = publicEditionSchema
    .refine((e) => scoped(e) && e.articles.data.every(scoped))
    .parse(input.data);
  return { view: 'detail', data };
}
export function editionMediaUrls(
  data: EditionData,
  resolve: (id: string) => string,
): Record<string, string> {
  const covers =
    data.view === 'list'
      ? data.data.data.map((e) => e.cover)
      : [
          data.data.cover,
          ...data.data.articles.data.flatMap((a) => [
            a.cover,
            a.authorProfile?.image ?? null,
          ]),
        ];
  return Object.fromEntries(
    [...new Set(covers.flatMap((c) => (c ? [c.id] : [])))].map((id) => [
      id,
      resolve(id),
    ]),
  );
}
function styles(theme: EditionOptions['theme']): CSSProperties | undefined {
  if (theme === 'unstyled') return undefined;
  const t = theme === 'default' ? {} : theme;
  return {
    '--metovia-font': t.font,
    '--metovia-heading-font': t.headingFont,
    '--metovia-color': t.color,
    '--metovia-bg': t.background,
    '--metovia-accent': t.accent,
    '--metovia-width': t.width ? `${t.width}px` : undefined,
    '--metovia-spacing': t.spacing ? `${t.spacing}px` : undefined,
    '--metovia-radius': t.radius === undefined ? undefined : `${t.radius}px`,
    '--metovia-cover-ratio': t.coverRatio,
    colorScheme:
      t.mode === undefined || t.mode === 'auto' ? 'light dark' : t.mode,
  } as CSSProperties;
}
export function EditionState({
  state,
}: {
  state: 'loading' | 'empty' | 'error';
}) {
  return (
    <p role={state === 'error' ? 'alert' : 'status'}>
      {
        {
          loading: 'Ausgaben werden geladen …',
          empty: 'Keine Ausgaben verfügbar.',
          error: 'Ausgaben derzeit nicht verfügbar.',
        }[state]
      }
    </p>
  );
}
export function EditionRenderer(props: EditionRendererProps) {
  const content = validateEditionData(props);
  const tracked =
    content.view === 'detail' &&
    matchesAnalytics(
      props.analytics,
      'edition',
      content.data.id,
      props.publicationId,
    );
  const options = editionOptionsSchema.parse({
    theme: props.theme,
    branding: props.branding,
    locale: props.locale,
    layout: props.layout,
    showDescription: props.showDescription,
    showGuestLabel: props.showGuestLabel,
  });
  const unstyled = options.theme === 'unstyled';
  const date = (value: string) =>
    new Intl.DateTimeFormat(options.locale, {
      dateStyle: 'long',
      timeZone: 'Europe/Berlin',
    }).format(new Date(value));
  const image = (cover: PublicEditionCard['cover'], detail = false) => {
    const url = cover && editionWebsiteLink(props.mediaUrls?.[cover.id]);
    return cover && url ? (
      <figure data-metovia-block={detail && tracked ? 'cover' : undefined}>
        <img
          src={url}
          alt={cover.alt}
          loading={detail ? 'eager' : 'lazy'}
          decoding="async"
        />
        <figcaption>
          {[cover.caption, cover.copyright].filter(Boolean).join(' · ')}
        </figcaption>
      </figure>
    ) : (
      <div
        className="metovia-edition-cover-fallback"
        role="img"
        aria-label="Kein Cover verfügbar"
      >
        Ausgabe
      </div>
    );
  };
  const link = (
    href: string | null,
    title: ReactNode,
    click?: (event: ReactMouseEvent<HTMLAnchorElement>) => void,
    analyticsArticle?: string,
  ) =>
    href ? (
      <a
        href={href}
        onClick={click}
        data-metovia-open-article={analyticsArticle}
      >
        {title}
      </a>
    ) : (
      title
    );
  const page =
    content.view === 'list' ? content.data.page : content.data.articles.page;
  const navigation: EditionNavigation | null = page.nextCursor
    ? { view: content.view, cursor: page.nextCursor }
    : null;
  const pageHref =
    navigation && editionWebsiteLink(props.pageLink?.(navigation));
  return (
    <section
      className={unstyled ? undefined : 'metovia-edition'}
      style={styles(options.theme)}
      aria-label={content.view === 'list' ? 'Ausgaben' : content.data.title}
    >
      {content.view === 'list' ? (
        content.data.data.length ? (
          <ul className="metovia-edition-list" data-layout={options.layout}>
            {content.data.data.map((e) => (
              <li key={e.id}>
                {image(e.cover)}
                <div>
                  <p className="metovia-edition-label">
                    Ausgabe {e.issueNumber} / {e.year}
                  </p>
                  <h2>
                    {link(
                      editionWebsiteLink(
                        props.editionLink
                          ? props.editionLink(e)
                          : e.canonicalUrl,
                      ),
                      e.title,
                      props.onEditionClick
                        ? (event) =>
                            props.onEditionClick?.({ resource: e, event })
                        : undefined,
                    )}
                  </h2>
                  {e.subtitle && <p>{e.subtitle}</p>}
                  <time dateTime={e.publishedAt}>{date(e.publishedAt)}</time>
                  {options.showDescription && e.description && (
                    <p>{e.description}</p>
                  )}
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <EditionState state="empty" />
        )
      ) : (
        <>
          <header className="metovia-edition-header">
            {image(content.data.cover, true)}
            <div>
              <p className="metovia-edition-label">
                Ausgabe {content.data.issueNumber} / {content.data.year}
              </p>
              <h1>{content.data.title}</h1>
              {content.data.subtitle && <p>{content.data.subtitle}</p>}
              <time dateTime={content.data.publishedAt}>
                {date(content.data.publishedAt)}
              </time>
              {options.showDescription && <p>{content.data.description}</p>}
            </div>
          </header>
          <nav aria-label="Inhaltsverzeichnis">
            <h2 data-metovia-block={tracked ? 'contents' : undefined}>
              In dieser Ausgabe
            </h2>
            {content.data.articles.data.length ? (
              <ol className="metovia-edition-toc">
                {content.data.articles.data.map((a) => (
                  <li
                    key={a.id}
                    value={a.position + 1}
                    data-metovia-block={tracked ? 'item:' + a.id : undefined}
                  >
                    {a.cover &&
                      editionWebsiteLink(props.mediaUrls?.[a.cover.id]) &&
                      image(a.cover)}
                    <div>
                      <h3>
                        {link(
                          editionWebsiteLink(
                            props.articleLink
                              ? props.articleLink(a)
                              : a.canonicalUrl,
                          ),
                          a.title,
                          props.onArticleClick
                            ? (event) =>
                                props.onArticleClick?.({ resource: a, event })
                            : undefined,
                          tracked ? a.id : undefined,
                        )}
                      </h3>
                      {(a.author || a.authorProfile) && (
                        <p>
                          <AuthorByline
                            article={a}
                            authorLink={props.authorLink}
                            mediaUrls={props.mediaUrls}
                            showGuestLabel={options.showGuestLabel}
                          />
                        </p>
                      )}
                      {a.excerpt && <p>{a.excerpt}</p>}
                    </div>
                  </li>
                ))}
              </ol>
            ) : (
              <p role="status">Keine Artikel verfügbar.</p>
            )}
          </nav>
        </>
      )}
      {navigation && (
        <nav aria-label="Weitere Inhalte">
          {pageHref ? (
            <a
              href={pageHref}
              data-metovia-navigate={tracked ? 'contents' : undefined}
            >
              Weitere {content.view === 'list' ? 'Ausgaben' : 'Artikel'}
            </a>
          ) : props.onPageChange ? (
            <button
              type="button"
              data-metovia-navigate={tracked ? 'contents' : undefined}
              onClick={() => props.onPageChange?.(navigation)}
            >
              Weitere {content.view === 'list' ? 'Ausgaben' : 'Artikel'}
            </button>
          ) : (
            <p>Weitere Inhalte sind über die nächste API-Seite verfügbar.</p>
          )}
        </nav>
      )}
      {tracked && props.analytics && (
        <AnalyticsMount controller={props.analytics} />
      )}
      {(options.branding ?? !unstyled) && (
        <footer>
          <a href="https://metovia.de" rel="noopener noreferrer">
            Powered by Metovia
          </a>
        </footer>
      )}
    </section>
  );
}
