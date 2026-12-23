import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { AdminReview, CreditRequest, Enquiry, EventPhotographer, PartnerPublic } from '../api'
import { draft, mockApi, renderApp, testUser } from '../test-utils'

afterEach(() => vi.unstubAllGlobals())

const signedIn = (isAdmin = false) => ({ '/auth/me': () => ({ status: 200, body: { user: { ...testUser, isAdmin } } }) })
const signedOut = { '/auth/me': () => ({ status: 401, body: { message: 'Unauthorized' } }) }

const profile = (over: Partial<PartnerPublic> = {}): PartnerPublic => ({
  slug: 'lens-and-light-studio',
  studioName: 'Lens & Light Studio',
  ownerName: null,
  phone: null,
  district: 'Ernakulam',
  areas: null,
  services: [],
  about: null,
  packages: [],
  videos: [],
  instagram: null,
  website: null,
  cover: null,
  gallery: [],
  reviews: { average: 0, count: 0, items: [] },
  ...over,
})

describe('The enquiry form on a photographer page', () => {
  it('sends an enquiry with the details, and thanks the family', async () => {
    const calls = mockApi({
      ...signedOut,
      'GET /partners/:slug': () => ({ status: 200, body: profile() }),
      'POST /partners/:slug/enquiries': () => ({ status: 201, body: { received: true } }),
    })
    renderApp('/p/lens-and-light-studio')
    const form = await screen.findByRole('form', { name: 'Enquiry form' })

    await userEvent.click(within(form).getByRole('button', { name: 'Send enquiry' }))
    expect(within(form).getByText('Please tell us your name')).toBeInTheDocument()
    expect(within(form).getByText('Enter a phone number they can call or WhatsApp')).toBeInTheDocument()
    expect(within(form).getByText('Please write a message')).toBeInTheDocument()

    await userEvent.type(within(form).getByLabelText('Your name'), 'Anu Thomas')
    await userEvent.type(within(form).getByLabelText('Phone / WhatsApp'), '+91 98470 12345')
    await userEvent.type(within(form).getByLabelText('Date of your event (optional)'), '2027-01-24')
    await userEvent.type(within(form).getByLabelText('Message'), 'Are you free on 24 January?')
    await userEvent.click(within(form).getByRole('button', { name: 'Send enquiry' }))

    expect(calls.find((c) => c.method === 'POST')).toMatchObject({
      path: '/partners/lens-and-light-studio/enquiries',
      body: { name: 'Anu Thomas', phone: '+91 98470 12345', message: 'Are you free on 24 January?', eventDate: '2027-01-24' },
    })
    expect(await screen.findByRole('status')).toHaveTextContent('Lens & Light Studio has your enquiry')
  })

  it("does not send from the owner's preview", async () => {
    const calls = mockApi({
      ...signedIn(),
      '/partners/me': () => ({ status: 200, body: { profile: { ...profile(), id: 'p1', status: 'draft' } } }),
      'GET /partners/:slug': () => ({ status: 404, body: { message: 'Not available' } }),
    })
    renderApp('/p/lens-and-light-studio')
    const form = await screen.findByRole('form', { name: 'Enquiry form' })
    await userEvent.type(within(form).getByLabelText('Your name'), 'Me')
    await userEvent.type(within(form).getByLabelText('Phone / WhatsApp'), '9847012345')
    await userEvent.type(within(form).getByLabelText('Message'), 'Test')
    await userEvent.click(within(form).getByRole('button', { name: 'Send enquiry' }))
    expect(await within(form).findByRole('alert')).toHaveTextContent('enquiries open once your page is live')
    expect(calls.some((c) => c.method === 'POST')).toBe(false)
  })

  it('shows the reviews with stars and the event they come from', async () => {
    mockApi({
      ...signedOut,
      'GET /partners/:slug': () => ({
        status: 200,
        body: profile({
          reviews: {
            average: 4.5,
            count: 2,
            items: [
              { rating: 5, comment: 'Lovely photos.', by: 'Revanth weds Athira', at: '2027-02-01T10:00:00Z' },
              { rating: 4, comment: null, by: 'Housewarming', at: '2027-01-01T10:00:00Z' },
            ],
          },
        }),
      }),
    })
    renderApp('/p/lens-and-light-studio')
    const reviews = await screen.findByRole('region', { name: 'Reviews' })
    expect(within(reviews).getByRole('img', { name: 'Rated 4.5 out of 5 from 2 reviews' })).toBeInTheDocument()
    expect(within(reviews).getByRole('img', { name: '5 out of 5 stars' })).toBeInTheDocument()
    expect(within(reviews).getByText('Lovely photos.')).toBeInTheDocument()
    expect(within(reviews).getByText('Revanth weds Athira')).toBeInTheDocument()
  })
})

