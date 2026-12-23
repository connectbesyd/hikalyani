// Cloudflare Pages Function for one-word addresses, such as /revanth-weds-athira-24-01-27.
// Chat apps (WhatsApp, Telegram...) read a link's preview from the page's HTML without running
// any script, so an invitation's address gets the event's own title, description and picture.
// Every other page, and anything the API cannot answer in time, is served exactly as built.
import { fetchShareMeta, injectMeta, shareSlug } from '../server/share-meta.ts'

interface Env {
  API_ORIGIN: string
}

export const onRequestGet = async (context: { request: Request; env: Env; next: () => Promise<Response> }) => {
  const { request, env, next } = context
  const page = await next() // the built app (its index.html for an address like this)
  const slug = shareSlug(new URL(request.url).pathname)
  const isHtml = (page.headers.get('content-type') ?? '').includes('text/html')
  if (!slug || !isHtml || !env.API_ORIGIN) return page

  const meta = await fetchShareMeta(env.API_ORIGIN, slug)
  if (!meta) return page
  const headers = new Headers(page.headers)
  headers.delete('content-length')
  headers.set('cache-control', 'public, max-age=60')
  return new Response(injectMeta(await page.text(), meta), { status: 200, headers })
}
