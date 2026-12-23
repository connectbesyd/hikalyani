// The Cloudflare Pages function that gives invitation links their WhatsApp preview.
import { onRequestGet } from '../functions/[slug].ts'

const HTML = '<html><head><title>Hello Kalyani</title><meta property="og:title" content="Hello Kalyani" /></head><body></body></html>'
const page = () => new Response(HTML, { headers: { 'content-type': 'text/html; charset=utf-8' } })
const meta = {
  title: 'Revanth weds Athira · You are invited',
  description: 'Sunday, 24 January 2027 · St. Mary’s Church',
  url: 'https://hellokalyani.pages.dev/revanth-weds-athira-24-01-27',
  image: 'https://hellokalyani.pages.dev/api/invites/revanth-weds-athira-24-01-27/share-image.jpg',
}
const call = (path: string) =>
  onRequestGet({ request: new Request(`https://hellokalyani.pages.dev${path}`), env: { API_ORIGIN: 'https://api.example.com' }, next: async () => page() })

afterEach(() => vi.unstubAllGlobals())

describe('Invitation link previews on Cloudflare Pages', () => {
  it('puts the event’s own title and picture into the page', async () => {
    const fetchMock = vi.fn(async (_url: string) => new Response(JSON.stringify(meta), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    const html = await (await call('/revanth-weds-athira-24-01-27')).text()
    expect(fetchMock.mock.calls[0][0]).toBe('https://api.example.com/api/invites/revanth-weds-athira-24-01-27/share')
    expect(html).toContain('<title>Revanth weds Athira · You are invited</title>')
    expect(html).toContain(`<meta property="og:image" content="${meta.image}" />`)
    expect(html).not.toContain('<meta property="og:title" content="Hello Kalyani" />')
  })

  it('serves other pages, and unavailable invitations, exactly as built', async () => {
    const fetchMock = vi.fn(async (_url: string) => new Response('{}', { status: 410 }))
    vi.stubGlobal('fetch', fetchMock)
    expect(await (await call('/privacy')).text()).toBe(HTML)
    expect(fetchMock).not.toHaveBeenCalled()
    expect(await (await call('/old-invitation-10-10-26')).text()).toBe(HTML)
  })
})
