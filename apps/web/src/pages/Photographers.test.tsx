import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { AdminPhotographer, PartnerCard, PartnerOwn, PartnerPublic } from '../api'
import { mockApi, renderApp, testUser } from '../test-utils'

afterEach(() => vi.unstubAllGlobals())

const photo = (id: string) => ({
  id,
  kind: 'gallery' as const,
  width: 800,
  height: 600,
  urls: { sm: `/api/photos/${id}/sm.webp`, md: `/api/photos/${id}/md.webp`, lg: `/api/photos/${id}/lg.webp` },
})

const card = (over: Partial<PartnerCard> = {}): PartnerCard => ({
  slug: 'lens-and-light-studio',
  studioName: 'Lens & Light Studio',
  district: 'Ernakulam',
  services: ['wedding_photography', 'drone'],
  cover: photo('c1'),
  rating: null,
  ...over,
})

const publicProfile = (over: Partial<PartnerPublic> = {}): PartnerPublic => ({
  slug: 'lens-and-light-studio',
  studioName: 'Lens & Light Studio',
  ownerName: 'Anu Joseph',
  phone: '+91 98470 12345',
  district: 'Ernakulam',
  areas: 'Kochi, Aluva',
  services: ['wedding_photography', 'drone'],
  about: 'Candid wedding stories from Kochi.',
  packages: [{ name: 'Wedding day', price: '₹45,000', details: 'Two photographers' }],
  videos: ['https://www.youtube.com/watch?v=abc123xyz', 'https://youtu.be/def456uvw'],
  instagram: 'https://instagram.com/lensandlight',
  website: 'https://lensandlight.example',
  cover: photo('c1'),
  gallery: [photo('g1'), photo('g2')],
  ...over,
})

const own = (over: Partial<PartnerOwn> = {}): PartnerOwn => ({ ...publicProfile(), id: 'p1', status: 'draft', ...over })

const signedOut = { '/auth/me': () => ({ status: 401, body: { message: 'Unauthorized' } }) }
const signedIn = (isAdmin = false) => ({ '/auth/me': () => ({ status: 200, body: { user: { ...testUser, isAdmin } } }) })

describe('The public front page and the photographer directory', () => {
  it('offers visitors the directory from the front page', async () => {
    mockApi({ ...signedOut, '/partners': () => ({ status: 200, body: { partners: [card()] } }) })
    renderApp('/')
    expect(await screen.findByRole('heading', { name: 'A place to invite everyone to your celebration.' })).toBeInTheDocument()
    const section = await screen.findByRole('region', { name: 'Photographers' })
    expect(within(section).getByRole('link', { name: /Lens & Light Studio/ })).toHaveAttribute('href', '/p/lens-and-light-studio')
    expect(screen.getByRole('link', { name: 'Create your portfolio' })).toHaveAttribute('href', '/photographer')
    expect(screen.getByRole('link', { name: 'Create your invitation' })).toHaveAttribute('href', '/sign-in')
  })

  it('shows five kinds of invitation as cards, and the ways in', async () => {
    mockApi({ ...signedOut, '/partners': () => ({ status: 200, body: { partners: [] } }) })
    renderApp('/')
    const cards = await screen.findByRole('list', { name: 'Kinds of invitation' })
    expect(within(cards).getAllByRole('listitem').map((li) => li.getAttribute('aria-label'))).toEqual([
      'Housewarming invitation',
      'Birthday invitation',
      'Wedding invitation',
      'Baptism invitation',
      'Anniversary invitation',
    ])
    // Each is a small invitation with its own words.
    expect(within(cards).getByText('Griha Pravesham')).toBeInTheDocument()
    expect(within(cards).getByText('Come and celebrate!')).toBeInTheDocument()
    expect(within(cards).getByText('Confirm your presence')).toBeInTheDocument()
    expect(within(cards).getByText('Joel Mathew')).toBeInTheDocument()
    expect(within(cards).getByText('Silver Jubilee')).toBeInTheDocument()

    const main = screen.getByRole('navigation', { name: 'Main' })
    expect(within(main).getByRole('link', { name: 'Photographers' })).toHaveAttribute('href', '/photographers')
    expect(within(main).getByRole('link', { name: 'How it works' })).toHaveAttribute('href', '#how')
    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/sign-in')
    expect(screen.getByRole('link', { name: 'Get started' })).toHaveAttribute('href', '/sign-in')
    expect(screen.getByRole('region', { name: 'How it works' })).toBeInTheDocument()
    // No photographers listed yet: no empty section.
    expect(screen.queryByRole('region', { name: 'Photographers' })).not.toBeInTheDocument()
  })

  it('filters the directory by district, service and a search word', async () => {
    const calls = mockApi({ ...signedOut, '/partners': () => ({ status: 200, body: { partners: [card()] } }) })
    renderApp('/photographers')
    expect(await screen.findByRole('link', { name: /Lens & Light Studio/ })).toBeInTheDocument()
    expect(within(screen.getByRole('link', { name: /Lens & Light Studio/ })).getByText('Ernakulam')).toBeInTheDocument()

    await userEvent.selectOptions(screen.getByLabelText('District'), 'Thrissur')
    await userEvent.selectOptions(screen.getByLabelText('Service'), 'drone')
    await waitFor(() => expect(calls.some((c) => c.path === '/partners?district=Thrissur&service=drone')).toBe(true))
    await userEvent.type(screen.getByLabelText('Search'), 'kochi')
    await waitFor(() => expect(calls.some((c) => c.path === '/partners?district=Thrissur&service=drone&q=kochi')).toBe(true))
  })

  it('says when no one matches', async () => {
    mockApi({ ...signedOut, '/partners': () => ({ status: 200, body: { partners: [] } }) })
    renderApp('/photographers')
    expect(await screen.findByText('No photographers found')).toBeInTheDocument()
  })
})

