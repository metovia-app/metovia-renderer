import { z } from 'zod';
import { validContent, type ContentNode } from './articles';
import { publicAuthorReferenceSchema } from './authors';

export const publicIdSchema = z.uuid();

export const publicCoverSchema = z.object({
  id: z.uuid(),
  url: z.string(),
  alt: z.string(),
  caption: z.string().optional(),
  copyright: z.string().optional(),
});
export const publicArticleCardSchema = z.object({
  id: z.uuid(),
  publicationId: z.uuid(),
  title: z.string(),
  slug: z.string(),
  excerpt: z.string(),
  publishedAt: z.iso.datetime({ offset: true }),
  status: z.literal('published'),
  canonicalUrl: z.url().nullable(),
  cover: publicCoverSchema.nullable(),
  category: z
    .object({ id: z.uuid(), name: z.string(), slug: z.string() })
    .nullable(),
  author: z.string(),
  authorProfile: publicAuthorReferenceSchema.optional(),
  isGuest: z
    .literal(true)
    .optional()
    .describe('Present for a released guest article.'),
  authorOrganization: z
    .string()
    .min(1)
    .optional()
    .describe(
      'Published guest author organization or institution, if provided.',
    ),
});
export function publicArticleByline(
  article: Pick<PublicArticleCard, 'author' | 'isGuest' | 'authorOrganization'>,
  showGuestLabel = true,
): string {
  return [
    article.author,
    article.isGuest ? article.authorOrganization : undefined,
    article.isGuest && showGuestLabel ? 'Gastbeitrag' : undefined,
  ]
    .filter(Boolean)
    .join(' · ');
}
export const publicCategorySchema = z.object({
  id: z.uuid(),
  name: z.string(),
  slug: z.string(),
  articleCount: z.number().int().positive(),
});
export const publicMediaSchema = z.object({
  id: z.uuid(),
  publicationId: z.uuid(),
  url: z.string(),
  alt: z.string(),
  caption: z.string(),
  copyright: z.string(),
  mimeType: z.literal('image/webp'),
  size: z.number().int().nonnegative().max(10485760),
});
export const publicArticleDetailSchema = publicArticleCardSchema.extend({
  schemaVersion: z.literal(1),
  content: z.custom<ContentNode>(validContent),
  media: z.array(publicMediaSchema),
  seo: z.object({
    title: z.string(),
    description: z.string(),
    canonicalUrl: z.url().nullable(),
    image: publicCoverSchema.nullable(),
  }),
});

export const publicArticlePageSchema = z.object({
  data: z.array(publicArticleCardSchema).max(100),
  page: z.object({ nextCursor: z.string().nullable() }),
});

export const publicEditionCardSchema = z.object({
  id: z.uuid(),
  publicationId: z.uuid(),
  slug: z.string(),
  title: z.string(),
  subtitle: z.string(),
  description: z.string(),
  issueNumber: z.number().int().positive(),
  year: z.number().int().min(1900).max(2200),
  publishedAt: z.iso.datetime({ offset: true }),
  status: z.literal('published'),
  canonicalUrl: z.url().nullable(),
  cover: publicCoverSchema.nullable(),
  articleCount: z.number().int().nonnegative(),
});
export const publicEditionArticleSchema = publicArticleCardSchema.extend({
  position: z.number().int().nonnegative(),
});
export const publicEditionArticlesPageSchema = z.object({
  data: z.array(publicEditionArticleSchema).max(100),
  page: z.object({ nextCursor: z.string().nullable() }),
});
export const publicEditionPageSchema = z.object({
  data: z.array(publicEditionCardSchema).max(100),
  page: z.object({ nextCursor: z.string().nullable() }),
});
export const publicEditionSchema = publicEditionCardSchema.extend({
  articles: publicEditionArticlesPageSchema,
});

export type PublicArticleCard = z.infer<typeof publicArticleCardSchema>;
export type PublicArticle = z.infer<typeof publicArticleDetailSchema>;
export type PublicCategory = z.infer<typeof publicCategorySchema>;
export type PublicMedia = z.infer<typeof publicMediaSchema>;

export type PublicEditionCard = z.infer<typeof publicEditionCardSchema>;
export type PublicEdition = z.infer<typeof publicEditionSchema>;
export type PublicEditionArticle = z.infer<typeof publicEditionArticleSchema>;
export const publicCategoriesResponseSchema = z.object({
  data: z.array(publicCategorySchema).max(1000),
});
