import { useState, type FormEvent } from 'react'
import { ApiError, partnersApi } from '../api'
import { Field } from '../components/Field'

/** I6: a family writes to the photographer. Only the photographer sees it. */
export function EnquiryForm({ slug, studioName, preview }: { slug: string; studioName: string; preview: boolean }) {
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [message, setMessage] = useState('')
  const [eventDate, setEventDate] = useState('')
  const [website, setWebsite] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [status, setStatus] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [sent, setSent] = useState(false)

  if (sent) {
    return (
      <div className="note" role="status">
        <p>
          <strong>Thank you.</strong> {studioName} has your enquiry and will get back to you on {phone || 'your number'}.
        </p>
        <button type="button" className="btn btn-outline btn-sm" onClick={() => setSent(false)}>
          Send another
        </button>
      </div>
    )
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const found: Record<string, string> = {}
    if (!name.trim()) found.name = 'Please tell us your name'
    if (!/^\+?[\d\s-]{8,20}$/.test(phone.trim())) found.phone = 'Enter a phone number they can call or WhatsApp'
    if (!message.trim()) found.message = 'Please write a message'
    setErrors(found)
    if (Object.keys(found).length) return
    if (preview) {
      setStatus('This is a preview: enquiries open once your page is live.')
      return
    }
    setBusy(true)
    setStatus(null)
    try {
      await partnersApi.enquire(slug, {
        name: name.trim(),
        phone: phone.trim(),
        message: message.trim(),
        eventDate: eventDate || null,
        ...(website ? { website } : {}),
      })
      setSent(true)
    } catch (err) {
      if (err instanceof ApiError && Object.keys(err.fieldErrors).length) setErrors(err.fieldErrors)
      else setStatus(err instanceof ApiError ? err.message : 'Something went wrong. Please check your connection and try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form className="form-section" aria-label="Enquiry form" onSubmit={(e) => void submit(e)} noValidate>
      <input
        type="text"
        name="website"
        className="visually-hidden"
        tabIndex={-1}
        autoComplete="off"
        aria-hidden="true"
        value={website}
        onChange={(e) => setWebsite(e.target.value)}
      />
      <div className="grid-2">
        <Field id="enq-name" label="Your name" error={errors.name}>
          <input id="enq-name" autoComplete="name" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field id="enq-phone" label="Phone / WhatsApp" error={errors.phone}>
          <input id="enq-phone" type="tel" autoComplete="tel" placeholder="+91 98470 12345" value={phone} onChange={(e) => setPhone(e.target.value)} />
        </Field>
      </div>
      <Field id="enq-date" label="Date of your event (optional)" error={errors.eventDate}>
        <input id="enq-date" type="date" value={eventDate} onChange={(e) => setEventDate(e.target.value)} />
      </Field>
      <Field id="enq-message" label="Message" error={errors.message}>
        <textarea id="enq-message" rows={4} maxLength={1000} value={message} onChange={(e) => setMessage(e.target.value)} />
      </Field>
      <div className="form-actions">
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {busy ? 'Sending…' : 'Send enquiry'}
        </button>
      </div>
      {status && (
        <p role="alert" className="error">
          {status}
        </p>
      )}
    </form>
  )
}
