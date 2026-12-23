// Cloudflare Pages Function: forwards /api/* to the NestJS API, so the browser stays on one
// origin (sign-in cookies and the Google callback keep working). Set API_ORIGIN in the Pages
// project settings, e.g. https://hellokalyani-api.onrender.com (no trailing slash).
interface Env {
  API_ORIGIN: string
}

export const onRequest = async (context: { request: Request; env: Env }) => {
  const { request, env } = context
  if (!env.API_ORIGIN) return new Response('API_ORIGIN is not set', { status: 500 })
  const url = new URL(request.url)
  const target = new URL(url.pathname + url.search, env.API_ORIGIN)
  const headers = new Headers(request.headers)
  headers.set('x-forwarded-host', url.host)
  // The visitor's real address, set by Cloudflare. It replaces anything the visitor sent, so it cannot be faked.
  const visitor = request.headers.get('cf-connecting-ip')
  if (visitor) headers.set('x-forwarded-for', visitor)
  // Pass redirects (Google sign-in) back to the browser instead of following them here.
  return fetch(new Request(target, { method: request.method, headers, body: request.body, redirect: 'manual' }))
}
