import { z } from 'zod';
import { publicAuthorSchema } from '@metovia/renderer-contracts/authors';
import { publicArticleCardSchema } from '@metovia/renderer-contracts/content';

export type {
  PublicAuthor,
  PublicAuthorReference,
} from '@metovia/renderer-contracts/authors';
const page = z.object({ nextCursor: z.string().nullable() });
export const authorDataSchema = z.discriminatedUnion('view', [
  z.object({ view: z.enum(['compact', 'profile']), data: publicAuthorSchema }),
  z.object({
    view: z.literal('directory'),
    data: z.object({ data: z.array(publicAuthorSchema).max(100), page }),
  }),
  z.object({
    view: z.literal('articles'),
    data: z.object({ data: z.array(publicArticleCardSchema).max(100), page }),
  }),
]);
export type AuthorData = z.infer<typeof authorDataSchema>;

export function validateAuthorData(
  input: unknown,
  publicationId: string,
): AuthorData {
  z.uuid().parse(publicationId);
  const parsed = authorDataSchema.parse(input);
  const items =
    parsed.view === 'compact' || parsed.view === 'profile'
      ? [parsed.data]
      : 'page' in parsed.data
        ? parsed.data.data
        : [];
  if (items.some((item) => item.publicationId !== publicationId))
    throw new Error('invalid_publication');
  return parsed;
}
