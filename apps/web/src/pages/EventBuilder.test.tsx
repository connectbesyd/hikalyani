import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { draft, fn, mockApi, renderApp, testUser } from '../test-utils'

afterEach(() => vi.unstubAllGlobals())

describe('My events', () => {
  it('lists the drafts and links each to the builder', async () => {
    mockApi({
      '/auth/me': () => ({ status: 200, body: { user: testUser } }),
      'GET /events': () => ({
        status: 200,
        body: {
          events: [
            {
              id: 'e1',
              type: 'wedding',
              typeLabel: 'Wedding',
              status: 'draft',
              title: 'Revanth weds Athira',
              firstDate: '2027-01-24',
              heroUrl: null,
              role: 'owner',
              counts: { replies: 3, attending: 2, notAttending: 1, peopleComing: 5, veg: 1, nonVeg: 1, guests: 4, people: 9, invited: 2, tasksDue: 2 },
              updatedAt: '2026-12-16T10:00:00Z',
            },
          ],
        },
      }),
    })
    renderApp('/')
    const card = await screen.findByRole('link', { name: /Revanth weds Athira/ })
    expect(card).toHaveAttribute('href', '/events/e1')
    expect(within(card).getByText('Draft')).toBeInTheDocument()
    expect(within(card).getByText(/Sun, 24 Jan, 2027/)).toBeInTheDocument()
    expect(within(card).getByText('3 replies: 2 coming (5 people), 1 not · Invited 2 of 4 on your list · 2 tasks need you')).toBeInTheDocument()

    // Only the cards: no totals strip above them.
    expect(screen.queryByLabelText('Overview of all your events')).not.toBeInTheDocument()
  })
})

