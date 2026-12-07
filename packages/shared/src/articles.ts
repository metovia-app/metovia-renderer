import { z } from 'zod';
import { validEmbedAttributes } from './embeds';

export type ContentNode = {
  type: string;
  text?: string;
  attrs?: Record<string, string | number | number[] | null>;
  marks?: { type: string; attrs?: Record<string, string | null> }[];
  content?: ContentNode[];
};
export const emptyContent: ContentNode = {
  type: 'doc',
  content: [{ type: 'paragraph' }],
};
export function safeLink(value: string) {
  if (value.includes('{{')) return false;
  return /^(https?:\/\/[^\s<>]+|mailto:[^\s<>@]+@[^\s<>@]+|\/help\/knowledge\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(#heading-[0-9]+)?|#heading-[0-9]+)$/i.test(
    value,
  );
}
const uuid = z.uuid();
export function validContent(value: unknown): value is ContentNode {
  if (!value || JSON.stringify(value).length > 200_000) return false;
  let count = 0;
  function visit(input: unknown, parent: string, depth: number): boolean {
    if (
      ++count > 5000 ||
      depth > 20 ||
      !input ||
      typeof input !== 'object' ||
      Array.isArray(input)
    )
      return false;
    const n = input as ContentNode;
    if (
      Object.keys(n).some(
        (k) => !['type', 'text', 'attrs', 'marks', 'content'].includes(k),
      )
    )
      return false;
    const blocks = [
      'paragraph',
      'heading',
      'bulletList',
      'orderedList',
      'blockquote',
      'horizontalRule',
      'mediaImage',
      'embed',
      'infoBox',
      'table',
    ];
    const allowed =
      parent === ''
        ? ['doc']
        : ['paragraph', 'heading'].includes(parent)
          ? ['text', 'hardBreak']
          : ['bulletList', 'orderedList'].includes(parent)
            ? ['listItem']
            : parent === 'table'
              ? ['tableRow']
              : parent === 'tableRow'
                ? ['tableCell', 'tableHeader']
                : ['tableCell', 'tableHeader'].includes(parent)
                  ? blocks.filter((b) => b !== 'table')
                  : blocks;
    if (!allowed.includes(n.type)) return false;
    if (n.type === 'embed')
      return (
        !n.content?.length &&
        !n.text &&
        !n.marks &&
        validEmbedAttributes(n.attrs)
      );
    const attrs = n.attrs ?? {};
    if (typeof attrs !== 'object' || Array.isArray(attrs)) return false;
    const keys =
      n.type === 'heading'
        ? ['level', 'textAlign']
        : n.type === 'paragraph'
          ? ['textAlign']
          : n.type === 'orderedList'
            ? ['start', 'type']
            : n.type === 'mediaImage'
              ? ['mediaId', 'alt', 'caption', 'layout', 'width']
              : n.type === 'infoBox'
                ? ['kind']
                : ['tableCell', 'tableHeader'].includes(n.type)
                  ? ['colspan', 'rowspan', 'colwidth', 'align']
                  : [];
    if (Object.keys(attrs).some((k) => !keys.includes(k))) return false;
    if (n.type === 'heading' && ![1, 2, 3, 4].includes(Number(attrs.level)))
      return false;
    if (
      attrs.textAlign != null &&
      !['left', 'center', 'right'].includes(String(attrs.textAlign))
    )
      return false;
    if (
      n.type === 'infoBox' &&
      attrs.kind != null &&
      !['info', 'warning', 'tip'].includes(String(attrs.kind))
    )
      return false;
    if (
      n.type === 'mediaImage' &&
      ((attrs.layout != null &&
        !['block', 'left', 'right', 'center', 'full'].includes(
          String(attrs.layout),
        )) ||
        (attrs.width != null &&
          (!Number.isInteger(attrs.width) ||
            Number(attrs.width) < 20 ||
            Number(attrs.width) > 100)))
    )
      return false;
    if (['tableCell', 'tableHeader'].includes(n.type)) {
      if (
        attrs.align != null &&
        !['left', 'center', 'right'].includes(String(attrs.align))
      )
        return false;
      for (const key of ['colspan', 'rowspan'])
        if (
          attrs[key] != null &&
          (!Number.isInteger(attrs[key]) ||
            Number(attrs[key]) < 1 ||
            Number(attrs[key]) > (key === 'colspan' ? 12 : 100))
        )
          return false;
      if (
        attrs.colwidth != null &&
        (!Array.isArray(attrs.colwidth) ||
          attrs.colwidth.length !== Number(attrs.colspan ?? 1) ||
          attrs.colwidth.some(
            (w) => !Number.isInteger(w) || w < 40 || w > 1200,
          ))
      )
        return false;
    }
    if (
      n.type === 'orderedList' &&
      attrs.start != null &&
      (!Number.isInteger(attrs.start) ||
        Number(attrs.start) < 1 ||
        Number(attrs.start) > 10000)
    )
      return false;
    if (n.type === 'orderedList' && attrs.type != null) return false;
    if (
      n.type === 'mediaImage' &&
      (!uuid.safeParse(attrs.mediaId).success ||
        typeof attrs.alt !== 'string' ||
        attrs.alt.length > 500 ||
        typeof attrs.caption !== 'string' ||
        attrs.caption.length > 1000)
    )
      return false;
    if (n.type === 'text') {
      if (
        typeof n.text !== 'string' ||
        !n.text.length ||
        n.text.length > 50000 ||
        n.content
      )
        return false;
      if (
        n.marks &&
        (!Array.isArray(n.marks) ||
          n.marks.length > 4 ||
          n.marks.some((m) => {
            if (
              !m ||
              Object.keys(m).some((k) => !['type', 'attrs'].includes(k))
            )
              return true;
            if (
              m.type === 'bold' ||
              m.type === 'italic' ||
              m.type === 'underline'
            )
              return !!m.attrs && Object.keys(m.attrs).length > 0;
            return (
              m.type !== 'link' ||
              !m.attrs ||
              Object.keys(m.attrs).some(
                (k) => !['href', 'target', 'rel', 'class', 'title'].includes(k),
              ) ||
              (m.attrs.title != null &&
                (typeof m.attrs.title !== 'string' ||
                  m.attrs.title.length > 500)) ||
              typeof m.attrs.href !== 'string' ||
              !safeLink(m.attrs.href)
            );
          }))
      )
        return false;
      return true;
    }
    if (n.text !== undefined || n.marks !== undefined) return false;
    if (n.content !== undefined && !Array.isArray(n.content)) return false;
    if (['hardBreak', 'horizontalRule', 'mediaImage'].includes(n.type))
      return n.content === undefined || n.content.length === 0;
    const children = n.content ?? [];
    if (n.type === 'table' && children.length > 100) return false;
    if (
      n.type === 'tableRow' &&
      children.reduce((sum, c) => sum + Number(c.attrs?.colspan ?? 1), 0) > 12
    )
      return false;
    if (!['paragraph', 'heading'].includes(n.type) && children.length === 0)
      return false;
    if (n.type === 'listItem' && children[0]?.type !== 'paragraph')
      return false;
    return children.every((child) => visit(child, n.type, depth + 1));
  }
  return visit(value, '', 0);
}
