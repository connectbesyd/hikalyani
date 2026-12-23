import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Cohosts } from '../api'
import { draft, mockApi, renderApp, testUser } from '../test-utils'

afterEach(() => vi.unstubAllGlobals())

const data = (over: Partial<Cohosts> = {}): Cohosts => ({
  owner: { email: 'owner@gmail.com' },
  me: 'owner@gmail.com',
  isOwner: true,
  cohosts: [],
  max: 1,
  ...over,
})

describe('Co-hosts', () => {
  it('lets the owner add a co-host by email, shows who has not signed in, and removes them', async () => {
    let current = data()
    const calls = mockApi({
      '/auth/me': () => ({ status: 200, body: { user: testUser } }),
      'GET /events/:id': () => ({ status: 200, body: draft() }),
      'GET /events/:id/cohosts': () => ({ status: 200, body: current }),
      'POST /events/:id/cohosts': (body) => {
        current = data({ cohosts: [{ email: String(body.email), joined: false, addedAt: '2026-12-16T10:00:00Z' }] })
        return { status: 201, body: current }
      },
      'DELETE /events/:id/cohosts/:email': () => {
        current = data()
        return { status: 200, body: current }
      },
    })
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    renderApp('/events/e1/edit/cohosts')

    const people = await screen.findByRole('list', { name: 'People who can work on this event' })
    expect(within(people).getByText('owner@gmail.com')).toBeInTheDocument()
    expect(within(people).getByText('Owner')).toBeInTheDocument()

    const form = screen.getByRole('form', { name: 'Add a co-host' })
    expect(within(form).getByRole('button', { name: 'Add co-host' })).toBeDisabled()
    await userEvent.type(within(form).getByLabelText(/Email address/), 'helper@gmail.com')
    await userEvent.click(within(form).getByRole('button', { name: 'Add co-host' }))

    expect(calls.find((c) => c.method === 'POST')!.body).toEqual({ email: 'helper@gmail.com' })
    expect(await within(people).findByText('helper@gmail.com')).toBeInTheDocument()
    expect(within(people).getByText('Has not signed in yet')).toBeInTheDocument()
    // One is the limit: the form gives way to a note until they are removed.
    expect(screen.queryByRole('form', { name: 'Add a co-host' })).not.toBeInTheDocument()
    expect(screen.getByText('To choose someone else, remove the current co-host first.')).toBeInTheDocument()

    await userEvent.click(within(people).getByRole('button', { name: 'Remove' }))
    await waitFor(() => expect(within(people).queryByText('helper@gmail.com')).not.toBeInTheDocument())
    expect(calls.find((c) => c.method === 'DELETE')!.path).toBe('/events/e1/cohosts/helper%40gmail.com')
    expect(await screen.findByRole('form', { name: 'Add a co-host' })).toBeInTheDocument()
  })

  it('shows why an address was refused', async () => {
    mockApi({
      '/auth/me': () => ({ status: 200, body: { user: testUser } }),
      'GET /events/:id': () => ({ status: 200, body: draft() }),
      'GET /events/:id/cohosts': () => ({ status: 200, body: data() }),
      'POST /events/:id/cohosts': () => ({
        status: 400,
        body: { statusCode: 400, message: ['email: That is your own address: you already own this event'] },
      }),
    })
    renderApp('/events/e1/edit/cohosts')
    await userEvent.type(await screen.findByLabelText(/Email address/), 'owner@gmail.com')
    await userEvent.click(screen.getByRole('button', { name: 'Add co-host' }))
    expect(await screen.findByText('That is your own address: you already own this event')).toBeInTheDocument()
  })

  it('shows a co-host no way to add people or delete, only to leave', async () => {
    const calls = mockApi({
      '/auth/me': () => ({ status: 200, body: { user: testUser } }),
      'GET /events/:id': () => ({ status: 200, body: draft({ role: 'cohost' }) }),
      'GET /events/:id/cohosts': () => ({
        status: 200,
        body: data({ me: 'helper@gmail.com', isOwner: false, cohosts: [{ email: 'helper@gmail.com', joined: true, addedAt: '2026-12-16T10:00:00Z' }] }),
      }),
      'DELETE /events/:id/cohosts/:email': () => ({ status: 200, body: { left: true } }),
      'GET /events': () => ({ status: 200, body: { events: [] } }),
    })
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    renderApp('/events/e1/edit/cohosts')

    expect(await screen.findByText('You are a co-host')).toBeInTheDocument()
    expect(screen.queryByRole('form', { name: 'Add a co-host' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Remove' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Delete this event' })).not.toBeInTheDocument()

    await userEvent.click(await screen.findByRole('button', { name: 'Leave this event' }))
    expect(await screen.findByText('No events yet')).toBeInTheDocument()
    expect(calls.some((c) => c.method === 'DELETE' && c.path === '/events/e1/cohosts/helper%40gmail.com')).toBe(true)
  })
})