describe("The photographer's inbox", () => {
  const enquiry = (over: Partial<Enquiry> = {}): Enquiry => ({
    id: 'q1',
    name: 'Anu Thomas',
    phone: '+91 98470 12345',
    message: 'Are you free on 24 January?',
    eventDate: '2027-01-24',
    status: 'new',
    createdAt: '2026-12-16T10:00:00Z',
    ...over,
  })

  it('lists enquiries, replies on WhatsApp, marks read and deletes', async () => {
    let list = [enquiry()]
    mockApi({
      ...signedIn(),
      'GET /partners/me/enquiries': () => ({ status: 200, body: { enquiries: list, unread: list.filter((e) => e.status === 'new').length } }),
      'GET /partners/me/requests': () => ({ status: 200, body: { requests: [] } }),
      'PATCH /partners/me/enquiries/:id': (body) => {
        list = list.map((e) => ({ ...e, status: body.status as 'new' | 'read' }))
        return { status: 200, body: list[0] }
      },
      'DELETE /partners/me/enquiries/:id': () => {
        list = []
        return { status: 204 }
      },
    })
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    renderApp('/photographer/inbox')
    const section = await screen.findByRole('region', { name: 'Enquiries' })
    expect(within(section).getByText('1 new')).toBeInTheDocument()
    expect(within(section).getByText('Are you free on 24 January?')).toBeInTheDocument()
    expect(within(section).getByRole('link', { name: 'Reply to Anu Thomas on WhatsApp' }).getAttribute('href')).toMatch(/^https:\/\/wa\.me\/919847012345\?text=/)
    expect(within(section).getByRole('link', { name: 'Call Anu Thomas' })).toHaveAttribute('href', 'tel:+919847012345')

    await userEvent.click(within(section).getByRole('button', { name: "Mark Anu Thomas's enquiry read" }))
    await waitFor(() => expect(within(section).queryByText('1 new')).not.toBeInTheDocument())
    await userEvent.click(within(section).getByRole('button', { name: "Delete Anu Thomas's enquiry" }))
    expect(await within(section).findByText(/No enquiries yet/)).toBeInTheDocument()
  })

  it('shows events that credit the photographer, to accept or decline', async () => {
    let requests: CreditRequest[] = [
      { eventId: 'e1', title: 'Revanth weds Athira', firstDate: '2027-01-24', status: 'pending', albumUrl: null, streamUrl: null, streamStartsAt: null },
    ]
    const calls = mockApi({
      ...signedIn(),
      'GET /partners/me/enquiries': () => ({ status: 200, body: { enquiries: [], unread: 0 } }),
      'GET /partners/me/requests': () => ({ status: 200, body: { requests } }),
      'POST /partners/me/requests/:id/accept': () => {
        requests = [{ ...requests[0], status: 'accepted' }]
        return { status: 204 }
      },
    })
    renderApp('/photographer/inbox')
    const section = await screen.findByRole('region', { name: 'Event credits' })
    expect(within(section).getByText('Waiting for you')).toBeInTheDocument()
    await userEvent.click(within(section).getByRole('button', { name: 'Accept Revanth weds Athira' }))
    expect(await within(section).findByText('Accepted')).toBeInTheDocument()
    expect(calls.some((c) => c.method === 'POST' && c.path === '/partners/me/requests/e1/accept')).toBe(true)
    expect(within(section).queryByRole('button', { name: 'Accept Revanth weds Athira' })).not.toBeInTheDocument()
  })

  it('points a person with no photographer page to create one', async () => {
    mockApi({
      ...signedIn(),
      'GET /partners/me/enquiries': () => ({ status: 404, body: { message: 'You have no photographer page yet.' } }),
      'GET /partners/me/requests': () => ({ status: 404, body: { message: 'You have no photographer page yet.' } }),
    })
    renderApp('/photographer/inbox')
    expect(await screen.findByText(/You have no photographer page yet/)).toBeInTheDocument()
  })
})

