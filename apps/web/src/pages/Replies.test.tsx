import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Reply } from '../api'
import { draft, mockApi, renderApp, testUser } from '../test-utils'

afterEach(() => vi.unstubAllGlobals())

const reply = (over: Partial<Reply> = {}): Reply => ({
  id: 'r1',
  name: 'Anu Thomas',
  attending: true,
  meal: 'veg',
  adults: 1,
  children: 0,
  at: '2027-01-02T10:00:00Z',
  duplicate: false,
  ...over,
})

const counts = (list: Reply[]) => {
  const yes = list.filter((r) => r.attending)
  return {
    replies: list.length,
    attending: yes.length,
    notAttending: list.length - yes.length,
    people: yes.reduce((n, r) => n + r.adults + r.children, 0),
    adults: yes.reduce((n, r) => n + r.adults, 0),
    children: yes.reduce((n, r) => n + r.children, 0),
    veg: yes.filter((r) => r.meal === 'veg').reduce((n, r) => n + r.adults + r.children, 0),
    nonVeg: yes.filter((r) => r.meal === 'non_veg').reduce((n, r) => n + r.adults + r.children, 0),
  }
}

function setup(initial: Reply[]) {
  let list = initial
  const calls = mockApi({
    '/auth/me': () => ({ status: 200, body: { user: testUser } }),
    'GET /events/:id': () => ({ status: 200, body: draft({ status: 'published' }) }),
    'GET /events/:id/replies': () => ({ status: 200, body: { replies: list, counts: counts(list) } }),
    'POST /events/:id/replies': (body) => {
      const added = reply({
        id: 'r9',
        name: String(body.name),
        attending: !!body.attending,
        meal: (body.meal as Reply['meal']) ?? null,
        adults: Number(body.adults),
        children: Number(body.children),
      })
      list = [added, ...list]
      return { status: 201, body: added }
    },
    'PATCH /events/:id/replies/:replyId': (body) => {
      list = list.map((r) => (r.id === 'r1' ? { ...r, ...(body as Partial<Reply>), duplicate: false } : r))
      return { status: 200, body: list[0] }
    },
  })
  renderApp('/events/e1/edit/replies')
  return calls
}

describe('Replies: search, fix, add by hand, spreadsheet', () => {
  it('searches by name and links the spreadsheet download', async () => {
    setup([reply(), reply({ id: 'r2', name: 'Biju Joseph', attending: false, meal: null })])
    expect(await screen.findByText('Anu Thomas')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Download as spreadsheet' })).toHaveAttribute('href', '/api/events/e1/replies/export.csv')

    await userEvent.type(screen.getByRole('searchbox', { name: 'Search' }), 'biju')
    expect(screen.queryByText('Anu Thomas')).not.toBeInTheDocument()
    expect(screen.getByText('Biju Joseph')).toBeInTheDocument()
    await userEvent.clear(screen.getByRole('searchbox', { name: 'Search' }))
    await userEvent.type(screen.getByRole('searchbox', { name: 'Search' }), 'zzz')
    expect(screen.getByText('No one matches.')).toBeInTheDocument()
  })

  it('warns about a name that replied twice', async () => {
    setup([reply({ duplicate: true }), reply({ id: 'r2', name: 'anu  thomas', duplicate: true })])
    expect(await screen.findByRole('status')).toHaveTextContent('One name has replied more than once')
    expect(screen.getAllByText('Same name again')).toHaveLength(2)
  })


  it('adds a reply by hand, asking for food only when coming', async () => {
    const calls = setup([reply()])
    await userEvent.click(await screen.findByRole('button', { name: '+ Add a reply' }))
    const form = screen.getByRole('form', { name: 'Add a reply' })
    expect(within(form).queryByText('Food')).not.toBeInTheDocument()

    await userEvent.click(within(form).getByRole('button', { name: 'Add reply' }))
    expect(within(form).getByText('Enter a name')).toBeInTheDocument()
    expect(within(form).getByText('Choose Yes or No')).toBeInTheDocument()

    await userEvent.type(within(form).getByLabelText('Name'), 'Celin George')
    await userEvent.click(within(form).getByRole('radio', { name: 'Yes' }))
    await userEvent.click(within(form).getByRole('button', { name: 'Add reply' }))
    expect(within(form).getByText('Choose Veg or Non-veg')).toBeInTheDocument()
    await userEvent.click(within(form).getByRole('radio', { name: 'Non-veg' }))
    // One adult to start with; the party can be bigger.
    expect(within(form).getByLabelText('Adults')).toHaveValue(1)
    await userEvent.clear(within(form).getByLabelText('Adults'))
    await userEvent.type(within(form).getByLabelText('Adults'), '2')
    await userEvent.type(within(form).getByLabelText('Children'), '3')
    await userEvent.click(within(form).getByRole('button', { name: 'Add reply' }))

    expect(calls.find((c) => c.method === 'POST')!.body).toEqual({
      name: 'Celin George',
      attending: true,
      meal: 'non_veg',
      adults: 2,
      children: 3,
    })
    expect(await screen.findByText('Celin George')).toBeInTheDocument()
    expect(screen.queryByRole('form', { name: 'Add a reply' })).not.toBeInTheDocument()
  })

  it("fixes a reply: changing to not coming sends no food", async () => {
    const calls = setup([reply()])
    await userEvent.click(await screen.findByRole('button', { name: "Edit Anu Thomas's reply" }))
    const form = screen.getByRole('form', { name: "Edit Anu Thomas's reply" })
    expect(within(form).getByLabelText('Name')).toHaveValue('Anu Thomas')
    expect(within(form).getByRole('radio', { name: 'Veg' })).toBeChecked()
    await userEvent.click(within(form).getByRole('radio', { name: 'No' }))
    await userEvent.click(within(form).getByRole('button', { name: 'Save' }))

    expect(calls.find((c) => c.method === 'PATCH')!.body).toEqual({ name: 'Anu Thomas', attending: false, meal: null, adults: 0, children: 0 })
    await waitFor(() => expect(screen.queryByRole('form')).not.toBeInTheDocument())
  })
})
