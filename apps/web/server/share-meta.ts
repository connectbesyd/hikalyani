/**
 * D11: link previews. The invitation page is a single-page app, so its HTML is the same
 * for every address. Chat apps (WhatsApp, Telegram...) read a link's title, description
 * and picture from tags in that HTML without running any script, so the web server puts
 * the event's own tags into the page before sending it.
 */

export interface ShareMeta {
  title: string;
  description: string;
  /** The page's own address. */
  url: string;
  /** A picture for the preview card. */
  image: string;
}

/** Single-word addresses the app itself uses: never an invitation. */
const RESERVED = new Set(['sign-in', 'photographers', 'photographer', 'admin', 'events', 'p', 'api', 'assets', 'privacy', 'terms', 'refunds', 'contact']);

/** The invitation address in a path (/revanth-weds-athira-24-01-27), or null for any other page. */
export function shareSlug(pathname: string): string | null {
  const match = /^\/([a-z0-9]+(?:-[a-z0-9]+)*)\/?$/.exec(pathname);
  return match && !RESERVED.has(match[1]) ? match[1] : null;
}

export function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

/** The tags for a page's head. Everything that came from a host is escaped. */
export function shareTags(meta: ShareMeta): string {
  const t = escapeHtml(meta.title);
  const d = escapeHtml(meta.description);
  const u = escapeHtml(meta.url);
  const i = escapeHtml(meta.image);
  return [
    `<meta name="description" content="${d}" />`,
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="Hello Kalyani" />`,
    `<meta property="og:title" content="${t}" />`,
    `<meta property="og:description" content="${d}" />`,
    `<meta property="og:url" content="${u}" />`,
    `<meta property="og:image" content="${i}" />`,
    `<meta property="og:image:width" content="1200" />`,
    `<meta property="og:image:height" content="630" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${t}" />`,
    `<meta name="twitter:description" content="${d}" />`,
    `<meta name="twitter:image" content="${i}" />`,
    `<link rel="canonical" href="${u}" />`,
  ].join('\n    ');
}

/** Puts the event's tags into the page: its title replaced, and the site's default tags taken out. */
export function injectMeta(html: string, meta: ShareMeta): string {
  const stripped = html
    .replace(/<meta\s+(?:property="og:[^"]*"|name="(?:twitter:[^"]*|description)")[^>]*>\s*/gi, '')
    .replace(/<link\s+rel="canonical"[^>]*>\s*/gi, '')
    .replace(/<title>[\s\S]*?<\/title>/i, () => `<title>${escapeHtml(meta.title)}</title>`);
  return stripped.replace('</head>', () => `  ${shareTags(meta)}\n  </head>`);
}

const isWebUrl = (value: unknown): value is string => typeof value === 'string' && /^https?:\/\//.test(value);

/** Asks the API for an invitation's preview. Null when it is not published, not found, or the API does not answer in time. */
export async function fetchShareMeta(apiOrigin: string, slug: string, fetchFn: typeof fetch = fetch): Promise<ShareMeta | null> {
  try {
    const res = await fetchFn(`${apiOrigin.replace(/\/$/, '')}/api/invites/${slug}/share`, { signal: AbortSignal.timeout(2500) });
    if (!res.ok) return null;
    const body = (await res.json()) as Partial<ShareMeta>;
    if (typeof body.title !== 'string' || typeof body.description !== 'string' || !isWebUrl(body.url) || !isWebUrl(body.image)) return null;
    return { title: body.title, description: body.description, url: body.url, image: body.image };
  } catch {
    return null;
  }
}
