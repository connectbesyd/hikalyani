// @vitest-environment node
import { escapeHtml, fetchShareMeta, injectMeta, shareSlug, type ShareMeta } from './share-meta.ts'

const meta: ShareMeta = {
  title: 'Revanth weds Athira · You are invited',
  description: 'Sunday, 24 January 2027 · Lulu Convention Centre. Please join us.',
  url: 'https://hellokalyani.example/revanth-weds-athira-24-01-27',
  image: 'https://hellokalyani.example/api/invites/revanth-weds-athira-24-01-27/share-image.jpg',
}

const page = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="description" content="Default description" />
    <meta property="og:title" content="Hello Kalyani" />
    <meta property="og:site_name" content="Hello Kalyani" />
    <title>Hello Kalyani — Sign in</title>
  </head>
  <body><div id="root"></div></body>
</html>`

describe('Which addresses are invitations', () => {
  it('takes one lower-case word-and-dash segment', () => {
    expect(shareSlug('/revanth-weds-athira-24-01-27')).toBe('revanth-weds-athira-24-01-27')
    expect(shareSlug('/revanth-weds-athira-24-01-27/')).toBe('revanth-weds-athira-24-01-27')
    expect(shareSlug('/housewarming-05-02-27-2')).toBe('housewarming-05-02-27-2')
  })

  it("leaves the app's own pages, files and longer paths alone", () => {
    for (const path of ['/', '/sign-in', '/photographers', '/photographer', '/admin', '/events', '/p', '/p/lens-and-light', '/events/abc/edit/details', '/assets', '/favicon.ico', '/src/main.tsx', '/@vite/client', '/Upper-Case', '/a_b', '/-lead', '/trail-']) {
      expect(shareSlug(path), path).toBeNull()
    }
  })
})

describe('Putting an invitation\'s tags in the page', () => {
  it('replaces the title and the default tags, and adds the preview tags', () => {
    const html = injectMeta(page, meta)
    expect(html).toContain('<title>Revanth weds Athira · You are invited</title>')
    expect(html).toContain(`<meta property="og:title" content="${meta.title}" />`)
    expect(html).toContain(`<meta property="og:image" content="${meta.image}" />`)
    expect(html).toContain(`<meta property="og:url" content="${meta.url}" />`)
    expect(html).toContain('<meta property="og:image:width" content="1200" />')
    expect(html).toContain('<meta name="twitter:card" content="summary_large_image" />')
    expect(html).toContain(`<link rel="canonical" href="${meta.url}" />`)
    // Each tag once: the defaults are gone.
    expect(html.match(/og:title/g)).toHaveLength(1)
    expect(html.match(/og:site_name/g)).toHaveLength(1)
    expect(html.match(/name="description"/g)).toHaveLength(1)
    expect(html).not.toContain('Default description')
    expect(html).toContain('<meta charset="UTF-8" />')
    expect(html).toContain('<div id="root"></div>')
  })

  it('cannot be made to run a script by what the host typed', () => {
    const html = injectMeta(page, {
      ...meta,
      title: '"><script>alert(1)</script> & <b>x</b>',
      description: `' onload='alert(1)`,
    })
    expect(html).not.toContain('<script>')
    expect(html).not.toContain('<b>')
    expect(html).toContain('&quot;&gt;&lt;script&gt;alert(1)&lt;/script&gt; &amp; &lt;b&gt;x&lt;/b&gt;')
    expect(html).toContain('content="&#39; onload=&#39;alert(1)"')
    expect(escapeHtml(`<a href="x">&'`)).toBe('&lt;a href=&quot;x&quot;&gt;&amp;&#39;')
  })

  it('treats a $ in the text as text', () => {
    expect(injectMeta(page, { ...meta, title: 'Cost $& $1 $`' })).toContain('<title>Cost $&amp; $1 $`</title>')
  })
})

describe('Asking the API for the tags', () => {
  const answer = (body: unknown, status = 200) => (async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch

  it('returns the preview details of a published invitation', async () => {
    expect(await fetchShareMeta('http://api', 'some-slug', answer(meta))).toEqual(meta)
  })

  it('returns null for a draft, a missing page, a broken answer or an API that is down', async () => {
    expect(await fetchShareMeta('http://api', 's', answer({ message: 'no' }, 404))).toBeNull()
    expect(await fetchShareMeta('http://api', 's', answer({ title: 'x' }))).toBeNull()
    expect(await fetchShareMeta('http://api', 's', answer({ ...meta, image: 'javascript:alert(1)' }))).toBeNull()
    expect(await fetchShareMeta('http://api', 's', answer({ ...meta, url: '/relative' }))).toBeNull()
    expect(await fetchShareMeta('http://api', 's', (async () => { throw new Error('down') }) as unknown as typeof fetch)).toBeNull()
  })

  it('asks the right address', async () => {
    let asked = ''
    await fetchShareMeta('http://api:3000/', 'my-slug', (async (url: string) => { asked = url; return new Response('{}', { status: 404 }) }) as unknown as typeof fetch)
    expect(asked).toBe('http://api:3000/api/invites/my-slug/share')
  })
})
