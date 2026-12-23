import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { EventDetail, Photo } from '../api'
import { draft, mockApi, renderApp, testUser } from '../test-utils'

afterEach(() => vi.unstubAllGlobals())

const photo = (id: string, kind: Photo['kind'] = 'gallery', over: Partial<Photo> = {}): Photo => ({
  id,
  kind,
  width: 1200,
  height: 800,
  focalX: 0.5,
  focalY: 0.5,
  urls: { sm: `/api/photos/${id}/sm.webp`, md: `/api/photos/${id}/md.webp`, lg: `/api/photos/${id}/lg.webp` },
  ...over,
})

const image = (name: string, type = 'image/jpeg') => new File(['x'], name, { type })

function setup(event: EventDetail, extra: Parameters<typeof mockApi>[0] = {}) {
  const calls = mockApi({
    '/auth/me': () => ({ status: 200, body: { user: testUser } }),
    'GET /events/:id': () => ({ status: 200, body: event }),
    ...extra,
  })
  renderApp('/events/e1/edit/photos')
  return calls
}

describe('C7/C8: main photo', () => {
  it('uploads the main photo, then saves the focus point moved with the arrow keys', async () => {
    const calls = setup(draft(), {
      'POST /events/:id/photos': () => ({ status: 201, body: photo('h1', 'hero') }),
      'PATCH /events/:id/photos/:photoId': (body) => ({ status: 200, body: photo('h1', 'hero', body) }),
    })

    await userEvent.upload(await screen.findByLabelText(/Add the main photo/), image('couple.jpg'))

    expect(calls.find((c) => c.method === 'POST')!.body).toEqual({ kind: 'hero', file: 'couple.jpg' })
    expect(await screen.findByRole('img', { name: 'Main photo' })).toHaveAttribute('src', '/api/photos/h1/md.webp')
    expect(screen.getByText('On phones')).toBeInTheDocument()
    expect(screen.getByText('On computers')).toBeInTheDocument()

    const editor = screen.getByRole('group', { name: /Focus point, 50% from the left/ })
    editor.focus()
    await userEvent.keyboard('{ArrowRight}{ArrowUp}')

    expect(screen.getByRole('group', { name: /55% from the left and 45% from the top/ })).toBeInTheDocument()
    await waitFor(() => expect(calls.filter((c) => c.method === 'PATCH')).toHaveLength(1))
    expect(calls.find((c) => c.method === 'PATCH')).toMatchObject({
      path: '/events/e1/photos/h1',
      body: { focalX: 0.55, focalY: 0.45 },
    })
  })

  it('rejects a file that is not a photo, or too large, without uploading it', async () => {
    const calls = setup(draft())
    const user = userEvent.setup({ applyAccept: false })
    const input = await screen.findByLabelText(/Add the main photo/)

    await user.upload(input, image('invite.pdf', 'application/pdf'))
    expect(screen.getByRole('alert')).toHaveTextContent('invite.pdf: use a JPG, PNG or WebP photo.')

    const big = image('huge.jpg')
    Object.defineProperty(big, 'size', { value: 16 * 1024 * 1024 })
    await user.upload(input, big)
    expect(screen.getByRole('alert')).toHaveTextContent('huge.jpg: the photo is larger than 15 MB.')

    expect(calls.some((c) => c.method === 'POST')).toBe(false)
  })

  it('shows the reason when the server refuses the photo', async () => {
    setup(draft(), {
      'POST /events/:id/photos': () => ({
        status: 415,
        body: { statusCode: 415, message: 'Upload a photo in JPG, PNG or WebP format.' },
      }),
    })
    await userEvent.upload(await screen.findByLabelText(/Add the main photo/), image('fake.jpg'))
    expect(await screen.findByText('fake.jpg: Upload a photo in JPG, PNG or WebP format.')).toBeInTheDocument()
  })
})

describe('C7: gallery', () => {
  const withGallery = () => draft({ photos: { hero: null, gallery: [photo('g1'), photo('g2')] } })
  const galleryOrder = () => screen.getAllByRole('img', { name: /Gallery photo/ }).map((img) => img.getAttribute('src'))

  it('uploads several photos one at a time, in order', async () => {
    let n = 0
    const calls = setup(draft(), {
      'POST /events/:id/photos': () => ({ status: 201, body: photo(`g${++n}`) }),
    })

    await userEvent.upload(await screen.findByLabelText(/Add photos/), [image('a.jpg'), image('b.png', 'image/png')])

    await waitFor(() => expect(screen.getAllByRole('img', { name: /Gallery photo/ })).toHaveLength(2))
    expect(calls.filter((c) => c.method === 'POST').map((c) => c.body)).toEqual([
      { kind: 'gallery', file: 'a.jpg' },
      { kind: 'gallery', file: 'b.png' },
    ])
    expect(screen.getByText(/2 added/)).toBeInTheDocument()
  })

  it('reorders and removes photos', async () => {
    const calls = setup(withGallery(), {
      'PUT /events/:id/photos/order': () => ({ status: 200, body: {} }),
      'DELETE /events/:id/photos/:photoId': () => ({ status: 204 }),
    })
    await screen.findByRole('img', { name: 'Gallery photo 2' })
    expect(screen.getByRole('button', { name: 'Move photo 1 earlier' })).toBeDisabled()

    await userEvent.click(screen.getByRole('button', { name: 'Move photo 2 earlier' }))
    expect(galleryOrder()).toEqual(['/api/photos/g2/sm.webp', '/api/photos/g1/sm.webp'])
    expect(calls.find((c) => c.method === 'PUT')!.body).toEqual({ ids: ['g2', 'g1'] })

    await userEvent.click(screen.getByRole('button', { name: 'Remove photo 1' }))
    await waitFor(() => expect(galleryOrder()).toEqual(['/api/photos/g1/sm.webp']))
    expect(calls.find((c) => c.method === 'DELETE')!.path).toBe('/events/e1/photos/g2')
  })

  it('puts the order back when saving it fails', async () => {
    setup(withGallery(), {
      'PUT /events/:id/photos/order': () => ({ status: 500, body: { message: 'Server error' } }),
    })
    await screen.findByRole('img', { name: 'Gallery photo 2' })
    await userEvent.click(screen.getByRole('button', { name: 'Move photo 1 later' }))
    await waitFor(() => expect(galleryOrder()).toEqual(['/api/photos/g1/sm.webp', '/api/photos/g2/sm.webp']))
  })

  it('stops at 30 photos', async () => {
    const full = Array.from({ length: 30 }, (_, i) => photo(`g${i}`))
    setup(draft({ photos: { hero: null, gallery: full } }))
    expect(await screen.findByText(/The gallery is full/)).toBeInTheDocument()
    expect(screen.queryByLabelText(/Add photos/)).not.toBeInTheDocument()
    expect(screen.getAllByRole('img', { name: /Gallery photo/ })).toHaveLength(30)
  })
})