describe('C1-C3, C16: creating an invitation', () => {
  it('offers three choices; Others covers birthdays, baptism and the rest', async () => {
    mockApi({ '/auth/me': () => ({ status: 200, body: { user: testUser } }) })
    renderApp('/events/new')
    await screen.findByRole('button', { name: 'Wedding' })

    const choices = Array.from(document.querySelectorAll('.type-featured')).map((b) => b.getAttribute('aria-labelledby'))
    expect(choices.map((id) => document.getElementById(id!)!.textContent!.trim())).toEqual(['Wedding', 'Housewarming', 'Others'])
    expect(screen.getByRole('button', { name: 'Others' })).toHaveAccessibleDescription(/Birthdays, baptism/)
  })

  it('creates a wedding with the functions ticked, in the order they happen', async () => {
    const calls = mockApi({
      '/auth/me': () => ({ status: 200, body: { user: testUser } }),
      'POST /events': () => ({ status: 201, body: draft() }),
      'GET /events/:id': () => ({ status: 200, body: draft() }),
    })
    renderApp('/events/new')

    await userEvent.click(await screen.findByRole('button', { name: 'Wedding' }))
    // Wedding is ticked to start with.
    expect(screen.getByRole('checkbox', { name: 'Wedding' })).toBeChecked()
    await userEvent.click(screen.getByRole('checkbox', { name: 'Reception' }))
    await userEvent.click(screen.getByRole('checkbox', { name: 'Engagement' }))

    // None ticked: the button waits.
    for (const name of ['Wedding', 'Reception', 'Engagement']) await userEvent.click(screen.getByRole('checkbox', { name }))
    expect(screen.getByRole('button', { name: /Create wedding invitation/ })).toBeDisabled()
    expect(screen.getByText('Choose at least one function.')).toBeInTheDocument()
    for (const name of ['Wedding', 'Reception', 'Engagement']) await userEvent.click(screen.getByRole('checkbox', { name }))

    await userEvent.click(screen.getByRole('button', { name: /Create wedding invitation/ }))
    expect(calls.find((c) => c.method === 'POST')!.body).toEqual({
      type: 'wedding',
      functions: ['wedding', 'reception', 'engagement'],
    })
    expect(await screen.findByLabelText('Name')).toBeInTheDocument()
  })

  it('creates a housewarming in one click', async () => {
    const calls = mockApi({
      '/auth/me': () => ({ status: 200, body: { user: testUser } }),
      'POST /events': () => ({ status: 201, body: draft({ type: 'housewarming' }) }),
      'GET /events/:id': () => ({ status: 200, body: draft({ type: 'housewarming' }) }),
    })
    renderApp('/events/new')
    await userEvent.click(await screen.findByRole('button', { name: 'Housewarming' }))
    expect(calls.find((c) => c.method === 'POST')!.body).toEqual({ type: 'housewarming' })
    expect(await screen.findByLabelText('Family name')).toBeInTheDocument()
  })

  it('picks a type, then autosaves the names with a live title', async () => {
    let event = draft()
    const calls = mockApi({
      '/auth/me': () => ({ status: 200, body: { user: testUser } }),
      'POST /events': () => ({ status: 201, body: event }),
      'GET /events/:id': () => ({ status: 200, body: event }),
      'PATCH /events/:id': (body) => {
        event = { ...event, ...body }
        event.title = event.name1 && event.name2 ? `${event.name1} weds ${event.name2}` : event.title
        return { status: 200, body: event }
      },
    })
    renderApp('/events/new')

    await userEvent.click(await screen.findByRole('button', { name: 'Wedding' }))
    await userEvent.click(screen.getByRole('button', { name: /Create wedding invitation/ }))
    expect(calls.find((c) => c.method === 'POST')!.body).toEqual({ type: 'wedding', functions: ['wedding'] })

    const name1 = await screen.findByLabelText('Name')
    await userEvent.type(name1, 'Revanth')
    await userEvent.type(screen.getByLabelText("Partner's name"), 'Athira')

    // The preview updates as you type, before anything is saved.
    expect(screen.getByText('Revanth weds Athira', { selector: '.title-preview' })).toBeInTheDocument()

    // Leaving the first field saves it; the second saves after a pause.
    // One request per field, not one per keystroke.
    await waitFor(() => expect(event.name2).toBe('Athira'), { timeout: 3000 })
    const patches = calls.filter((c) => c.method === 'PATCH').map((c) => c.body)
    expect(patches).toEqual([{ name1: 'Revanth' }, { name2: 'Athira' }])
    expect(await screen.findByText('✓ Saved')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: 'Revanth weds Athira' })).toBeInTheDocument()
  })

  it('shows one name field for single-person events, labelled for the type', async () => {
    mockApi({
      '/auth/me': () => ({ status: 200, body: { user: testUser } }),
      'GET /events/:id': () => ({ status: 200, body: draft({ type: 'other', typeLabel: 'Other', title: 'Other' }) }),
    })
    renderApp('/events/e1/edit/details')
    expect(await screen.findByLabelText("Event name")).toBeInTheDocument()
    expect(screen.queryByLabelText("Partner's name")).not.toBeInTheDocument()
  })

  it('has 5 steps, and the event type is changed on the Details step', async () => {
    let event = draft()
    const calls = mockApi({
      '/auth/me': () => ({ status: 200, body: { user: testUser } }),
      'GET /events/:id': () => ({ status: 200, body: event }),
      'PATCH /events/:id': (body) => {
        event = { ...event, ...body }
        return { status: 200, body: event }
      },
    })
    renderApp('/events/e1/edit/details')

    const [steps] = await screen.findAllByRole('list')
    expect(within(steps).getAllByRole('listitem').map((li) => li.textContent?.replace(/^\d|Soon$/g, ''))).toEqual([
      'Details',
      'Functions & venues',
      'Photos',
      'Theme',
      'Preview & publish',
    ])
    // The guest tools and planning pages open up only once the invitation is published.
    for (const name of ['Register book', 'Replies', 'Wishes', 'Photographer', 'Album & live stream', 'Co-host', 'Budget', 'To-do list']) {
      expect(screen.queryByRole('link', { name })).not.toBeInTheDocument()
    }

    expect(screen.getByLabelText("Partner's name")).toBeInTheDocument()
    await userEvent.selectOptions(screen.getByLabelText('Event type'), 'housewarming')

    // Fields switch at once, and the type is saved straight away.
    expect(screen.getByLabelText("Family name")).toBeInTheDocument()
    expect(screen.queryByLabelText("Partner's name")).not.toBeInTheDocument()
    await waitFor(() => expect(calls.some((c) => c.method === 'PATCH' && c.body.type === 'housewarming')).toBe(true))
  })

  it('sets the event date and time on Details, saved to the first function', async () => {
    let event = draft()
    const calls = mockApi({
      '/auth/me': () => ({ status: 200, body: { user: testUser } }),
      'GET /events/:id': () => ({ status: 200, body: event }),
      'PATCH /events/:id/functions/:fid': (body) => {
        const saved = { ...event.functions[0], ...body }
        event = { ...event, functions: [saved] }
        return { status: 200, body: saved }
      },
      'PATCH /events/:id': (body) => {
        event = { ...event, ...body }
        return { status: 200, body: event }
      },
    })
    renderApp('/events/e1/edit/details')

    // The two dates are clearly different fields.
    const eventDate = await screen.findByLabelText('Event date')
    expect(screen.getByLabelText('Last date for guests to reply (optional)')).toBeInTheDocument()
    expect(screen.getByText(/Not the event date/)).toBeInTheDocument()

    await userEvent.type(eventDate, '2027-01-24')
    await userEvent.type(screen.getByLabelText('Starts at'), '10:15')
    await userEvent.tab()
    await waitFor(() => expect(event.functions[0]).toMatchObject({ date: '2027-01-24', startTime: '10:15' }))
    expect(calls.some((c) => c.path === '/events/e1/functions/f1' && c.method === 'PATCH')).toBe(true)

    // A reply date after the event is flagged.
    await userEvent.type(screen.getByLabelText('Last date for guests to reply (optional)'), '2027-02-01')
    expect(await screen.findByText(/This is after the event date/)).toBeInTheDocument()

    // Functions & venues shows the same date.
    await userEvent.click(screen.getByRole('link', { name: 'Next: Functions & venues →' }))
    expect(await screen.findByLabelText('Date')).toHaveValue('2027-01-24')
  })

  it('sends the old "Event type" step address to Details', async () => {
    mockApi({
      '/auth/me': () => ({ status: 200, body: { user: testUser } }),
      'GET /events/:id': () => ({ status: 200, body: draft() }),
    })
    renderApp('/events/e1/edit/type')
    expect(await screen.findByLabelText('Event type')).toBeInTheDocument()
  })

  it("shows the API's error under the field it belongs to", async () => {
    mockApi({
      '/auth/me': () => ({ status: 200, body: { user: testUser } }),
      'GET /events/:id': () => ({ status: 200, body: draft() }),
      'PATCH /events/:id/functions/:fid': () => ({
        status: 400,
        body: { message: ['mapsUrl: Paste a Google Maps link (maps.app.goo.gl/… or google.com/maps/…)'] },
      }),
    })
    renderApp('/events/e1/edit/functions')
    const maps = await screen.findByLabelText('Google Maps link (optional)')
    await userEvent.type(maps, 'https://example.com')
    await userEvent.tab() // blur saves at once

    expect(await screen.findByText(/Paste a Google Maps link/, { selector: '.field-error' })).toBeInTheDocument()
    expect(maps).toHaveAttribute('aria-invalid', 'true')
    expect(screen.getByRole('alert')).toHaveTextContent("Couldn't save")
  })

  it('adds a function, and the last one cannot be removed', async () => {
    let event = draft()
    mockApi({
      '/auth/me': () => ({ status: 200, body: { user: testUser } }),
      'GET /events/:id': () => ({ status: 200, body: event }),
      'POST /events/:id/functions': () => {
        const added = fn({ id: 'f2', name: 'New function' })
        event = { ...event, functions: [...event.functions, added] }
        return { status: 201, body: added }
      },
    })
    renderApp('/events/e1/edit/functions')

    await screen.findByRole('article', { name: 'Function 1' })
    expect(screen.queryByRole('button', { name: 'Remove' })).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: '+ Add another function' }))
    expect(await screen.findByRole('article', { name: 'Function 2' })).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: 'Remove' })).toHaveLength(2)
  })

  it('shows "Event not found" for an event that is not yours', async () => {
    mockApi({
      '/auth/me': () => ({ status: 200, body: { user: testUser } }),
      'GET /events/:id': () => ({ status: 404, body: { message: 'Event not found' } }),
    })
    renderApp('/events/e9/edit/details')
    expect(await screen.findByRole('heading', { name: 'Event not found' })).toBeInTheDocument()
  })
})

