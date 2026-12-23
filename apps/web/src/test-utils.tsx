import { render } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import type { Design, EventDetail, EventFunction } from './api'
import App from './App'
import { AuthProvider } from './auth'

export type Handler = (body: Record<string, unknown>) => { status: number; body?: unknown }
export interface ApiCall {
  method: string
  path: string
  body: Record<string, unknown>
}

/**
 * Fakes the API. Handlers are keyed "METHOD /path" or just "/path";
 * a `:id` segment matches any id.
 */
export function mockApi(handlers: Record<string, Handler>) {
  const calls: ApiCall[] = []
  const match = (key: string, method: string, path: string) => {
    const [m, p] = key.includes(' ') ? key.split(' ') : [null, key]
    if (m && m !== method) return false
    const pattern = new RegExp(`^${p.replace(/:\w+/g, '[^/]+')}$`)
    return pattern.test(path)
  }
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const fullPath = url.replace(/^\/api/, '')
      const path = fullPath.split('?')[0]
      const method = init?.method ?? 'GET'
      const body = readBody(init?.body)
      calls.push({ method, path: fullPath, body })
      const key = Object.keys(handlers).find((k) => match(k, method, path))
      const res = key ? handlers[key](body) : { status: 404, body: { message: 'Not found' } }
      return new Response(res.status === 204 ? null : JSON.stringify(res.body ?? {}), { status: res.status })
    }),
  )
  return calls
}

/** JSON bodies are parsed; for an upload, the form fields (a file is recorded by its name). */
function readBody(body: RequestInit['body']): Record<string, unknown> {
  if (!body) return {}
  if (body instanceof FormData)
    return Object.fromEntries([...body.entries()].map(([k, v]) => [k, typeof v === 'string' ? v : v.name]))
  return JSON.parse(body as string)
}

export const renderApp = (path = '/') =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider>
        <App />
      </AuthProvider>
    </MemoryRouter>,
  )

export const testUser = { id: 'u1', email: 'anu@example.com', createdAt: '2026-12-16T10:00:00Z' }

/** Builder fixtures. */
export const fn = (over: Partial<EventFunction> = {}): EventFunction => ({
  id: 'f1',
  name: 'Wedding',
  date: null,
  startTime: null,
  endTime: null,
  venueName: null,
  venueAddress: null,
  mapsUrl: null,
  ...over,
})

/** A new event's design, as the API starts it. */
export const defaultDesign: Design = {
  template: 'editorial',
  theme: 'kasavu',
  accentColor: null,
  showCountdown: true,
  showGallery: true,
  showWishes: true,
  showStream: true,
}

export const draft = (over: Partial<EventDetail> = {}): EventDetail => ({
  id: 'e1',
  type: 'wedding',
  typeLabel: 'Wedding',
  status: 'draft',
  role: 'owner',
  title: 'Wedding',
  updatedAt: '2026-12-16T10:00:00Z',
  createdAt: '2026-12-16T10:00:00Z',
  name1: null,
  name2: null,
  welcomeLine: null,
  message: null,
  replyBy: null,
  contactPhone: null,
  timezone: 'Asia/Kolkata',
  ...defaultDesign,
  functions: [fn()],
  photos: { hero: null, gallery: [] },
  ...over,
})
