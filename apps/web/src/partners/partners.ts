/** The districts of Kerala, as the API knows them. */
export const DISTRICTS = [
  'Thiruvananthapuram',
  'Kollam',
  'Pathanamthitta',
  'Alappuzha',
  'Kottayam',
  'Idukki',
  'Ernakulam',
  'Thrissur',
  'Palakkad',
  'Malappuram',
  'Kozhikode',
  'Wayanad',
  'Kannur',
  'Kasaragod',
] as const

/** What a photographer can offer, with the words shown. */
export const SERVICES = [
  { key: 'wedding_photography', label: 'Wedding photography' },
  { key: 'candid', label: 'Candid' },
  { key: 'pre_wedding', label: 'Pre-wedding' },
  { key: 'videography', label: 'Videography' },
  { key: 'drone', label: 'Drone' },
  { key: 'live_streaming', label: 'Live streaming' },
  { key: 'albums', label: 'Albums' },
] as const

export const serviceLabel = (key: string) => SERVICES.find((s) => s.key === key)?.label ?? key

export const MAX_PACKAGES = 6
export const MAX_VIDEOS = 6
export const MAX_GALLERY = 40

/** The address of a photographer's page, e.g. /p/lens-and-light-studio. */
export const partnerPath = (slug: string) => `/p/${slug}`

/** A YouTube watch or share link as an embeddable address, or null. */
export function youtubeEmbed(link: string): string | null {
  try {
    const url = new URL(link)
    const host = url.hostname.replace(/^www\./, '')
    let id: string | null = null
    if (host === 'youtu.be') id = url.pathname.slice(1)
    else if (host === 'youtube.com' || host === 'm.youtube.com') {
      id =
        url.searchParams.get('v') ??
        (url.pathname.startsWith('/embed/') ? url.pathname.slice(7) : url.pathname.startsWith('/live/') ? url.pathname.slice(6) : null)
    }
    return id && /^[\w-]{6,20}$/.test(id) ? `https://www.youtube-nocookie.com/embed/${id}` : null
  } catch {
    return null
  }
}
