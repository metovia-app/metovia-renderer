import { publicArticleByline, type PublicArticleCard } from './content-api';
import { editionWebsiteLink } from './edition-embed';
import type { PublicAuthorReference } from './authors';

export type AuthorBylineOptions = {
  authorLink?: (author: PublicAuthorReference) => string | null;
  mediaUrls?: Record<string, string>;
  showGuestLabel?: boolean;
};

export function AuthorByline({
  article,
  authorLink,
  mediaUrls,
  showGuestLabel,
}: AuthorBylineOptions & { article: PublicArticleCard }) {
  const profile =
    article.authorProfile?.publicationId === article.publicationId
      ? article.authorProfile
      : undefined;
  if (!profile) return publicArticleByline(article, showGuestLabel);
  const href = editionWebsiteLink(authorLink?.(profile));
  const photo =
    profile.image && editionWebsiteLink(mediaUrls?.[profile.image.id]);
  const suffix = publicArticleByline(
    { ...article, author: '' },
    showGuestLabel,
  );
  return (
    <>
      {photo && (
        <>
          <img
            src={photo}
            alt={profile.image?.alt ?? ''}
            width={32}
            height={32}
            loading="lazy"
          />{' '}
        </>
      )}
      {href ? <a href={href}>{profile.displayName}</a> : profile.displayName}
      {suffix && <> · {suffix}</>}
    </>
  );
}
