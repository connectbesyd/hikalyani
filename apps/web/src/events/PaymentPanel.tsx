import { useState } from 'react'
import { ApiError, paymentApi, type PaymentState } from '../api'
import { useAuth } from '../auth'

interface CheckoutResponse {
  razorpay_order_id: string
  razorpay_payment_id: string
  razorpay_signature: string
}
interface CheckoutOptions {
  key: string
  amount: number
  currency: string
  order_id: string
  name: string
  description: string
  prefill?: { email?: string }
  theme?: { color: string }
  handler: (response: CheckoutResponse) => void
  modal?: { ondismiss?: () => void }
}
type RazorpayCtor = new (options: CheckoutOptions) => { open: () => void; on: (event: string, cb: (r: { error?: { description?: string } }) => void) => void }

const SCRIPT = 'https://checkout.razorpay.com/v1/checkout.js'

/** Loads Razorpay's checkout popup script once. */
function loadCheckout(): Promise<RazorpayCtor> {
  const w = window as unknown as { Razorpay?: RazorpayCtor }
  if (w.Razorpay) return Promise.resolve(w.Razorpay)
  return new Promise((resolve, reject) => {
    const s = document.createElement('script')
    s.src = SCRIPT
    s.async = true
    s.onload = () => (w.Razorpay ? resolve(w.Razorpay) : reject(new Error('no checkout')))
    s.onerror = () => reject(new Error('blocked'))
    document.head.appendChild(s)
  })
}

export const rupees = (paise: number) => `₹${(paise / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`

/**
 * Publishing an invitation costs a fixed fee. The amount and the order come from our server;
 * Razorpay's popup takes the payment; our server then checks Razorpay's signature before
 * anything unlocks.
 */
export function PaymentPanel({
  eventId,
  title,
  payment,
  onPaid,
}: {
  eventId: string
  title: string
  payment: PaymentState
  onPaid: () => void
}) {
  const { user } = useAuth()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const pay = async () => {
    setBusy(true)
    setError(null)
    try {
      const [order, Checkout] = await Promise.all([paymentApi.order(eventId), loadCheckout()])
      const box = new Checkout({
        key: order.keyId,
        amount: order.amount,
        currency: order.currency,
        order_id: order.orderId,
        name: 'Hello Kalyani',
        description: `Invitation: ${title}`,
        prefill: { email: user?.email },
        theme: { color: '#111111' },
        handler: (response) => {
          paymentApi
            .verify(eventId, response)
            .then(() => onPaid())
            .catch((e) => setError(e instanceof ApiError ? e.message : 'We could not confirm the payment. If money was taken, refresh in a minute.'))
            .finally(() => setBusy(false))
        },
        modal: { ondismiss: () => setBusy(false) },
      })
      box.on('payment.failed', (r) => {
        setError(r.error?.description ?? 'The payment failed. You were not charged, or it will be refunded. Try again.')
        setBusy(false)
      })
      box.open()
    } catch (e) {
      setError(
        e instanceof ApiError
          ? e.message
          : e instanceof Error && e.message === 'blocked'
            ? 'Could not load the payment window. Turn off any ad blocker for this page and try again.'
            : 'Could not start the payment. Check your connection and try again.',
      )
      setBusy(false)
    }
  }

  return (
    <section className="pay-panel" aria-label="Pay to publish">
      <div>
        <h3>Publish this invitation for {rupees(payment.amount)}</h3>
        <p className="muted">
          One payment per event, by UPI, card or netbanking. You pay once and can change the invitation as often as you like.
        </p>
        {payment.testMode && (
          <p className="dev-hint">
            Test mode: no real money moves. Use UPI id <strong>success@razorpay</strong>, or card <strong>4111 1111 1111 1111</strong> with any future
            expiry and CVV.
          </p>
        )}
      </div>
      <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void pay()}>
        {busy ? 'Waiting for payment…' : `Pay ${rupees(payment.amount)}`}
      </button>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
    </section>
  )
}