describe("A photographer's public page", () => {
  it('shows the portfolio, with safe links and embedded videos', async () => {
    mockApi({ ...signedOut, 'GET /partners/:slug': () => ({ status: 200, body: publicProfile() }) })
    renderApp('/p/lens-and-light-studio')
    expect(await screen.findByRole('heading', { name: 'Lens & Light Studio', level: 1 })).toBeInTheDocument()
    expect(screen.getByText('Ernakulam · Kochi, Aluva')).toBeInTheDocument()
    expect(within(screen.getByRole('list', { name: 'Services' })).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      'Wedding photography',
      'Drone',
    ])
    expect(within(screen.getByRole('region', { name: 'Packages' })).getByText('₹45,000')).toBeInTheDocument()
    expect(within(screen.getByRole('region', { name: 'Portfolio' })).getAllByRole('img')).toHaveLength(2)
    expect(document.querySelectorAll('iframe')).toHaveLength(2)
    expect(document.querySelector('iframe')!.getAttribute('src')).toBe('https://www.youtube-nocookie.com/embed/abc123xyz')

    const contact = screen.getByRole('region', { name: 'Contact' })
    expect(within(contact).getByRole('link', { name: 'WhatsApp' }).getAttribute('href')).toMatch(/^https:\/\/wa\.me\/919847012345\?text=/)
    expect(within(contact).getByRole('link', { name: 'Call +91 98470 12345' })).toHaveAttribute('href', 'tel:+919847012345')
    for (const name of ['WhatsApp', 'Instagram', 'Website']) {
      expect(within(contact).getByRole('link', { name })).toHaveAttribute('rel', 'noopener noreferrer')
    }
    expect(document.title).toBe('Lens & Light Studio · Hello Kalyani')
  })

  it('says so for a page that is not live', async () => {
    mockApi({ ...signedOut, 'GET /partners/:slug': () => ({ status: 404, body: { message: 'Not available' } }) })
    renderApp('/p/lens-and-light-studio')
    expect(await screen.findByRole('heading', { name: 'This photographer page is not available' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'See all photographers' })).toHaveAttribute('href', '/photographers')
  })

  it('shows the owner their own hidden page, marked as a preview', async () => {
    mockApi({
      ...signedIn(),
      // "me" first: it would also match the address pattern.
      '/partners/me': () => ({ status: 200, body: { profile: own() } }),
      'GET /partners/:slug': () => ({ status: 404, body: { message: 'Not available' } }),
    })
    renderApp('/p/lens-and-light-studio')
    expect(await screen.findByRole('heading', { name: 'Lens & Light Studio', level: 1 })).toBeInTheDocument()
    expect(screen.getByRole('note')).toHaveTextContent('only you can see this')
  })

  it("does not show someone else's hidden page to a signed-in visitor", async () => {
    mockApi({
      ...signedIn(),
      '/partners/me': () => ({ status: 200, body: { profile: own({ slug: 'someone-else' }) } }),
      'GET /partners/:slug': () => ({ status: 404, body: { message: 'Not available' } }),
    })
    renderApp('/p/lens-and-light-studio')
    expect(await screen.findByRole('heading', { name: 'This photographer page is not available' })).toBeInTheDocument()
  })
})

