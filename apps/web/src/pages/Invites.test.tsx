import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Guest } from '../api'
import { registerCounts } from '../events/invites/Register'
import { draft, fn, mockApi, renderApp, testUser } from '../test-utils'

afterEach(() => vi.unstubAllGlobals())

const wedding = () =>
  draft({
    title: 'Revanth weds Athira',
    message: 'Join us for all three days.',
    functions: [fn({ id: 'f1', name: 'Haldi' }), fn({ id: 'f2', name: 'Wedding' }), fn({ id: 'f3', name: 'Reception' })],
  })

const guest = (over: Partial<Guest> = {}): Guest => ({
  id: 'g1',
  name: 'Thomas family',
  message: null,
  createdAt: '2026-12-16T10:00:00Z',
  guestGroup: "Bride's side",
  phone: '98470 12345',
  people: 4,
  notes: null,
  invitedAt: null,
  invitedVia: null,
  ...over,
})

describe('Register book', () => {
  it('adds a guest, sends them the event link on WhatsApp with their message, and keeps the counts', async () => {
    let saved = guest({ message: 'Dear Thomas uncle, please come with the family.' })
    const calls = mockApi({
      '/auth/me': () => ({ status: 200, body: { user: testUser } }),
      'GET /events/:id': () => ({ status: 200, body: wedding() }),
      'GET /events/:id/link': () => ({ status: 200, body: { path: '/revanth-weds-athira-24-01-27', problem: null } }),
      'GET /events/:id/guests': () => ({ status: 200, body: { guests: [guest({ id: 'g0', name: 'Anu', people: 1, guestGroup: 'Friends', phone: null })] } }),
      'POST /events/:id/guests': () => ({ status: 201, body: saved }),
      'PATCH /events/:id/guests/:guestId': (body) => {
        saved = { ...saved, invitedAt: body.invited ? '2026-12-16T12:00:00Z' : null, invitedVia: (body.invitedVia as Guest['invitedVia']) ?? null }
        return { status: 200, body: saved }
      },
    })
    renderApp('/events/e1/edit/register')

    expect(await screen.findByText('Anu')).toBeInTheDocument()
    // The one link of the event, made for the host: to copy or preview.
    const box = screen.getByRole('region', { name: 'Your invitation link' })
    expect(within(box).getByLabelText('Invitation link')).toHaveValue(`${window.location.origin}/revanth-weds-athira-24-01-27`)
    expect(within(box).getByRole('link', { name: 'Preview' })).toHaveAttribute('href', '/revanth-weds-athira-24-01-27')

    await userEvent.click(screen.getByRole('button', { name: '+ Add guest' }))
    const form = screen.getByRole('form', { name: 'Add guest' })
    await userEvent.type(within(form).getByLabelText('Name or family name'), 'Thomas family')
    await userEvent.type(within(form).getByLabelText('Group'), "Bride's side")
    await userEvent.clear(within(form).getByLabelText('Number of people'))
    await userEvent.type(within(form).getByLabelText('Number of people'), '4')
    await userEvent.type(within(form).getByLabelText('Phone (optional)'), '98470 12345')
    // The greeting is shown until they write their own; no link to choose.
    expect(within(form).getByLabelText('WhatsApp message (optional)')).toHaveAttribute(
      'placeholder',
      expect.stringContaining("Dear Thomas family,\n\nYou're warmly invited to Revanth weds Athira."),
    )
    expect(within(form).queryByLabelText('Invite link to send')).not.toBeInTheDocument()
    await userEvent.type(within(form).getByLabelText('WhatsApp message (optional)'), 'Dear Thomas uncle, please come with the family.')
    await userEvent.click(within(form).getByRole('button', { name: 'Add to register' }))

    expect(calls.find((c) => c.method === 'POST')!.body).toEqual({
      name: 'Thomas family',
      guestGroup: "Bride's side",
      phone: '98470 12345',
      notes: '',
      message: 'Dear Thomas uncle, please come with the family.',
      people: 4,
    })

    const card = (await screen.findByRole('heading', { name: /Thomas family/ })).closest('li')!
    // A 10-digit number is sent to WhatsApp as +91: their message, then the link.
    const share = within(card).getByRole('link', { name: 'Share with Thomas family on WhatsApp' })
    const wa = share.getAttribute('href')!
    expect(wa).toMatch(/^https:\/\/wa\.me\/919847012345\?text=/)
    expect(decodeURIComponent(wa.split('text=')[1])).toBe(
      `Dear Thomas uncle, please come with the family.\n\n${window.location.origin}/revanth-weds-athira-24-01-27`,
    )

    const counted = () => within(screen.getByLabelText('Register counts')).getAllByRole('definition').map((d) => d.textContent)
    expect(counted()).toEqual(['2 (5 people)', '0', '2'])

    // Sharing counts as inviting them, on WhatsApp.
    share.addEventListener('click', (e) => e.preventDefault())
    await userEvent.click(share)
    expect(calls.find((c) => c.method === 'PATCH')!.body).toEqual({ invited: true, invitedVia: 'whatsapp' })
    await waitFor(() => expect(counted()).toEqual(['2 (5 people)', '1', '1']))
    expect(within(card).getByLabelText('How Thomas family was invited')).toBeInTheDocument()

    // Filter: only those still to invite.
    await userEvent.click(screen.getByRole('button', { name: /Not yet invited/ }))
    expect(screen.queryByRole('heading', { name: /Thomas family/ })).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /Anu/ })).toBeInTheDocument()
  })

  it('says what the link is waiting for, and offers no sharing until then', async () => {
    mockApi({
      '/auth/me': () => ({ status: 200, body: { user: testUser } }),
      'GET /events/:id': () => ({ status: 200, body: wedding() }),
      'GET /events/:id/link': () => ({ status: 200, body: { path: null, problem: 'Add the date of a function first (step 2), and the link is made for you.' } }),
      'GET /events/:id/guests': () => ({ status: 200, body: { guests: [guest()] } }),
    })
    renderApp('/events/e1/edit/register')
    expect(await screen.findByText(/Add the date of a function first/)).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Share with/ })).not.toBeInTheDocument()
    expect(screen.getByText('The link needs a function date first')).toBeInTheDocument()
  })

  it('counts by group', () => {
    const c = registerCounts([
      guest({ id: 'a', people: 4, guestGroup: 'Friends', invitedAt: '2026-12-16T00:00:00Z' }),
      guest({ id: 'b', people: 2, guestGroup: 'Friends' }),
      guest({ id: 'c', people: 3, guestGroup: null }),
    ])
    expect(c.total).toEqual({ entries: 3, people: 9, invited: 1, toInvite: 2 })
    expect(c.byGroup).toEqual([
      { group: 'Friends', entries: 2, people: 6, invited: 1, toInvite: 1 },
      { group: 'No group', entries: 1, people: 3, invited: 0, toInvite: 1 },
    ])
  })
})
