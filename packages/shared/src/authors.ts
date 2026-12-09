import { z } from 'zod';

export const safeAuthorWebsite = z
  .url()
  .max(500)
  .refine((value) => {
    const url = new URL(value);
    return (
      /^https?:\/\/[^\s<>\\]+$/u.test(value) && !url.username && !url.password
    );
  });
export const publicAuthorReferenceSchema = z.object({
  id: z.uuid(),
  publicationId: z.uuid(),
  slug: z
    .string()
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
    .max(100),
  displayName: z.string().min(1).max(160),
  image: z
    .object({ id: z.uuid(), alt: z.string(), url: z.string() })
    .optional(),
});
export const publicAuthorSchema = publicAuthorReferenceSchema.extend({
  biography: z.string().max(4000).optional(),
  position: z.string().max(160).optional(),
  organization: z.string().max(160).optional(),
  website: safeAuthorWebsite.optional(),
  links: z
    .array(
      z.object({ label: z.string().min(1).max(80), url: safeAuthorWebsite }),
    )
    .max(10)
    .optional(),
});
export type PublicAuthorReference = z.infer<typeof publicAuthorReferenceSchema>;
export type PublicAuthor = z.infer<typeof publicAuthorSchema>;