describe('The photographer editor', () => {
  it('creates a profile, then offers photos; errors show under the field', async () => {
    let saved: PartnerOwn | null = null
    const calls = mockApi({
      ...signedIn(),
      'GET /partners/me': () => ({ status: 200, body: { profile: saved } }),
      'PUT /partners/me': (body) => {
        if (String(body.instagram).includes('facebook')) {
          return { status: 400, body: { statusCode: 400, message: ['instagram: Paste an https link from Instagram'] } }
        }
        saved = own({ studioName: String(body.studioName), status: 'draft', cover: null, gallery: [] })
        return { status: 200, body: saved }
      },
    })
    renderApp('/photographer')
    const form = await screen.findByRole('form', { name: 'Studio details' })
    expect(screen.getByText('Save your studio details first, then you can add photos.')).toBeInTheDocument()

    await userEvent.type(within(form).getByLabelText('Studio name'), 'Lens & Light Studio')
    await userEvent.selectOptions(within(form).getByLabelText('District'), 'Ernakulam')
    await userEvent.click(within(form).getByRole('checkbox', { name: 'Drone' }))
    await userEvent.click(within(form).getByRole('button', { name: '+ Add a package' }))
    await userEvent.type(within(form).getByLabelText('Package 1 name'), 'Wedding day')
    await userEvent.type(within(form).getByLabelText('Package 1 price'), '₹45,000')
    await userEvent.click(within(form).getByRole('button', { name: '+ Add a video' }))
    await userEvent.type(within(form).getByLabelText('Video 1 link'), 'https://youtu.be/abc123xyz')

    await userEvent.type(within(form).getByLabelText('Instagram link (optional)'), 'https://facebook.com/x')
    await userEvent.click(within(form).getByRole('button', { name: 'Create my page' }))
    expect(await within(form).findByText('Paste an https link from Instagram')).toBeInTheDocument()

    await userEvent.clear(within(form).getByLabelText('Instagram link (optional)'))
    await userEvent.click(within(form).getByRole('button', { name: 'Create my page' }))
    const put = calls.filter((c) => c.method === 'PUT').at(-1)!
    expect(put.body).toMatchObject({
      studioName: 'Lens & Light Studio',
      district: 'Ernakulam',
      services: ['drone'],
      packages: [{ name: 'Wedding day', price: '₹45,000', details: '' }],
      videos: ['https://youtu.be/abc123xyz'],
    })
    // Saved: the page is hidden until verified, and photos can be added.
    expect(await screen.findByText('Your page is hidden.')).toBeInTheDocument()
    expect(await screen.findByRole('region', { name: 'Photos' })).toBeInTheDocument()
  })

  it('shows a live profile with its address, and uploads then removes a photo', async () => {
    let profile = own({ status: 'live', gallery: [] })
    const calls = mockApi({
      ...signedIn(),
      'GET /partners/me': () => ({ status: 200, body: { profile } }),
      'POST /partners/me/photos': () => {
        profile = own({ status: 'live', gallery: [photo('g9')] })
        return { status: 201, body: photo('g9') }
      },
      'DELETE /partners/me/photos/:id': () => {
        profile = own({ status: 'live', gallery: [] })
        return { status: 204 }
      },
    })
    renderApp('/photographer')
    expect(await screen.findByText('Your page is live.')).toBeInTheDocument()
    const photos = screen.getByRole('region', { name: 'Photos' })

    const input = within(photos).getByLabelText('Portfolio photo files')
    await userEvent.upload(input, new File(['x'], 'a.jpg', { type: 'image/jpeg' }))
    expect(await within(photos).findByRole('img', { name: 'Portfolio photo 1' })).toBeInTheDocument()
    expect(calls.find((c) => c.method === 'POST')!.path).toBe('/partners/me/photos')

    await userEvent.upload(input, new File(['x'], 'doc.pdf', { type: 'application/pdf' }), { applyAccept: false })
    expect(await within(photos).findByText(/use a JPG, PNG or WebP photo/)).toBeInTheDocument()
    expect(calls.filter((c) => c.method === 'POST')).toHaveLength(1)

    await userEvent.click(within(photos).getByRole('button', { name: 'Remove portfolio photo 1' }))
    await waitFor(() => expect(within(photos).queryByRole('img', { name: 'Portfolio photo 1' })).not.toBeInTheDocument())
  })
})

