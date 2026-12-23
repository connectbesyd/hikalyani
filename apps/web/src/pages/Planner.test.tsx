import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Budget, Expense, Task, Tasks } from '../api'
import { rupees } from '../events/planner/planner'
import { draft, mockApi, renderApp, testUser } from '../test-utils'

afterEach(() => vi.unstubAllGlobals())

const signedIn = { '/auth/me': () => ({ status: 200, body: { user: testUser } }) }

const expense = (over: Partial<Expense> = {}): Expense => ({
  id: 'x1',
  category: 'venue',
  title: 'Auditorium',
  vendor: 'Lulu',
  planned: 300000,
  paid: 100000,
  toPay: 200000,
  dueDate: '2027-01-10',
  notes: null,
  ...over,
})

/** The same sums the server makes, so the mock behaves like it. */
const budgetOf = (total: number | null, expenses: Expense[]): Budget => {
  const planned = expenses.reduce((n, e) => n + e.planned, 0)
  const left = total === null ? null : total - planned
  const cats = [...new Set(expenses.map((e) => e.category))]
  return {
    total,
    expenses,
    summary: {
      planned,
      paid: expenses.reduce((n, e) => n + e.paid, 0),
      toPay: expenses.reduce((n, e) => n + e.toPay, 0),
      left,
      overBudget: left !== null && left < 0,
      byCategory: cats.map((category) => ({
        category,
        planned: expenses.filter((e) => e.category === category).reduce((n, e) => n + e.planned, 0),
        paid: expenses.filter((e) => e.category === category).reduce((n, e) => n + e.paid, 0),
      })),
    },
  }
}

describe('Money', () => {
  it('is written the Indian way', () => {
    expect(rupees(125000)).toBe('₹1,25,000')
    expect(rupees(0)).toBe('₹0')
    expect(rupees(10000000)).toBe('₹1,00,00,000')
  })
})

