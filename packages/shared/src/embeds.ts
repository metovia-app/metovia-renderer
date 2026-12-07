export const embedProviders = [
  'youtube',
  'spotify',
  'vimeo',
  'figma',
  'codepen',
  'soundcloud',
  'instagram',
  'tiktok',
  'twitch',
] as const;
export type EmbedProvider = (typeof embedProviders)[number];
export type EmbedAttributes = {
  version: number;
  provider: EmbedProvider;
  contentType: string;
  contentId: string;
  canonicalUrl: string;
  title: string;
};
// Spotify awaits commercial approval; Instagram needs an approved Meta
// integration. Twitch needs explicit host parent configuration. Keep adapters,
// but do not activate these providers silently.
export const defaultEmbedProviders: readonly EmbedProvider[] = [
  'youtube',
  'vimeo',
  'figma',
  'codepen',
  'soundcloud',
  'tiktok',
];
export function resolveEmbed(input: string): EmbedAttributes | null {
  if (input.length > 2048 || /[\s<>\\]/.test(input)) return null;
  let url: URL;
  try {
    url = new URL(input);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' || url.username || url.password || url.port)
    return null;
  const host = url.hostname.toLowerCase(),
    path = url.pathname;
  const make = (
    provider: EmbedProvider,
    contentType: string,
    contentId: string,
    canonicalUrl: string,
  ): EmbedAttributes => ({
    version: 1,
    provider,
    contentType,
    contentId,
    canonicalUrl,
    title: `Inhalt von ${provider}`,
  });
  if (
    [
      'youtube.com',
      'www.youtube.com',
      'm.youtube.com',
      'youtu.be',
      'www.youtube-nocookie.com',
    ].includes(host)
  ) {
    const list = url.searchParams.get('list');
    if (
      ['/playlist', '/embed/videoseries', '/embed'].includes(path) &&
      list &&
      /^[A-Za-z0-9_-]{10,100}$/.test(list)
    )
      return make(
        'youtube',
        'playlist',
        list,
        `https://www.youtube.com/playlist?list=${list}`,
      );
    const id =
      host === 'youtu.be'
        ? path.slice(1)
        : path === '/watch'
          ? url.searchParams.get('v')
          : path.match(/^\/(?:shorts|embed)\/([A-Za-z0-9_-]+)$/)?.[1];
    if (id && /^[A-Za-z0-9_-]{11}$/.test(id))
      return make(
        'youtube',
        'video',
        id,
        `https://www.youtube.com/watch?v=${id}`,
      );
  }
  if (host === 'open.spotify.com') {
    const m = path.match(
      /^\/(?:embed\/)?(track|album|playlist|episode|show)\/([A-Za-z0-9]{22})\/?$/,
    );
    if (m)
      return make(
        'spotify',
        m[1]!,
        m[2]!,
        `https://open.spotify.com/${m[1]}/${m[2]}`,
      );
  }
  if (['vimeo.com', 'www.vimeo.com', 'player.vimeo.com'].includes(host)) {
    const m = path.match(/^\/(?:video\/)?([0-9]{1,12})\/?$/);
    if (m) return make('vimeo', 'video', m[1]!, `https://vimeo.com/${m[1]}`);
  }
  if (['figma.com', 'www.figma.com', 'embed.figma.com'].includes(host)) {
    const m = path.match(
      /^\/(file|design|proto)\/([A-Za-z0-9_-]{6,100})(?:\/[^<>]*)?$/,
    );
    if (m)
      return make(
        'figma',
        m[1]!,
        m[2]!,
        `https://www.figma.com/${m[1]}/${m[2]}`,
      );
  }
  if (host === 'codepen.io') {
    const m = path.match(
      /^\/([A-Za-z0-9_-]{1,50})\/(?:pen|embed)\/([A-Za-z0-9]{1,20})\/?$/,
    );
    if (m)
      return make(
        'codepen',
        'pen',
        `${m[1]}/${m[2]}`,
        `https://codepen.io/${m[1]}/pen/${m[2]}`,
      );
  }
  if (
    ['soundcloud.com', 'www.soundcloud.com'].includes(host) &&
    /^\/[A-Za-z0-9_-]+\/(?:sets\/)?[A-Za-z0-9_-]+\/?$/.test(path)
  )
    return make(
      'soundcloud',
      path.includes('/sets/') ? 'playlist' : 'track',
      path.slice(1).replace(/\/$/, ''),
      `https://soundcloud.com${path.replace(/\/$/, '')}`,
    );
  if (['instagram.com', 'www.instagram.com'].includes(host)) {
    const m = path.match(/^\/(p|reel)\/([A-Za-z0-9_-]{1,100})\/?$/);
    if (m)
      return make(
        'instagram',
        m[1]!,
        m[2]!,
        `https://www.instagram.com/${m[1]}/${m[2]}/`,
      );
  }
  if (['tiktok.com', 'www.tiktok.com'].includes(host)) {
    const m = path.match(
      /^\/@([A-Za-z0-9._]{1,50})\/video\/([0-9]{10,25})\/?$/,
    );
    if (m)
      return make(
        'tiktok',
        'video',
        m[2]!,
        `https://www.tiktok.com/@${m[1]}/video/${m[2]}`,
      );
  }
  if (['twitch.tv', 'www.twitch.tv', 'clips.twitch.tv'].includes(host)) {
    const clip =
      host === 'clips.twitch.tv'
        ? path.match(/^\/([A-Za-z0-9_-]{1,100})\/?$/)?.[1]
        : path.match(/^\/[A-Za-z0-9_]+\/clip\/([A-Za-z0-9_-]+)\/?$/)?.[1];
    if (clip)
      return make('twitch', 'clip', clip, `https://clips.twitch.tv/${clip}`);
    const vod = path.match(/^\/videos\/([0-9]{1,20})\/?$/)?.[1];
    if (vod)
      return make(
        'twitch',
        'video',
        vod,
        `https://www.twitch.tv/videos/${vod}`,
      );
    if (/^\/[A-Za-z0-9_]{1,25}\/?$/.test(path))
      return make(
        'twitch',
        'channel',
        path.slice(1).replace(/\/$/, ''),
        `https://www.twitch.tv${path.replace(/\/$/, '')}`,
      );
  }
  return null;
}
export function validEmbedAttributes(value: unknown): value is EmbedAttributes {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  if (
    Object.keys(v).some(
      (k) =>
        ![
          'version',
          'provider',
          'contentType',
          'contentId',
          'canonicalUrl',
          'title',
        ].includes(k),
    ) ||
    v.version !== 1 ||
    typeof v.canonicalUrl !== 'string' ||
    typeof v.title !== 'string' ||
    v.title.length > 200
  )
    return false;
  const canonical = resolveEmbed(v.canonicalUrl);
  return (
    !!canonical &&
    canonical.provider === v.provider &&
    canonical.contentType === v.contentType &&
    canonical.contentId === v.contentId &&
    canonical.canonicalUrl === v.canonicalUrl
  );
}
export function embedFrame(
  value: EmbedAttributes,
  parents: readonly string[] = [],
): {
  src: string;
  aspectRatio: string;
  minHeight: number;
  sandbox: string;
} | null {
  if (!validEmbedAttributes(value)) return null;
  const { provider, contentId, contentType, canonicalUrl } = value;
  let src: string;
  if (provider === 'youtube')
    src =
      contentType === 'playlist'
        ? `https://www.youtube-nocookie.com/embed/videoseries?list=${contentId}`
        : `https://www.youtube-nocookie.com/embed/${contentId}`;
  else if (provider === 'spotify')
    src = `https://open.spotify.com/embed/${contentType}/${contentId}`;
  else if (provider === 'vimeo')
    src = `https://player.vimeo.com/video/${contentId}?dnt=1`;
  else if (provider === 'figma')
    src = `https://embed.figma.com/${contentType}/${contentId}?embed-host=metovia`;
  else if (provider === 'codepen') {
    const [user, id] = contentId.split('/');
    src = `https://codepen.io/${user}/embed/${id}?default-tab=result`;
  } else if (provider === 'soundcloud')
    src = `https://w.soundcloud.com/player/?url=${encodeURIComponent(canonicalUrl)}&auto_play=false`;
  else if (provider === 'tiktok')
    src = `https://www.tiktok.com/player/v1/${contentId}?autoplay=0`;
  else if (
    provider === 'twitch' &&
    parents.length &&
    parents.every((p) => /^[a-z0-9]+(?:[.-][a-z0-9]+)*$/i.test(p))
  ) {
    src =
      contentType === 'clip'
        ? `https://clips.twitch.tv/embed?clip=${contentId}`
        : `https://player.twitch.tv/?${contentType === 'video' ? 'video' : 'channel'}=${contentId}`;
    for (const parent of parents)
      src += `&parent=${encodeURIComponent(parent)}`;
    src += '&autoplay=false';
  } else return null;
  return {
    src,
    aspectRatio: provider === 'tiktok' ? '9 / 16' : '16 / 9',
    minHeight: provider === 'twitch' ? 300 : provider === 'spotify' ? 352 : 180,
    sandbox: 'allow-scripts allow-same-origin allow-presentation allow-popups',
  };
}
export interface EmbedAdapter {
  provider: EmbedProvider;
  enabledByDefault: boolean;
  resolve: (url: string) => EmbedAttributes | null;
  frame: (
    value: EmbedAttributes,
    parents?: readonly string[],
  ) => ReturnType<typeof embedFrame>;
}
export const embedRegistry: Readonly<Record<EmbedProvider, EmbedAdapter>> =
  Object.fromEntries(
    embedProviders.map((provider) => [
      provider,
      {
        provider,
        enabledByDefault: defaultEmbedProviders.includes(provider),
        resolve: (url: string) => {
          const value = resolveEmbed(url);
          return value?.provider === provider ? value : null;
        },
        frame: (value: EmbedAttributes, parents?: readonly string[]) =>
          value.provider === provider ? embedFrame(value, parents) : null,
      },
    ]),
  ) as Record<EmbedProvider, EmbedAdapter>;