describe("An event's photographer", () => {
  const credit = (over: Partial<EventPhotographer> = {}): EventPhotographer => ({
    photographer: null,
    review: null,
    canReview: false,
    reviewNote: null,
    ...over,
  })

  it('chooses a photographer from the directory, then waits for them to accept', async () => {
    let current = credit()
    const calls = mockApi({
      ...signedIn(),
      'GET /events/:id': () => ({ status: 200, body: draft() }),
      'GET /events/:id/photographer': () => ({ status: 200, body: current }),
      'PUT /events/:id/photographer': (body) => {
        current = credit({ photographer: { slug: String(body.slug), studioName: 'Lens & Light Studio', district: 'Ernakulam', status: 'pending' } })
        return { status: 200, body: current }
      },
      'DELETE /events/:id/photographer': () => {
        current = credit()
        return { status: 200, body: current }
      },
      '/partners': () => ({
        status: 200,
        body: { partners: [{ slug: 'lens-and-light-studio', studioName: 'Lens & Light Studio', district: 'Ernakulam', services: [], cover: null, rating: { average: 4.5, count: 2 } }] },
      }),
    })
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    renderApp('/events/e1/edit/photographer')
    await userEvent.click(await screen.findByRole('button', { name: 'Choose Lens & Light Studio' }))
    expect(calls.find((c) => c.method === 'PUT')!.body).toEqual({ slug: 'lens-and-light-studio' })

    const mine = await screen.findByRole('region', { name: 'Your photographer' })
    expect(within(mine).getByText('Waiting for them to accept')).toBeInTheDocument()
    // The photographer already chosen is not offered again.
    expect(screen.queryByRole('button', { name: 'Choose Lens & Light Studio' })).not.toBeInTheDocument()

    await userEvent.click(within(mine).getByRole('button', { name: 'Remove' }))
    expect(await screen.findByText('No photographer named yet.')).toBeInTheDocument()
  })

  it('explains why a review has to wait', async () => {
    mockApi({
      ...signedIn(),
      'GET /events/:id': () => ({ status: 200, body: draft() }),
      'GET /events/:id/photographer': () => ({
        status: 200,
        body: credit({ photographer: { slug: 's', studioName: 'Lens & Light Studio', district: null, status: 'accepted' }, reviewNote: 'You can review after the event has happened.' }),
      }),
      '/partners': () => ({ status: 200, body: { partners: [] } }),
    })
    renderApp('/events/e1/edit/photographer')
    expect(await screen.findByText('You can review after the event has happened.')).toBeInTheDocument()
    expect(screen.queryByRole('form', { name: 'Review your photographer' })).not.toBeInTheDocument()
  })

  it('takes a review once the event has happened', async () => {
    let current = credit({ photographer: { slug: 's', studioName: 'Lens & Light Studio', district: null, status: 'accepted' }, canReview: true })
    const calls = mockApi({
      ...signedIn(),
      'GET /events/:id': () => ({ status: 200, body: draft() }),
      'GET /events/:id/photographer': () => ({ status: 200, body: current }),
      'PUT /events/:id/photographer/review': (body) => {
        current = { ...current, review: { rating: Number(body.rating), comment: (body.comment as string | null) ?? null } }
        return { status: 200, body: current }
      },
      '/partners': () => ({ status: 200, body: { partners: [] } }),
    })
    renderApp('/events/e1/edit/photographer')
    const form = await screen.findByRole('form', { name: 'Review your photographer' })
    await userEvent.click(within(form).getByRole('button', { name: 'Post review' }))
    expect(within(form).getByText('Choose 1 to 5 stars')).toBeInTheDocument()

    await userEvent.click(within(form).getByRole('radio', { name: '5 stars' }))
    await userEvent.type(within(form).getByLabelText('What was it like? (optional)'), 'Lovely photos.')
    await userEvent.click(within(form).getByRole('button', { name: 'Post review' }))
    expect(calls.find((c) => c.method === 'PUT' && c.path.endsWith('/review'))!.body).toEqual({ rating: 5, comment: 'Lovely photos.' })
    expect(await within(form).findByRole('status')).toHaveTextContent('Saved')
    expect(within(form).getByRole('button', { name: 'Update review' })).toBeInTheDocument()
  })
})

describe('Moderating reviews', () => {
  it('lets the team hide and show a review', async () => {
    let list: AdminReview[] = [
      { id: 'r1', studioName: 'Lens & Light Studio', rating: 1, comment: 'Unfair', by: 'Revanth weds Athira', status: 'shown', createdAt: '2027-02-01T10:00:00Z' },
    ]
    mockApi({
      ...signedIn(true),
      '/admin/overview': () => ({ status: 200, body: { users: 1, events: { total: 1, published: 1 }, photographers: { total: 1, live: 1 } } }),
      '/admin/photographers': () => ({ status: 200, body: { photographers: [] } }),
      'GET /admin/reviews': () => ({ status: 200, body: { reviews: list } }),
      'POST /admin/reviews/:id/hide': () => {
        list = [{ ...list[0], status: 'hidden' }]
        return { status: 200, body: { id: 'r1', status: 'hidden' } }
      },
      'POST /admin/reviews/:id/show': () => {
        list = [{ ...list[0], status: 'shown' }]
        return { status: 200, body: { id: 'r1', status: 'shown' } }
      },
    })
    renderApp('/admin')
    const table = await screen.findByRole('table', { name: 'Reviews' })
    expect(within(table).getByText('Unfair')).toBeInTheDocument()
    await userEvent.click(within(table).getByRole('button', { name: 'Hide review of Lens & Light Studio from Revanth weds Athira' }))
    await userEvent.click(await within(table).findByRole('button', { name: 'Show review of Lens & Light Studio from Revanth weds Athira' }))
    expect(await within(table).findByRole('button', { name: /^Hide review/ })).toBeInTheDocument()
  })
})
