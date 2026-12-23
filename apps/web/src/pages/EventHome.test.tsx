import { screen, within } from '@testing-library/react'
import { draft, fn, mockApi, renderApp, testUser } from '../test-utils'

afterEach(() => vi.unstubAllGlobals())

function setup(event = draft({ title: 'Revanth weds Athira', functions: [fn({ date: '2027-01-24' })] })) {
  return mockApi({
    '/auth/me': () => ({ status: 200, body: { user: testUser } }),
    'GET /events/:id': () => ({ status: 200, body: event }),
    'GET /events/:id/guests': () => ({
      status: 200,
      body: { guests: [{ id: 'g1', invitedAt: '2026-12-16T10:00:00Z' }, { id: 'g2', invitedAt: null }] },
    }),
    'GET /events/:id/replies': () => ({
      status: 200,
      body: { replies: [], counts: { replies: 3, attending: 2, notAttending: 1, people: 5, adults: 3, children: 2, veg: 1, nonVeg: 1 } },
    }),
    'GET /events/:id/wishes': () => ({ status: 200, body: { wishes: [], counts: { pending: 2, approved: 1 } } }),
    'GET /events/:id/publish': () => ({
      status: 200,
      body: {
        status: event.status,
        path: null,
        canPublish: false,
        checklist: [
          { key: 'names', label: 'Names of the couple', required: true, done: true, step: 'details' },
          { key: 'date', label: 'Date of at least one function', required: true, done: true, step: 'functions' },
          { key: 'venue', label: 'Venue for every function', required: false, done: false, step: 'functions' },
          { key: 'photo', label: 'A main photo', required: false, done: false, step: 'photos' },
          { key: 'replyBy', label: 'Last date to reply', required: false, done: false, step: 'details' },
        ],
      },
    }),
    'GET /events/:id/link': () => ({ status: 200, body: { path: '/revanth-weds-athira-24-01-27', problem: null } }),
    'GET /events/:id/budget': () => ({
      status: 200,
      body: { total: 1000000, expenses: [], summary: { planned: 720000, paid: 150000, toPay: 570000, left: 280000, overBudget: false, byCategory: [] } },
    }),
    'GET /events/:id/tasks': () => ({
      status: 200,
      body: {
        tasks: [
          { id: 't1', title: 'Book the caterer', notes: null, dueDate: '2020-01-01', remindAt: null, done: false, attention: 'overdue' },
          { id: 't2', title: 'Order flowers', notes: null, dueDate: null, remindAt: null, done: false, attention: null },
        ],
        counts: { open: 2, done: 0, needAttention: 1 },
      },
    }),
  })
}