describe('The admin area', () => {
  const people: AdminPhotographer[] = [
    { id: 'p1', studioName: 'Lens & Light Studio', slug: 'lens-and-light-studio', email: 'anu@gmail.com', district: 'Ernakulam', status: 'draft', createdAt: '2026-12-16T10:00:00Z' },
  ]

  it('shows the totals and lets the team approve and hide a photographer', async () => {
    let list = people
    const calls = mockApi({
      ...signedIn(true),
      '/admin/overview': () => ({
        status: 200,
        body: { users: 5, events: { total: 4, published: 1 }, photographers: { total: 1, live: list[0].status === 'live' ? 1 : 0 } },
      }),
      '/admin/photographers': () => ({ status: 200, body: { photographers: list } }),
      '/admin/reviews': () => ({ status: 200, body: { reviews: [] } }),
      'POST /admin/photographers/:id/approve': () => {
        list = [{ ...list[0], status: 'live' }]
        return { status: 200, body: { id: 'p1', status: 'live' } }
      },
      'POST /admin/photographers/:id/hide': () => {
        list = [{ ...list[0], status: 'draft' }]
        return { status: 200, body: { id: 'p1', status: 'draft' } }
      },
    })
    renderApp('/admin')
    const totals = await screen.findByLabelText('Totals')
    expect(within(totals).getAllByRole('definition').map((d) => d.textContent)).toEqual(['5', '4 (1 published)', '1 (0 live)'])
    expect(screen.getByText('Hidden')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Approve Lens & Light Studio' }))
    expect(await screen.findByText('Live')).toBeInTheDocument()
    expect(calls.some((c) => c.method === 'POST' && c.path === '/admin/photographers/p1/approve')).toBe(true)
    expect(within(await screen.findByLabelText('Totals')).getAllByRole('definition')[2]).toHaveTextContent('1 (1 live)')

    await userEvent.click(screen.getByRole('button', { name: 'Hide Lens & Light Studio' }))
    expect(await screen.findByText('Hidden')).toBeInTheDocument()
  })

  it('sends anyone else back to the home page, and shows the link only to the team', async () => {
    mockApi({ ...signedIn(false), '/events': () => ({ status: 200, body: { events: [] } }) })
    renderApp('/admin')
    expect(await screen.findByRole('heading', { name: 'My events' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Admin' })).not.toBeInTheDocument()

    vi.unstubAllGlobals()
    mockApi({ ...signedIn(true), '/events': () => ({ status: 200, body: { events: [] } }) })
    renderApp('/')
    expect(await screen.findByRole('link', { name: 'Admin' })).toHaveAttribute('href', '/admin')
  })
})