describe('Budget', () => {
  it('shows the totals, sets the budget, adds, edits and deletes a cost', async () => {
    let total: number | null = null
    let list: Expense[] = [expense()]
    const calls = mockApi({
      ...signedIn,
      'GET /events/:id': () => ({ status: 200, body: draft() }),
      'GET /events/:id/budget': () => ({ status: 200, body: budgetOf(total, list) }),
      'PUT /events/:id/budget': (body) => {
        total = body.total as number | null
        return { status: 200, body: budgetOf(total, list) }
      },
      'POST /events/:id/budget/expenses': (body) => {
        const planned = Number(body.planned)
        const paid = Number(body.paid)
        list = [...list, expense({ id: 'x2', title: String(body.title), category: String(body.category), vendor: (body.vendor as string) || null, planned, paid, toPay: Math.max(planned - paid, 0), dueDate: null })]
        return { status: 201, body: budgetOf(total, list) }
      },
      'PATCH /events/:id/budget/expenses/:xid': (body) => {
        list = list.map((e) => (e.id === 'x1' ? { ...e, paid: Number(body.paid), toPay: Math.max(e.planned - Number(body.paid), 0) } : e))
        return { status: 200, body: budgetOf(total, list) }
      },
      'DELETE /events/:id/budget/expenses/:xid': () => {
        list = list.filter((e) => e.id !== 'x2')
        return { status: 200, body: budgetOf(total, list) }
      },
    })
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    renderApp('/events/e1/edit/budget')

    const summary = async () => within(await screen.findByLabelText('Budget summary')).getAllByRole('definition').map((d) => d.textContent)
    expect(await summary()).toEqual(['₹3,00,000', '₹1,00,000', '₹2,00,000'])

    // The total gives a "left" figure.
    await userEvent.type(screen.getByLabelText('Total budget (₹)'), '500000')
    await userEvent.click(screen.getByRole('button', { name: 'Save budget' }))
    await waitFor(async () => expect(await summary()).toEqual(['₹3,00,000', '₹1,00,000', '₹2,00,000', '₹2,00,000']))
    expect(calls.find((c) => c.method === 'PUT')!.body).toEqual({ total: 500000 })
    expect(screen.getByText('Left in budget')).toBeInTheDocument()

    // Add a cost that takes it over.
    await userEvent.click(screen.getByRole('button', { name: '+ Add a cost' }))
    const form = screen.getByRole('form', { name: 'Add a cost' })
    await userEvent.click(within(form).getByRole('button', { name: 'Add cost' }))
    expect(within(form).getByText('Enter what it is for')).toBeInTheDocument()
    await userEvent.type(within(form).getByLabelText('What is it for?'), 'Lunch for 500')
    await userEvent.selectOptions(within(form).getByLabelText('Category'), 'catering')
    await userEvent.type(within(form).getByLabelText('Planned (₹)'), '400000')
    await userEvent.type(within(form).getByLabelText('Paid so far (₹)'), '50000')
    await userEvent.click(within(form).getByRole('button', { name: 'Add cost' }))
    expect(calls.find((c) => c.method === 'POST')!.body).toMatchObject({ category: 'catering', title: 'Lunch for 500', planned: 400000, paid: 50000, dueDate: null })

    expect(await screen.findByRole('status')).toHaveTextContent('more than your budget')
    expect(screen.getByText('Over budget by')).toBeInTheDocument()
    const byCategory = screen.getByRole('table', { name: 'By category' })
    expect(within(byCategory).getByText('Catering')).toBeInTheDocument()

    // Pay more on the first cost.
    await userEvent.click(screen.getByRole('button', { name: 'Edit Auditorium' }))
    const edit = screen.getByRole('form', { name: 'Edit Auditorium' })
    await userEvent.clear(within(edit).getByLabelText('Paid so far (₹)'))
    await userEvent.type(within(edit).getByLabelText('Paid so far (₹)'), '300000')
    await userEvent.click(within(edit).getByRole('button', { name: 'Save' }))
    const costs = await screen.findByRole('table', { name: 'Costs' })
    await waitFor(() => expect(within(within(costs).getByText('Auditorium').closest('tr')!).getByText('Paid')).toBeInTheDocument())

    await userEvent.click(screen.getByRole('button', { name: 'Delete Lunch for 500' }))
    await waitFor(() => expect(within(screen.getByRole('table', { name: 'Costs' })).queryByText('Lunch for 500')).not.toBeInTheDocument())
  })

  it('filters by category', async () => {
    const list = [expense(), expense({ id: 'x2', category: 'catering', title: 'Lunch', planned: 1000, paid: 0, toPay: 1000 })]
    mockApi({
      ...signedIn,
      'GET /events/:id': () => ({ status: 200, body: draft() }),
      'GET /events/:id/budget': () => ({ status: 200, body: budgetOf(null, list) }),
    })
    renderApp('/events/e1/edit/budget')
    await screen.findByRole('table', { name: 'Costs' })
    await userEvent.selectOptions(screen.getByLabelText('Category'), 'catering')
    const costs = screen.getByRole('table', { name: 'Costs' })
    expect(within(costs).getByText('Lunch')).toBeInTheDocument()
    expect(within(costs).queryByText('Auditorium')).not.toBeInTheDocument()
  })

  it('has no comparison without a total, and says so when empty', async () => {
    mockApi({
      ...signedIn,
      'GET /events/:id': () => ({ status: 200, body: draft() }),
      'GET /events/:id/budget': () => ({ status: 200, body: budgetOf(null, []) }),
    })
    renderApp('/events/e1/edit/budget')
    expect(await screen.findByText(/No costs yet/)).toBeInTheDocument()
    expect(screen.queryByText('Left in budget')).not.toBeInTheDocument()
    expect(screen.queryByText('Over budget by')).not.toBeInTheDocument()
  })

  it('shows why a cost was refused', async () => {
    mockApi({
      ...signedIn,
      'GET /events/:id': () => ({ status: 200, body: draft() }),
      'GET /events/:id/budget': () => ({ status: 200, body: budgetOf(null, []) }),
      'POST /events/:id/budget/expenses': () => ({ status: 400, body: { statusCode: 400, message: ['planned: That is more than 10 crore'] } }),
    })
    renderApp('/events/e1/edit/budget')
    await userEvent.click(await screen.findByRole('button', { name: '+ Add a cost' }))
    const form = screen.getByRole('form', { name: 'Add a cost' })
    await userEvent.type(within(form).getByLabelText('What is it for?'), 'Gold')
    await userEvent.type(within(form).getByLabelText('Planned (₹)'), '999999999')
    await userEvent.click(within(form).getByRole('button', { name: 'Add cost' }))
    expect(await within(form).findByText('That is more than 10 crore')).toBeInTheDocument()
  })
})

