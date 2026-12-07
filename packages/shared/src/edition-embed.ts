import { z } from 'zod';

// The same bounded visual contract is used by CMS, SSR and the standalone build.
export const editionThemeSchema = z.strictObject({
  mode: z.enum(['light', 'dark', 'auto']).optional(),
  font: z.enum(['system-ui', 'Georgia', 'Arial']).optional(),
  headingFont: z.enum(['system-ui', 'Georgia', 'Arial']).optional(),
  color: z
    .string()
    .regex(/^#[\da-f]{6}$/i)
    .optional(),
  background: z
    .string()
    .regex(/^#[\da-f]{6}$/i)
    .optional(),
  accent: z
    .string()
    .regex(/^#[\da-f]{6}$/i)
    .optional(),
  width: z.number().int().min(280).max(1600).optional(),
  spacing: z.number().int().min(8).max(64).optional(),
  radius: z.number().int().min(0).max(40).optional(),
  coverRatio: z.enum(['2/3', '3/4', '1/1']).optional(),
});
export const editionOptionsSchema = z.strictObject({
  theme: z
    .union([z.literal('default'), z.literal('unstyled'), editionThemeSchema])
    .default('default'),
  branding: z.boolean().optional(),
  locale: z.enum(['de-DE', 'en-GB', 'en-US']).default('de-DE'),
  layout: z.enum(['grid', 'list']).default('grid'),
  showDescription: z.boolean().default(true),
  showGuestLabel: z.boolean().optional(),
});
export type EditionTheme = z.infer<typeof editionThemeSchema>;
export type EditionOptions = z.infer<typeof editionOptionsSchema>;

// No absolute Content API media URL is used as a browser image source.
export function editionWebsiteLink(
  value: string | null | undefined,
): string | null {
  if (!value || /[\\\s<>]/u.test(value)) return null;
  if (/^\/(?!\/)/u.test(value)) return value;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password
      ? url.href
      : null;
  } catch {
    return null;
  }
}