describe("An event's home", () => {
  it('guides a new invitation: what is done, what is next, and the tools wait until it is published', async () => {
    setup()
    renderApp('/events/e1')
    const guide = await screen.findByRole('region', { name: 'Get your invitation ready' })
    expect(await within(guide).findByText('2 of 5 done')).toBeInTheDocument()
    expect(within(guide).getByRole('link', { name: 'Add the venue' })).toHaveAttribute('href', '/events/e1/edit/functions')
    expect(within(guide).getByRole('link', { name: /Continue: Add the venue/ })).toHaveAttribute('href', '/events/e1/edit/functions')
    expect(within(guide).getByText(/After you publish/)).toBeInTheDocument()
    // The guest and planning tools open up once it is live.
    expect(screen.queryByRole('heading', { name: 'Invite your guests' })).not.toBeInTheDocument()
    expect(screen.queryByText('Guest register')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Invitation link')).not.toBeInTheDocument()
  })

  it('groups the tools of a live invitation, with the numbers and one clear next step', async () => {
    setup(draft({ status: 'published', title: 'Revanth weds Athira', functions: [fn({ date: '2027-01-24' })] }))
    renderApp('/events/e1')
    expect(await screen.findByRole('heading', { name: 'Revanth weds Athira' })).toBeInTheDocument()

    const buttons = screen.getAllByRole('link').filter((a) => a.classList.contains('hub-card'))
    expect(buttons.map((a) => [within(a).getByText(/./, { selector: '.hub-title' }).textContent, a.getAttribute('href')])).toEqual([
      ['Guest register', '/events/e1/edit/register'],
      ['Replies', '/events/e1/edit/replies'],
      ['Guest wishes', '/events/e1/edit/wishes'],
      ['To-do list', '/events/e1/edit/todo'],
      ['Budget', '/events/e1/edit/budget'],
      ['Photographer', '/events/e1/edit/photographer'],
      ['Album & live stream', '/events/e1/edit/media'],
      ['Co-host', '/events/e1/edit/cohosts'],
      ['Edit invitation page', '/events/e1/edit/details'],
      ['Link and publishing', '/events/e1/edit/publish'],
    ])
    expect(screen.getByRole('heading', { name: 'Invite your guests' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Plan the day' })).toBeInTheDocument()
    const next = screen.getByRole('region', { name: 'What to do next' })
    expect(within(next).getByText(/1 of your 2 guests have not been sent the link/)).toBeInTheDocument()
    expect(await screen.findByText('2 listed · 1 invited')).toBeInTheDocument()
    expect(screen.getByText('3 replies · 5 people coming')).toBeInTheDocument()
    expect(screen.getByText('2 waiting for your approval')).toBeInTheDocument()
    expect(screen.getByText('₹1,50,000 paid of ₹10,00,000')).toBeInTheDocument()
    expect(screen.getByText('1 need you now · 2 to do')).toBeInTheDocument()
    // The reminders are at the top of the page.
    const reminders = screen.getByRole('region', { name: 'Reminders' })
    expect(within(reminders).getByText('Overdue')).toBeInTheDocument()
    expect(within(reminders).getByText(/Book the caterer/)).toBeInTheDocument()
    expect(within(reminders).getByRole('link', { name: 'Open the to-do list →' })).toHaveAttribute('href', '/events/e1/edit/todo')
  })

  it('shows the link to copy once published', async () => {
    setup(draft({ status: 'published', title: 'Revanth weds Athira' }))
    renderApp('/events/e1')
    expect(await screen.findByLabelText('Invitation link')).toHaveValue(`${window.location.origin}/revanth-weds-athira-24-01-27`)
    expect(screen.getByText('Link and publishing')).toBeInTheDocument()
  })

  it('tells the host when the invitation closed and when the photos go, and that the rest stays', async () => {
    setup(
      draft({
        status: 'published',
        title: 'Revanth weds Athira',
        lifecycle: { lastDate: '2027-01-24', closesOn: '2027-02-23', photosDeleteOn: '2027-03-25', closed: true, photosDue: false, photosDeletedAt: null },
      }),
    )
    renderApp('/events/e1')
    const note = await screen.findByRole('status', { name: 'The invitation has closed' })
    expect(note).toHaveTextContent('Guests could open it until 23 February 2027')
    expect(note).toHaveTextContent('The photos will be deleted on 25 March 2027')
    expect(note).toHaveTextContent('replies, wishes, budget and to-do list stay here')
  })

  it('says when the photos were deleted', async () => {
    setup(
      draft({
        status: 'published',
        lifecycle: { lastDate: '2027-01-24', closesOn: '2027-02-23', photosDeleteOn: '2027-03-25', closed: true, photosDue: true, photosDeletedAt: '2027-03-25T06:00:00Z' },
      }),
    )
    renderApp('/events/e1')
    expect(await screen.findByRole('status', { name: 'This celebration is over' })).toHaveTextContent('photos were deleted on 25 March 2027')
  })

  it('says so for an event that is not yours', async () => {
    mockApi({
      '/auth/me': () => ({ status: 200, body: { user: testUser } }),
      'GET /events/:id': () => ({ status: 404, body: { message: 'Event not found' } }),
      'GET /events/:id/guests': () => ({ status: 404, body: {} }),
      'GET /events/:id/replies': () => ({ status: 404, body: {} }),
      'GET /events/:id/wishes': () => ({ status: 404, body: {} }),
      'GET /events/:id/link': () => ({ status: 404, body: {} }),
    })
    renderApp('/events/e1')
    expect(await screen.findByRole('heading', { name: 'Event not found' })).toBeInTheDocument()
  })
})
