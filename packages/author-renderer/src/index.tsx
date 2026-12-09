import type { CSSProperties, ReactNode } from 'react';
import { editionWebsiteLink } from '@metovia/renderer-contracts/content';
import type { PublicArticleCard } from '@metovia/renderer-contracts/content';
import {
  safeAuthorWebsite,
  type PublicAuthor,
} from '@metovia/renderer-contracts/authors';
import { validateAuthorData, type AuthorData } from './headless';
export * from './headless';

export type AuthorTheme = {
  mode?: 'auto' | 'light' | 'dark';
  font?: string;
  color?: string;
  background?: string;
  accent?: string;
};
export type AuthorRendererOptions = {
  publicationId: string;
  theme?: 'default' | 'unstyled' | AuthorTheme;
  branding?: boolean;
  mediaUrls?: Record<string, string>;
  authorLink?: (author: PublicAuthor) => string | null;
  articleLink?: (article: PublicArticleCard) => string | null;
  pageLink?: (cursor: string) => string | null;
};
export type AuthorRendererProps = AuthorData & AuthorRendererOptions;

export function authorMediaUrls(
  data: AuthorData,
  resolve: (id: string) => string,
) {
  const profiles =
    data.view === 'directory'
      ? data.data.data
      : 'displayName' in data.data
        ? [data.data]
        : [];
  return Object.fromEntries(
    profiles.flatMap(({ image }) =>
      image ? [[image.id, resolve(image.id)]] : [],
    ),
  );
}

export function AuthorState({
  state,
}: {
  state: 'loading' | 'empty' | 'error';
}) {
  const text = {
    loading: 'Inhalte werden geladen.',
    empty: 'Keine Inhalte verfügbar.',
    error: 'Inhalte konnten nicht geladen werden.',
  }[state];
  return (
    <p
      role={state === 'error' ? 'alert' : 'status'}
      aria-busy={state === 'loading' || undefined}
    >
      {text}
    </p>
  );
}

function linked(href: string | null | undefined, children: ReactNode) {
  const url = editionWebsiteLink(href);
  return url ? <a href={url}>{children}</a> : children;
}

function Profile({
  author,
  options,
  full,
  listed,
}: {
  author: PublicAuthor;
  options: AuthorRendererOptions;
  full?: boolean;
  listed?: boolean;
}) {
  const Heading = full || listed ? 'h2' : 'h3';
  const image =
    author.image && editionWebsiteLink(options.mediaUrls?.[author.image.id]);
  return (
    <article aria-label={author.displayName}>
      {image && (
        <img
          src={image}
          alt={author.image?.alt ?? ''}
          width={96}
          height={96}
          loading="lazy"
        />
      )}
      <Heading>
        {linked(full ? null : options.authorLink?.(author), author.displayName)}
      </Heading>
      {(author.position || author.organization) && (
        <p>
          {[author.position, author.organization].filter(Boolean).join(' · ')}
        </p>
      )}
      {full && author.biography && (
        <p className="metovia-author-biography">{author.biography}</p>
      )}
      {full && (author.website || author.links?.length) ? (
        <ul aria-label="Externe Links">
          {author.website &&
            safeAuthorWebsite.safeParse(author.website).success && (
              <li>
                <a href={author.website}>Website</a>
              </li>
            )}
          {author.links?.map(
            ({ label, url }, index) =>
              safeAuthorWebsite.safeParse(url).success && (
                <li key={index}>
                  <a href={url}>{label}</a>
                </li>
              ),
          )}
        </ul>
      ) : null}
    </article>
  );
}

export function AuthorRenderer(props: AuthorRendererProps) {
  let content: AuthorData;
  try {
    content = validateAuthorData(props, props.publicationId);
  } catch {
    return <AuthorState state="error" />;
  }
  const theme = typeof props.theme === 'object' ? props.theme : {};
  const styled = props.theme !== 'unstyled';
  const style = styled
    ? ({
        '--metovia-font': theme.font,
        '--metovia-color': theme.color,
        '--metovia-bg': theme.background,
        '--metovia-accent': theme.accent,
        colorScheme:
          theme.mode === undefined || theme.mode === 'auto'
            ? 'light dark'
            : theme.mode,
      } as CSSProperties)
    : undefined;
  const cursor = 'page' in content.data ? content.data.page.nextCursor : null;
  const more = cursor && editionWebsiteLink(props.pageLink?.(cursor));
  return (
    <section
      aria-label={
        content.view === 'articles'
          ? 'Veröffentlichte Artikel'
          : 'Autorinnen und Autoren'
      }
      className={styled ? 'metovia-author' : undefined}
      style={style}
    >
      {content.view === 'directory' ? (
        content.data.data.length ? (
          <ul>
            {content.data.data.map((author) => (
              <li key={author.id}>
                <Profile author={author} options={props} listed />
              </li>
            ))}
          </ul>
        ) : (
          <AuthorState state="empty" />
        )
      ) : content.view === 'articles' ? (
        content.data.data.length ? (
          <ul>
            {content.data.data.map((article) => (
              <li key={article.id}>
                <h2>{linked(props.articleLink?.(article), article.title)}</h2>
                {article.excerpt && <p>{article.excerpt}</p>}
              </li>
            ))}
          </ul>
        ) : (
          <AuthorState state="empty" />
        )
      ) : (
        <Profile
          author={content.data}
          options={props}
          full={content.view === 'profile'}
        />
      )}
      {more && (
        <a href={more}>
          Weitere {content.view === 'articles' ? 'Artikel' : 'Autorenprofile'}
        </a>
      )}
      {props.branding !== false && (
        <footer>
          <a href="https://metovia.de">Powered by Metovia</a>
        </footer>
      )}
    </section>
  );
}
