// @vitest-environment node
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createWebServer } from './serve.ts'

const listen = (server: Server) => new Promise<string>((ok) => server.listen(0, '127.0.0.1', () => ok(`http://127.0.0.1:${(server.address() as AddressInfo).port}`)))

describe('The production web server', () => {
  let dir: string
  let web: Server
  let fakeApi: Server
  let base: string
  let apiHits: string[] = []

  beforeAll(async () => {
    dir = await mkdtemp(join(tmpdir(), 'web-dist-'))
    await mkdir(join(dir, 'dist', 'assets'), { recursive: true })
    await writeFile(join(dir, 'secret.txt'), 'outside the build')
    await writeFile(
      join(dir, 'dist', 'index.html'),
      '<!doctype html><html><head><meta property="og:title" content="Hello Kalyani" /><title>Hello Kalyani</title></head><body><div id="root"></div></body></html>',
    )
    await writeFile(join(dir, 'dist', 'assets', 'app-abc123.js'), 'console.log(1)')

    fakeApi = createServer((req, res) => {
      apiHits.push(`${req.method} ${req.url}`)
      if (req.url === '/api/invites/revanth-weds-athira-24-01-27/share') {
        res.setHeader('Content-Type', 'application/json')
        res.end(
          JSON.stringify({
            title: 'Revanth weds Athira · You are invited',
            description: 'Sunday, 24 January 2027',
            url: 'https://x.example/revanth-weds-athira-24-01-27',
            image: 'https://x.example/api/invites/revanth-weds-athira-24-01-27/share-image.jpg',
          }),
        )
      } else if (req.url?.startsWith('/api/invites/')) {
        res.statusCode = 404
        res.end('{}')
      } else {
        res.setHeader('Content-Type', 'application/json')
        res.end(JSON.stringify({ proxied: req.url }))
      }
    })
    const apiOrigin = await listen(fakeApi)
    web = createWebServer({ dist: join(dir, 'dist'), apiOrigin })
    base = await listen(web)
  })

  afterAll(async () => {
    web.close()
    fakeApi.close()
    await rm(dir, { recursive: true, force: true })
  })

  it("gives an invitation's address the event's own preview tags", async () => {
    const res = await fetch(`${base}/revanth-weds-athira-24-01-27`)
    const html = await res.text()
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toMatch(/text\/html/)
    expect(html).toContain('<title>Revanth weds Athira · You are invited</title>')
    expect(html).toContain('og:image" content="https://x.example/api/invites/revanth-weds-athira-24-01-27/share-image.jpg"')
    expect(html).toContain('<div id="root"></div>')
  })

  it('serves the same page, with the default tags, for the front page and for a draft or unknown address', async () => {
    for (const path of ['/', '/sign-in', '/photographers', '/not-published-01-01-27', '/events/abc/edit/details']) {
      const res = await fetch(`${base}${path}`)
      const html = await res.text()
      expect(res.status, path).toBe(200)
      expect(html, path).toContain('<title>Hello Kalyani</title>')
      expect(html, path).not.toContain('You are invited')
    }
  })

  it('serves the build files with long caching for fingerprinted ones', async () => {
    const res = await fetch(`${base}/assets/app-abc123.js`)
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toMatch(/javascript/)
    expect(res.headers.get('cache-control')).toMatch(/immutable/)
    expect(await res.text()).toBe('console.log(1)')
  })

  it('does not serve files outside the build folder', async () => {
    for (const path of ['/..%2fsecret.txt', '/%2e%2e/secret.txt', '/assets/..%2f..%2fsecret.txt']) {
      const res = await fetch(`${base}${path}`)
      expect(await res.text(), path).not.toContain('outside the build')
    }
  })

  it('passes /api requests to the API', async () => {
    apiHits = []
    const res = await fetch(`${base}/api/events?x=1`)
    expect(await res.json()).toEqual({ proxied: '/api/events?x=1' })
    expect(apiHits).toEqual(['GET /api/events?x=1'])
  })

  it('still serves the page when the API is down', async () => {
    const lone = createWebServer({ dist: join(dir, 'dist'), apiOrigin: 'http://127.0.0.1:1' })
    const origin = await listen(lone)
    const res = await fetch(`${origin}/revanth-weds-athira-24-01-27`)
    expect(res.status).toBe(200)
    expect(await res.text()).toContain('<title>Hello Kalyani</title>')
    expect((await fetch(`${origin}/api/x`)).status).toBe(502)
    lone.close()
  })

  it('takes only reads for pages', async () => {
    expect((await fetch(`${base}/revanth-weds-athira-24-01-27`, { method: 'POST' })).status).toBe(405)
  })
})
