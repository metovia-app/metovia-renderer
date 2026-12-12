/* Rendering is allowlisted React output, never arbitrary stored HTML. */
import {
  Fragment,
  cloneElement,
  isValidElement,
  type ReactNode,
  type CSSProperties,
} from 'react';
import {
  createPlaceholderResolver,
  placeholderTextRuns,
  scanPlaceholderText,
  safeLink,
  type ContentNode,
  emptyPlaceholderSnapshot,
  type PlaceholderSnapshot,
} from '@metovia/renderer-contracts/content';
import { ExternalEmbed } from './external-embed';
import { validEmbedAttributes } from '@metovia/renderer-contracts/content';
export type BlockComponent = React.ComponentType<{
  node: ContentNode;
  children: ReactNode;
}>;
export function ArticleContentView({
  content: source,
  snapshot = emptyPlaceholderSnapshot,
  mediaUrl,
  components = {},
  embedOptions,
  headingOffset = 0,
  analyticsBlocks = false,
}: {
  content: ContentNode;
  snapshot?: PlaceholderSnapshot;
  mediaUrl?: (id: string) => string | null;
  components?: Record<string, BlockComponent>;
  embedOptions?: Omit<React.ComponentProps<typeof ExternalEmbed>, 'value'>;
  /** Use 1 when the host supplies the page title as h1. */
  headingOffset?: 0 | 1;
  analyticsBlocks?: boolean;
}) {
  function MediaImage({
    mediaId,
    ...props
  }: React.ComponentProps<'img'> & { mediaId: string }) {
    const url = mediaUrl?.(mediaId);
    return url ? (
      <img {...props} src={url} />
    ) : (
      <span role="img" aria-label={props.alt}>
        Bild nicht verfügbar
      </span>
    );
  }
  let content: ContentNode;
  try {
    content = snapshot.items.length
      ? createPlaceholderResolver(snapshot).content(source)
      : source;
  } catch {
    return (
      <p role="status">
        Der Inhalt überschreitet die erlaubten Darstellungsgrenzen.
      </p>
    );
  }
  let heading = 0;
  const locations = new WeakMap<ContentNode, string>();
  function pair(original: ContentNode, resolved: ContentNode) {
    if (['paragraph', 'heading'].includes(original.type)) {
      const keys = placeholderTextRuns(original).flatMap((run) =>
        scanPlaceholderText(run)
          .filter((t) => t.valid && !t.escaped)
          .map((t) => t.key),
      );
      if (keys.length) locations.set(resolved, keys.join(' '));
      return;
    }
    original.content?.forEach((child, i) => {
      const target = resolved.content?.[i];
      if (target) pair(child, target);
    });
  }
  pair(source, content);
  function render(n: ContentNode, key: number): ReactNode {
    const children = Array.isArray(n.content)
      ? n.content.map(render)
      : undefined;
    const Custom = Object.hasOwn(components, n.type)
      ? components[n.type]
      : undefined;
    if (Custom)
      return (
        <Custom key={key} node={n}>
          {children}
        </Custom>
      );
    const align = ['left', 'center', 'right'].includes(
      String(n.attrs?.textAlign),
    )
      ? (n.attrs?.textAlign as CSSProperties['textAlign'])
      : undefined;
    if (n.type === 'text') {
      let text: ReactNode = n.text;
      for (const [i, mark] of (n.marks ?? []).entries()) {
        if (mark.type === 'bold') text = <strong key={i}>{text}</strong>;
        if (mark.type === 'italic') text = <em key={i}>{text}</em>;
        if (mark.type === 'underline') text = <u key={i}>{text}</u>;
        if (
          mark.type === 'link' &&
          typeof mark.attrs?.href === 'string' &&
          safeArticleLink(mark.attrs.href)
        )
          text = (
            <a
              key={i}
              href={mark.attrs.href}
              rel="nofollow noopener noreferrer"
            >
              {text}
            </a>
          );
      }
      return <Fragment key={key}>{text}</Fragment>;
    }
    switch (n.type) {
      case 'embed':
        return validEmbedAttributes(n.attrs) ? (
          <ExternalEmbed key={key} value={n.attrs} {...embedOptions} />
        ) : (
          <p key={key}>Externer Inhalt nicht verfügbar.</p>
        );
      case 'doc':
        return <Fragment key={key}>{children}</Fragment>;
      case 'paragraph':
        return (
          <p
            key={key}
            style={{ textAlign: align }}
            data-placeholder-location={locations.get(n)}
          >
            {children?.length ? children : <br />}
          </p>
        );
      case 'heading': {
        const level = Number(n.attrs?.level);
        const headingLevel = [1, 2, 3, 4].includes(level) ? level : 4;
        const Tag = `h${headingLevel + headingOffset}` as
          'h1' | 'h2' | 'h3' | 'h4' | 'h5';
        return (
          <Tag
            key={key}
            id={`heading-${++heading}`}
            data-placeholder-location={locations.get(n)}
            style={{ textAlign: align }}
          >
            {children}
          </Tag>
        );
      }
      case 'bulletList':
        return <ul key={key}>{children}</ul>;
      case 'orderedList':
        return (
          <ol key={key} start={Number(n.attrs?.start) || 1}>
            {children}
          </ol>
        );
      case 'listItem':
        return <li key={key}>{children}</li>;
      case 'blockquote':
        return <blockquote key={key}>{children}</blockquote>;
      case 'infoBox':
        return (
          <aside
            key={key}
            className="information-box"
            data-kind={
              ['info', 'warning', 'tip'].includes(String(n.attrs?.kind))
                ? String(n.attrs?.kind)
                : 'info'
            }
          >
            {children}
          </aside>
        );
      case 'horizontalRule':
        return <hr key={key} />;
      case 'hardBreak':
        return <br key={key} />;
      case 'table':
        return (
          <div
            className="article-table-scroll"
            key={key}
            role="region"
            aria-label="Tabelle im Artikel"
            tabIndex={0}
          >
            <table>
              <tbody>{children}</tbody>
            </table>
          </div>
        );
      case 'tableRow':
        return <tr key={key}>{children}</tr>;
      case 'tableCell':
      case 'tableHeader': {
        const Cell = n.type === 'tableHeader' ? 'th' : 'td';
        const widths = n.attrs?.colwidth;
        const width =
          Array.isArray(widths) &&
          widths.length > 0 &&
          widths.every(
            (value) => Number.isInteger(value) && value >= 40 && value <= 1200,
          )
            ? widths.reduce((sum, value) => sum + value, 0)
            : undefined;
        return (
          <Cell
            key={key}
            colSpan={Math.min(12, Math.max(1, Number(n.attrs?.colspan) || 1))}
            rowSpan={Math.min(100, Math.max(1, Number(n.attrs?.rowspan) || 1))}
            style={{
              width,
              textAlign: ['left', 'center', 'right'].includes(
                String(n.attrs?.align),
              )
                ? (n.attrs?.align as CSSProperties['textAlign'])
                : undefined,
            }}
          >
            {children}
          </Cell>
        );
      }
      case 'mediaImage':
        return (
          <figure
            key={key}
            data-layout={
              ['block', 'left', 'right', 'center', 'full'].includes(
                String(n.attrs?.layout),
              )
                ? String(n.attrs?.layout)
                : 'block'
            }
            style={
              {
                '--media-width': `${Math.min(100, Math.max(20, Number(n.attrs?.width) || 100))}%`,
              } as CSSProperties
            }
          >
            {/* Each app authorizes this same-origin media route. */}
            <MediaImage
              mediaId={String(n.attrs?.mediaId)}
              alt={String(n.attrs?.alt ?? '')}
              loading="lazy"
            />
            {n.attrs?.caption && <figcaption>{n.attrs.caption}</figcaption>}
          </figure>
        );
      default:
        return <p key={key}>Inhaltsblock nicht unterstützt.</p>;
    }
  }
  const rendered =
    analyticsBlocks && content.type === 'doc'
      ? content.content?.map((node, index) => {
          const block = render(node, index);
          const id = 'b' + index;
          if (
            isValidElement<{ 'data-metovia-block'?: string }>(block) &&
            typeof block.type === 'string'
          )
            return cloneElement(block, {
              'data-metovia-block': id,
              ...(node.type === 'embed'
                ? { 'data-metovia-embed-action': '' }
                : {}),
            });
          return (
            <div
              key={id}
              data-metovia-block={id}
              data-metovia-embed-action={node.type === 'embed' ? '' : undefined}
            >
              {block}
            </div>
          );
        })
      : render(content, 0);
  return <div className="article-prose">{rendered}</div>;
}

function safeArticleLink(value: string) {
  if (!safeLink(value) || value.includes('\\')) return false;
  if (!/^https?:/i.test(value)) return true;
  if (!URL.canParse(value)) return false;
  const url = new URL(value);
  return !url.username && !url.password;
}
