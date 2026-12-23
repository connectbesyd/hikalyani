import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { Publish } from '../api'
import { draft, mockApi, renderApp, testUser } from '../test-utils'

afterEach(() => vi.unstubAllGlobals())

const PATH = '/revanth-weds-athira-24-01-27'

const state = (over: Partial<Publish> = {}): Publish => ({
  status: 'draft',
  path: PATH,
  canPublish: true,
  checklist: [
    { key: 'names', label: 'Names of the couple', required: true, done: true, step: 'details' },
    { key: 'date', label: 'Date of at least one function', required: true, done: true, step: 'functions' },
    { key: 'venue', label: 'Venue for every function', required: false, done: false, step: 'functions' },
    { key: 'photo', label: 'A main photo', required: false, done: true, step: 'photos' },
    { key: 'replyBy', label: 'Last date to reply', required: false, done: true, step: 'details' },
  ],
  ...over,
})

describe('Preview & publish', () => {
  it('shows what is ready, publishes, and then offers the link to copy and share', async () => {
    let current = state()
    const calls = mockApi({
      '/auth/me': () => ({ status: 200, body: { user: testUser } }),
      'GET /events/:id': () => ({ status: 200, body: draft({ title: 'Revanth weds Athira' }) }),
      'GET /events/:id/publish': () => ({ status: 200, body: current }),
      'POST /events/:id/publish': () => {
        current = state({ status: 'published' })
        return { status: 200, body: current }
      },
      'DELETE /events/:id/publish': () => {
        current = state()
        return { status: 200, body: current }
      },
    })
    renderApp('/events/e1/edit/publish')

    const list = await screen.findByRole('list', { name: 'Before you publish' })
    expect(within(list).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      '✓Names of the couple',
      '✓Date of at least one function',
      '–Venue for every function (suggested)Fix',
      '✓A main photo',
      '✓Last date to reply',
    ])
    expect(within(list).getByRole('link', { name: 'Fix' })).toHaveAttribute('href', '/events/e1/edit/functions')
    // Before publishing the invitation is shown inside the page, on a phone, and there is no link yet.
    expect(screen.getByRole('complementary', { name: 'Preview on a phone' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Preview as guests see it' })).not.toBeInTheDocument()
    expect(screen.queryByText(new RegExp(PATH))).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Invitation link')).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Publish invitation' }))
    expect(calls.some((c) => c.method === 'POST' && c.path === '/events/e1/publish')).toBe(true)

    const live = await screen.findByRole('region', { name: 'Your invitation is live' })
    expect(within(live).getByLabelText('Invitation link')).toHaveValue(`${window.location.origin}${PATH}`)
    const wa = within(live).getByRole('link', { name: 'Share on WhatsApp' }).getAttribute('href')!
    expect(decodeURIComponent(wa.split('text=')[1])).toBe(
      `You are warmly invited to Revanth weds Athira.\n\n${window.location.origin}${PATH}`,
    )
    // The badge in the header follows.
    expect(screen.getByText('Published')).toBeInTheDocument()

    vi.spyOn(window, 'confirm').mockReturnValue(true)
    await userEvent.click(within(live).getByRole('button', { name: 'Take offline' }))
    expect(await screen.findByRole('button', { name: 'Publish invitation' })).toBeInTheDocument()
    expect(screen.getByText('Draft')).toBeInTheDocument()
  })

  it('will not publish until the needed items are done, and says which', async () => {
    mockApi({
      '/auth/me': () => ({ status: 200, body: { user: testUser } }),
      'GET /events/:id': () => ({ status: 200, body: draft() }),
      'GET /events/:id/publish': () => ({
        status: 200,
        body: state({
          path: null,
          canPublish: false,
          checklist: state().checklist.map((i) => (i.key === 'date' ? { ...i, done: false } : i)),
        }),
      }),
    })
    renderApp('/events/e1/edit/publish')

    expect(await screen.findByRole('button', { name: 'Publish invitation' })).toBeDisabled()
    expect(screen.getByText('Finish: date of at least one function.')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Preview as guests see it' })).not.toBeInTheDocument()
  })

  it('shows why publishing failed', async () => {
    mockApi({
      '/auth/me': () => ({ status: 200, body: { user: testUser } }),
      'GET /events/:id': () => ({ status: 200, body: draft() }),
      'GET /events/:id/publish': () => ({ status: 200, body: state() }),
      'POST /events/:id/publish': () => ({ status: 400, body: { statusCode: 400, message: ['status: Finish these first: Names of the couple'] } }),
    })
    renderApp('/events/e1/edit/publish')
    await userEvent.click(await screen.findByRole('button', { name: 'Publish invitation' }))
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Finish these first'))
  })
})