describe('The builder menu of a published event', () => {
  const live = () =>
    mockApi({
      '/auth/me': () => ({ status: 200, body: { user: testUser } }),
      'GET /events/:id': () => ({ status: 200, body: draft({ status: 'published', title: 'Revanth weds Athira' }) }),
      'GET /events/:id/guests': () => ({ status: 200, body: { guests: [] } }),
      'GET /events/:id/link': () => ({ status: 200, body: { path: '/revanth-weds-athira-24-01-27', problem: null } }),
      'GET /events/:id/publish': () => ({ status: 200, body: { status: 'published', path: '/revanth-weds-athira-24-01-27', checklist: [], canPublish: true } }),
    })

  it('hides the five set-up steps behind one Edit button', async () => {
    live()
    renderApp('/events/e1/edit/register')
    const nav = await screen.findByRole('complementary', { name: 'Builder steps' })
    expect(within(nav).getByRole('link', { name: /Edit invitation/ })).toHaveAttribute('href', '/events/e1/edit/details')
    expect(within(nav).queryByRole('link', { name: /Preview & publish/ })).not.toBeInTheDocument()
    expect(within(nav).queryByRole('link', { name: /Functions & venues/ })).not.toBeInTheDocument()
    expect(within(nav).getAllByRole('link').map((a) => a.textContent)).toEqual([
      '← My events',
      '✎Edit invitation',
      'Register book',
      'Replies',
      'Wishes',
      'Photographer',
      'Album & live stream',
      'Co-host',
      'Budget',
      'To-do list',
    ])
  })

  it('shows the steps while the host is editing', async () => {
    live()
    renderApp('/events/e1/edit/theme')
    const nav = await screen.findByRole('complementary', { name: 'Builder steps' })
    expect(within(nav).getByRole('link', { name: /Preview & publish/ })).toBeInTheDocument()
    expect(within(nav).queryByRole('link', { name: /Edit invitation/ })).not.toBeInTheDocument()
  })
})
