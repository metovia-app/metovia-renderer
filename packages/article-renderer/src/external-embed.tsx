'use client';
import { useEffect, useState } from 'react';
import {
  defaultEmbedProviders,
  embedFrame,
  validEmbedAttributes,
  type EmbedAttributes,
  type EmbedProvider,
} from '@metovia/renderer-contracts/content';
type ExternalEmbedProps = {
  value: EmbedAttributes;
  enabled?: readonly EmbedProvider[];
  twitchParents?: readonly string[];
  consent?: boolean;
};
export function ExternalEmbed(props: ExternalEmbedProps) {
  if (!validEmbedAttributes(props.value))
    return <p>Externer Inhalt nicht verfügbar.</p>;
  // Consent, load success and failure belong to this exact resource. Editing
  // an embed must neither reuse consent nor retain another resource's failure.
  return <EmbedPlayer key={props.value.canonicalUrl} {...props} />;
}
function EmbedPlayer({
  value,
  enabled = defaultEmbedProviders,
  twitchParents = [],
  consent = false,
}: ExternalEmbedProps) {
  const [approved, setApproved] = useState<string | null>(null),
    [failed, setFailed] = useState(false),
    [ready, setReady] = useState(false);
  const permitted =
    validEmbedAttributes(value) && enabled.includes(value.provider);
  const frame = permitted ? embedFrame(value, twitchParents) : null;
  const active =
    !!frame && (consent || approved === value.canonicalUrl) && !failed;
  useEffect(() => {
    if (!active || ready) return;
    const timer = setTimeout(() => setFailed(true), 15000);
    return () => clearTimeout(timer);
  }, [active, ready]);
  if (!validEmbedAttributes(value))
    return <p>Externer Inhalt nicht verfügbar.</p>;
  return (
    <figure
      className="metovia-external-embed"
      style={{ maxWidth: '100%', minHeight: frame?.minHeight ?? 160 }}
    >
      {active ? (
        <iframe
          key={value.canonicalUrl}
          src={frame!.src}
          title={value.title || `Inhalt von ${value.provider}`}
          loading="lazy"
          sandbox={frame!.sandbox}
          allow="fullscreen; encrypted-media; picture-in-picture"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
          style={{
            width: '100%',
            border: 0,
            aspectRatio: frame!.aspectRatio,
            minHeight: frame!.minHeight,
          }}
          onLoad={() => setReady(true)}
          onError={() => setFailed(true)}
        />
      ) : (
        <div role="status">
          <p>
            Externer Inhalt von {value.provider}. Beim Laden werden Daten an den
            Anbieter übertragen.
          </p>
          {frame && !failed && (
            <button
              type="button"
              onClick={() => setApproved(value.canonicalUrl)}
            >
              Inhalt von {value.provider} laden
            </button>
          )}
          {!frame && (
            <p>Dieser Anbieter ist für diese Website nicht aktiviert.</p>
          )}
          {failed && (
            <p>Inhalt konnte nicht geladen werden. Nutze den Originallink.</p>
          )}
        </div>
      )}
      <figcaption>
        <a href={value.canonicalUrl} target="_blank" rel="noopener noreferrer">
          Original bei {value.provider} öffnen
        </a>
        {active && !consent && (
          <button type="button" onClick={() => setApproved(null)}>
            Einwilligung zurücknehmen
          </button>
        )}
      </figcaption>
    </figure>
  );
}
