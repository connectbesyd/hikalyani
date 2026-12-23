import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Wish } from '../api'
import { draft, mockApi, renderApp, testUser } from '../test-utils'

afterEach(() => vi.unstubAllGlobals())

const wish = (over: Partial<Wish> = {}): Wish => ({
  id: 'w1',
  name: 'Anu Thomas',
  message: 'God bless you both!',
  at: '2027-01-02T10:00:00Z',
  approved: false,
  ...over,
})

const counts = (list: Wish[]) => ({
  pending: list.filter((w) => !w.approved).length,
  approved: list.filter((w) => w.approved).length,
})

function setup(initial: Wish[], event = draft({ status: 'published' })) {
  let list = initial
  const calls = mockApi({
    '/auth/me': () => ({ status: 200, body: { user: testUser } }),
    'GET /events/:id': () => ({ status: 200, body: event }),
    'GET /events/:id/wishes': () => ({ status: 200, body: { wishes: list, counts: counts(list) } }),
    'PATCH /events/:id/wishes/:wishId': (body) => {
      list = list.map((w) => (w.id === 'w1' ? { ...w, approved: !!body.approved } : w))
      return { status: 200, body: list[0] }
    },
    'DELETE /events/:id/wishes/:wishId': () => {
      list = []
      return { status: 204, body: undefined }
    },
  })
  renderApp('/events/e1/edit/wishes')
  return calls
}

describe('Wishes review', () => {
  it('approves a waiting wish for the wall, takes it off again, and deletes it', async () => {
    const calls = setup([wish(), wish({ id: 'w2', name: 'Biju', message: 'Congratulations!', approved: true })])
    expect(await screen.findByText('God bless you both!')).toBeInTheDocument()
    const numbers = () => within(screen.getByLabelText('Wish counts')).getAllByRole('definition').map((d) => d.textContent)
    expect(numbers()).toEqual(['1', '1'])

    await userEvent.click(screen.getByRole('button', { name: "Approve Anu Thomas's wish" }))
    expect(calls.find((c) => c.method === 'PATCH')).toMatchObject({ path: '/events/e1/wishes/w1', body: { approved: true } })
    await waitFor(() => expect(numbers()).toEqual(['0', '2']))

    await userEvent.click(screen.getByRole('button', { name: "Take Anu Thomas's wish off the wall" }))
    await waitFor(() => expect(numbers()).toEqual(['1', '1']))
    expect(calls.filter((c) => c.method === 'PATCH')[1].body).toEqual({ approved: false })

    vi.spyOn(window, 'confirm').mockReturnValue(true)
    await userEvent.click(screen.getByRole('button', { name: "Delete Anu Thomas's wish" }))
    await waitFor(() => expect(screen.queryByText('God bless you both!')).not.toBeInTheDocument())
  })

  it('filters waiting wishes from those on the wall', async () => {
    setup([wish(), wish({ id: 'w2', name: 'Biju', message: 'Congratulations!', approved: true })])
    await screen.findByText('Congratulations!')
    await userEvent.click(screen.getByRole('button', { name: /^Waiting/ }))
    expect(screen.queryByText('Congratulations!')).not.toBeInTheDocument()
    expect(screen.getByText('God bless you both!')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /^On the wall/ }))
    expect(screen.getByText('Congratulations!')).toBeInTheDocument()
    expect(screen.queryByText('God bless you both!')).not.toBeInTheDocument()
  })

  it('says when there are none, and when the wall is switched off', async () => {
    setup([], draft({ status: 'published', showWishes: false }))
    expect(await screen.findByText(/No wishes yet/)).toBeInTheDocument()
    expect(screen.getByText(/The wishes wall is switched off/)).toBeInTheDocument()
  })
})