describe('To-do list', () => {
  const task = (over: Partial<Task> = {}): Task => ({
    id: 't1',
    title: 'Book the caterer',
    notes: null,
    dueDate: null,
    remindAt: null,
    done: false,
    attention: null,
    ...over,
  })
  const countsOf = (tasks: Task[]): Tasks => ({
    tasks,
    counts: { open: tasks.filter((t) => !t.done).length, done: tasks.filter((t) => t.done).length, needAttention: tasks.filter((t) => t.attention).length },
  })

  it('adds a task with a due date and a reminder in India time, then finishes and deletes it', async () => {
    let list: Task[] = []
    const calls = mockApi({
      ...signedIn,
      'GET /events/:id': () => ({ status: 200, body: draft() }),
      'GET /events/:id/tasks': () => ({ status: 200, body: countsOf(list) }),
      'POST /events/:id/tasks': (body) => {
        list = [task({ title: String(body.title), dueDate: (body.dueDate as string) ?? null, remindAt: body.remindAt ? new Date(String(body.remindAt)).toISOString() : null })]
        return { status: 201, body: countsOf(list) }
      },
      'PATCH /events/:id/tasks/:tid': (body) => {
        list = list.map((t) => ({ ...t, done: !!body.done }))
        return { status: 200, body: countsOf(list) }
      },
      'DELETE /events/:id/tasks/:tid': () => {
        list = []
        return { status: 200, body: countsOf(list) }
      },
    })
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    renderApp('/events/e1/edit/todo')
    const form = await screen.findByRole('form', { name: 'Add a task' })
    expect(screen.getByText(/Nothing on your list yet/)).toBeInTheDocument()

    await userEvent.click(within(form).getByRole('button', { name: 'Add task' }))
    expect(within(form).getByText('Enter the task')).toBeInTheDocument()
    await userEvent.type(within(form).getByLabelText('New task'), 'Book the caterer')
    fireEvent.change(within(form).getByLabelText('Due date (optional)'), { target: { value: '2099-01-10' } })
    fireEvent.change(within(form).getByLabelText(/Remind me at/), { target: { value: '2099-01-09T09:00' } })
    await userEvent.click(within(form).getByRole('button', { name: 'Add task' }))
    expect(calls.find((c) => c.method === 'POST')!.body).toEqual({ title: 'Book the caterer', dueDate: '2099-01-10', remindAt: '2099-01-09T09:00:00+05:30' })

    const item = (await screen.findByText('Book the caterer')).closest('li')!
    expect(within(item).getByText(/Due .*10 Jan/)).toBeInTheDocument()
    expect(within(item).getByText(/Reminder 9 Jan, 9:00 am/)).toBeInTheDocument()

    await userEvent.click(within(item).getByRole('checkbox', { name: 'Done: Book the caterer' }))
    expect(calls.find((c) => c.method === 'PATCH')!.body).toEqual({ done: true })
    // Done tasks leave the "to do" view and live under "Done".
    await waitFor(() => expect(screen.getByText(/Everything is done/)).toBeInTheDocument())
    await userEvent.click(screen.getByRole('button', { name: /^Done \(1\)/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Delete Book the caterer' }))
    expect(await screen.findByText(/Nothing on your list yet/)).toBeInTheDocument()
  })

  it('puts what needs the host at the top: overdue, due today and reminders', async () => {
    mockApi({
      ...signedIn,
      'GET /events/:id': () => ({ status: 200, body: draft() }),
      'GET /events/:id/tasks': () => ({
        status: 200,
        body: countsOf([
          task({ id: 'a', title: 'Pay the advance', dueDate: '2020-01-01', attention: 'overdue' }),
          task({ id: 'b', title: 'Call the priest', dueDate: '2026-12-17', attention: 'due-today' }),
          task({ id: 'c', title: 'Order flowers', remindAt: '2026-12-16T03:30:00Z', attention: 'reminder' }),
          task({ id: 'd', title: 'Hire a band' }),
        ]),
      }),
    })
    renderApp('/events/e1/edit/todo')
    const needs = await screen.findByRole('region', { name: 'Needs you now' })
    expect(within(needs).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      'Overdue Pay the advance',
      'Due today Call the priest',
      'Reminder Order flowers',
    ])
    expect(within(screen.getByLabelText('Task counts')).getAllByRole('definition').map((d) => d.textContent)).toEqual(['4', '0', '3'])
  })

  it('adds the starting checklist, and edits a task', async () => {
    let list: Task[] = [task()]
    const calls = mockApi({
      ...signedIn,
      'GET /events/:id': () => ({ status: 200, body: draft() }),
      'GET /events/:id/tasks': () => ({ status: 200, body: countsOf(list) }),
      'POST /events/:id/tasks/suggested': () => {
        list = [...list, task({ id: 's1', title: 'Book the venue' }), task({ id: 's2', title: 'Send the invitations' })]
        return { status: 200, body: countsOf(list) }
      },
      'PATCH /events/:id/tasks/:tid': (body) => {
        list = list.map((t) => (t.id === 't1' ? { ...t, title: String(body.title), dueDate: (body.dueDate as string) ?? null, notes: String(body.notes) || null } : t))
        return { status: 200, body: countsOf(list) }
      },
    })
    renderApp('/events/e1/edit/todo')
    await userEvent.click(await screen.findByRole('button', { name: 'Add a starting checklist' }))
    expect(await screen.findByText('Book the venue')).toBeInTheDocument()
    expect(screen.getByText('Send the invitations')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Edit Book the caterer' }))
    const edit = screen.getByRole('form', { name: 'Edit Book the caterer' })
    await userEvent.clear(within(edit).getByLabelText('Task'))
    await userEvent.type(within(edit).getByLabelText('Task'), 'Book the caterer and a tasting')
    await userEvent.type(within(edit).getByLabelText('Notes'), 'Ask for the menu')
    await userEvent.click(within(edit).getByRole('button', { name: 'Save' }))
    expect(await screen.findByText('Book the caterer and a tasting')).toBeInTheDocument()
    expect(calls.find((c) => c.method === 'PATCH')!.body).toMatchObject({ title: 'Book the caterer and a tasting', notes: 'Ask for the menu', remindAt: null })
  })
})