describe('Paying to publish', () => {
  const unpaid = { required: true, paid: false, amount: 24900, currency: 'INR', testMode: true }

  afterEach(() => {
    delete (window as unknown as { Razorpay?: unknown }).Razorpay
  })

  it('asks for the fee first, and keeps Publish locked until it is paid', async () => {
    mockApi({
      '/auth/me': () => ({ status: 200, body: { user: testUser } }),
      'GET /events/:id': () => ({ status: 200, body: draft({ title: 'Revanth weds Athira' }) }),
      'GET /events/:id/publish': () => ({ status: 200, body: state({ canPublish: false, payment: unpaid }) }),
    })
    renderApp('/events/e1/edit/publish')

    const panel = await screen.findByRole('region', { name: 'Pay to publish' })
    expect(within(panel).getByRole('heading')).toHaveTextContent('Publish this invitation for ₹249')
    expect(within(panel).getByText(/success@razorpay/)).toBeInTheDocument() // test mode hint
    expect(within(panel).getByRole('button', { name: 'Pay ₹249' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'Publish invitation' })).toBeDisabled()
  })

  it('opens Razorpay, has the server check the payment, and then unlocks Publish', async () => {
    let paid = false
    const calls = mockApi({
      '/auth/me': () => ({ status: 200, body: { user: testUser } }),
      'GET /events/:id': () => ({ status: 200, body: draft({ title: 'Revanth weds Athira' }) }),
      'GET /events/:id/publish': () => ({
        status: 200,
        body: state({ canPublish: paid, payment: { ...unpaid, paid } }),
      }),
      'POST /events/:id/payment/order': () => ({
        status: 200,
        body: { orderId: 'order_1', amount: 24900, currency: 'INR', keyId: 'rzp_test_abc' },
      }),
      'POST /events/:id/payment/verify': () => {
        paid = true
        return { status: 200, body: { ...unpaid, paid: true } }
      },
    })
    let opened: { key: string; amount: number; order_id: string } | null = null
    // Razorpay's popup, standing in: "pays" as soon as it opens.
    ;(window as unknown as { Razorpay: unknown }).Razorpay = class {
      o: { key: string; amount: number; order_id: string; handler: (r: object) => void }
      constructor(o: { key: string; amount: number; order_id: string; handler: (r: object) => void }) {
        this.o = o
      }
      on() {}
      open() {
        opened = this.o
        this.o.handler({ razorpay_order_id: 'order_1', razorpay_payment_id: 'pay_1', razorpay_signature: 'sig' })
      }
    }
    renderApp('/events/e1/edit/publish')

    await userEvent.click(await screen.findByRole('button', { name: 'Pay ₹249' }))
    expect(await screen.findByText(/Paid\. You can publish/)).toBeInTheDocument()
    expect(opened).toMatchObject({ key: 'rzp_test_abc', amount: 24900, order_id: 'order_1' })
    expect(calls.find((c) => c.path === '/events/e1/payment/verify')?.body).toEqual({
      razorpay_order_id: 'order_1',
      razorpay_payment_id: 'pay_1',
      razorpay_signature: 'sig',
    })
    expect(screen.queryByRole('region', { name: 'Pay to publish' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Publish invitation' })).toBeEnabled()
  })

  it('shows no payment step when payments are off', async () => {
    mockApi({
      '/auth/me': () => ({ status: 200, body: { user: testUser } }),
      'GET /events/:id': () => ({ status: 200, body: draft({ title: 'Revanth weds Athira' }) }),
      'GET /events/:id/publish': () => ({ status: 200, body: state({ payment: { ...unpaid, required: false } }) }),
    })
    renderApp('/events/e1/edit/publish')
    expect(await screen.findByRole('button', { name: 'Publish invitation' })).toBeEnabled()
    expect(screen.queryByRole('region', { name: 'Pay to publish' })).not.toBeInTheDocument()
  })
})
