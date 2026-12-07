import { z } from 'zod';

import { safeLink, validContent, type ContentNode } from './articles';

export const placeholderKeySchema = z
  .string()
  .max(120)
  .regex(/^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)*$/);
export function placeholderUrl(value: string) {
  if (
    !safeLink(value) ||
    !/^(https?:\/\/|mailto:)/i.test(value) ||
    /[{}\\]/.test(value) ||
    [...value].some(
      (char) => char.charCodeAt(0) <= 32 || char.charCodeAt(0) === 127,
    )
  )
    return false;
  try {
    const url = new URL(value);
    if (
      url.protocol !== 'mailto:' &&
      !/^https?:\/\/(?:\[[a-f0-9:.]+\]|[a-z0-9.-]+)(?::[0-9]{1,5})?(?:[/?#]|$)/i.test(
        value,
      )
    )
      return false;
    return url.protocol === 'mailto:'
      ? !!url.pathname
      : !!url.hostname && !url.username && !url.password;
  } catch {
    return false;
  }
}
export type PlaceholderToken = {
  from: number;
  to: number;
  key: string;
  escaped: boolean;
  valid: boolean;
};
/** Offsets are UTF-16, matching text inputs and ProseMirror. A single backslash escapes an opening token. */
export function scanPlaceholderText(text: string): PlaceholderToken[] {
  const result: PlaceholderToken[] = [];
  let cursor = 0;
  while (cursor < text.length) {
    const from = text.indexOf('{{', cursor);
    if (from < 0) break;
    const end = text.indexOf('}}', from + 2);
    if (end < 0) {
      result.push({
        from,
        to: text.length,
        key: text.slice(from + 2),
        escaped: from > 0 && text[from - 1] === '\\',
        valid: false,
      });
      break;
    }
    const key = text.slice(from + 2, end);
    result.push({
      from,
      to: end + 2,
      key,
      escaped: from > 0 && text[from - 1] === '\\',
      valid: placeholderKeySchema.safeParse(key).success,
    });
    if (result.length > 10000)
      throw new Error('Zu viele Platzhalter im Inhalt.');
    cursor = end + 2;
  }
  return result;
}
export function placeholderTextRuns(node: ContentNode): string[] {
  const runs: string[] = [];
  let run = '';
  for (const child of node.content ?? []) {
    if (child.type === 'text') run += child.text ?? '';
    else {
      if (run) runs.push(run);
      run = '';
      runs.push(...placeholderTextRuns(child));
    }
  }
  if (run) runs.push(run);
  return runs;
}
function noTokens(text: string) {
  return !text.includes('{{');
}
export function validPlaceholderRichText(value: unknown): value is ContentNode {
  if (
    !validContent(value) ||
    JSON.stringify(value).length > 20000 ||
    value.content?.length !== 1 ||
    value.content[0]?.type !== 'paragraph'
  )
    return false;
  const paragraph = value.content[0];
  return (
    !(paragraph.attrs && Object.keys(paragraph.attrs).length) &&
    (paragraph.content ?? []).length <= 500 &&
    (paragraph.content ?? []).every(
      (n) =>
        ['text', 'hardBreak'].includes(n.type) &&
        (n.marks ?? []).every(
          (m) => m.type !== 'link' || placeholderUrl(String(m.attrs?.href)),
        ),
    ) &&
    placeholderTextRuns(value).every(noTokens) &&
    !(paragraph.content ?? []).some((n) =>
      n.marks?.some((m) =>
        Object.values(m.attrs ?? {}).some(
          (v) => typeof v === 'string' && !noTokens(v),
        ),
      ),
    )
  );
}
export const placeholderValueSchema = z.discriminatedUnion('type', [
  z.strictObject({
    type: z.literal('text'),
    text: z
      .string()
      .max(10000)
      .refine(noTokens, 'Werte dürfen keine Platzhalter enthalten.'),
  }),
  z.strictObject({
    type: z.literal('rich_text'),
    content: z.custom<ContentNode>(
      validPlaceholderRichText,
      'Nur Inline-Text mit Fett, Kursiv, Unterstrichen und sicheren Links ist erlaubt.',
    ),
  }),
  z.strictObject({
    type: z.literal('link'),
    href: z
      .string()
      .max(2000)
      .refine(
        placeholderUrl,
        'Bitte eine gültige HTTP-, HTTPS- oder Mailto-Adresse angeben.',
      ),
    label: z.string().max(1000).refine(noTokens).nullable(),
  }),
]);
export type PlaceholderValue = z.infer<typeof placeholderValueSchema>;

// Rendering accepts only the values needed for a resolved snapshot.
export type PlaceholderSnapshot = {
  epoch: number;
  items: { key: string; aliases: string[]; value: PlaceholderValue }[];
};
export const emptyPlaceholderSnapshot: PlaceholderSnapshot = {
  epoch: 0,
  items: [],
};

export type PlaceholderDiagnostic = { key: string; message: string };
export class PlaceholderResolutionError extends Error {}
export function createPlaceholderResolver(
  snapshot: PlaceholderSnapshot,
  strict = false,
) {
  // Most labels contain no tokens. Build the catalogue only when a valid token
  // needs a lookup, and keep diagnostics/output budgets local to this resolver.
  let values: Map<string, PlaceholderValue> | undefined;
  const diagnostics: PlaceholderDiagnostic[] = [];
  let outputSize = 0;
  function account(size: number) {
    outputSize += size;
    if (outputSize > 2_000_000)
      throw new PlaceholderResolutionError(
        'Die aufgelösten Inhalte sind zu groß.',
      );
  }
  function value(token: PlaceholderToken) {
    if (token.valid && !values) {
      values = new Map();
      for (const item of snapshot.items)
        for (const key of [item.key, ...item.aliases])
          values.set(key, item.value);
    }
    const found = token.valid ? values?.get(token.key) : undefined;
    if (!found) {
      const message = `Platzhalter „${token.key.slice(0, 120)}“ ist nicht verfügbar oder ungültig.`;
      diagnostics.push({ key: token.key, message });
      if (strict) throw new PlaceholderResolutionError(message);
    }
    return found;
  }
  function plainValue(v: PlaceholderValue): string {
    if (v.type === 'text') return v.text;
    if (v.type === 'link') return v.label || v.href;
    return (v.content.content?.[0]?.content ?? [])
      .map((n) => (n.type === 'hardBreak' ? '\n' : (n.text ?? '')))
      .join('');
  }
  function text(input: string) {
    let out = '',
      cursor = 0;
    const append = (chunk: string) => {
      account(chunk.length);
      out += chunk;
    };
    for (const token of scanPlaceholderText(input)) {
      append(
        input.slice(
          cursor,
          token.escaped && !strict ? token.from - 1 : token.from,
        ),
      );
      if (token.escaped) append(input.slice(token.from, token.to));
      else {
        const v = value(token);
        if (v) append(plainValue(v));
      }
      cursor = token.to;
    }
    append(input.slice(cursor));
    return out;
  }
  function inline(nodes: ContentNode[]) {
    const input = nodes.map((n) => n.text ?? '').join('');
    const spans = scanPlaceholderText(input);
    if (!spans.length) {
      account(input.length);
      return nodes;
    }
    const out: ContentNode[] = [];
    const slice = (from: number, to: number) => {
      let pos = 0;
      for (const node of nodes) {
        const size = node.text?.length ?? 0;
        const content = (node.text ?? '').slice(
          Math.max(0, from - pos),
          Math.max(0, Math.min(size, to - pos)),
        );
        if (content) {
          account(content.length);
          out.push({ ...node, text: content });
        }
        pos += size;
      }
    };
    let cursor = 0;
    for (const token of spans) {
      slice(cursor, token.escaped && !strict ? token.from - 1 : token.from);
      if (token.escaped) slice(token.from, token.to);
      else {
        const v = value(token);
        let pos = 0;
        let marks: ContentNode['marks'];
        for (const n of nodes) {
          if (token.from < pos + (n.text?.length ?? 0)) {
            marks = n.marks;
            break;
          }
          pos += n.text?.length ?? 0;
        }
        if (v) {
          const inserted: ContentNode[] =
            v.type === 'rich_text'
              ? structuredClone(v.content.content?.[0]?.content ?? [])
              : [
                  {
                    type: 'text',
                    text: plainValue(v),
                    ...(v.type === 'link'
                      ? { marks: [{ type: 'link', attrs: { href: v.href } }] }
                      : {}),
                  },
                ];
          for (const n of inserted) {
            if (n.type === 'text' && !n.text) continue;
            account(n.text?.length ?? 0);
            const own = n.marks ?? [];
            const combined = [
              ...(marks ?? []).filter(
                (m) => !own.some((o) => o.type === m.type),
              ),
              ...own,
            ];
            out.push({
              ...n,
              ...(n.type === 'text' && combined.length
                ? { marks: combined }
                : {}),
            });
          }
        }
      }
      cursor = token.to;
    }
    slice(cursor, input.length);
    return out;
  }
  function content(input: ContentNode): ContentNode {
    function visit(n: ContentNode): ContentNode {
      if (!n.content) return { ...n };
      const children: ContentNode[] = [];
      let run: ContentNode[] = [];
      const flush = () => {
        children.push(...inline(run));
        run = [];
      };
      for (const child of n.content) {
        if (child.type === 'text') run.push(child);
        else {
          flush();
          children.push(visit(child));
        }
      }
      flush();
      return { ...n, content: children };
    }
    const result = visit(input);
    if (!validContent(result))
      throw new PlaceholderResolutionError(
        'Der aufgelöste Artikel überschreitet die erlaubten Inhaltsgrenzen.',
      );
    return result;
  }
  return { text, content, diagnostics };
}
