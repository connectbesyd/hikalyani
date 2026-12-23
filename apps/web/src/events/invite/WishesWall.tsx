import { useState, type FormEvent } from 'react'
import { invitesApi, type WallWish } from '../../api'
import { Reveal } from './Reveal'
import type { Words } from './words'

/**
 * G: the wishes wall. Guests leave a wish (it waits for the host to approve
 * it); approved wishes are shown here for everyone.
 */
export function WishesWall({
  id,
  slug,
  wishes,
  words: w,
  live,
  preview,
}: {
  id?: string
  /** The page's address; without one (builder previews) a wish can't be sent. */
  slug?: string
  wishes: WallWish[]
  words: Words
  live: boolean
  /** The host is looking: show the form, but don't send. */
  preview: boolean
}) {
  return (
    <section className="iv-wishes-section" id={id} aria-label={w.wishesTitle.join(' ')}>
      <Reveal live={live} className="iv-section-head">
        <p className="iv-label">{w.wishesLabel}</p>
        <h2 className="iv-heading">
          {w.wishesTitle[0]}
          <br />
          {w.wishesTitle[1]}
        </h2>
      </Reveal>

      {wishes.length === 0 ? (
        <p className="iv-wishes-empty">{w.noWishesYet}</p>
      ) : (
        <ul className="iv-wishes-wall">
          {wishes.map((wish, i) => (
            <li key={`${wish.at}-${i}`} className="iv-wish">
              <p className="iv-wish-text">{wish.message}</p>
              <p className="iv-wish-name">{wish.name}</p>
            </li>
          ))}
        </ul>
      )}

      <WishForm slug={slug} words={w} preview={preview} />
    </section>
  )
}

function WishForm({ slug, words: w, preview }: { slug?: string; words: Words; preview: boolean }) {
  const [name, setName] = useState('')
  const [message, setMessage] = useState('')
  const [website, setWebsite] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [status, setStatus] = useState<string | null>(null)
  const [sending, setSending] = useState(false)
  const [sent, setSent] = useState(false)

  if (sent) {
    return (
      <div className="iv-wish-form iv-wish-sent" role="status">
        <p>{w.wishReceived}</p>
        <button type="button" className="iv-btn iv-btn-dark" onClick={() => setSent(false)}>
          {w.wishAnother}
        </button>
      </div>
    )
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const found: Record<string, string> = {}
    if (!name.trim()) found.name = w.needName
    if (!message.trim()) found.message = w.needWish
    setErrors(found)
    if (Object.keys(found).length) return
    if (preview || !slug) {
      setStatus(w.wishPreview)
      return
    }
    setSending(true)
    setStatus(null)
    try {
      await invitesApi.wish(slug, { name: name.trim(), message: message.trim(), ...(website ? { website } : {}) })
      setName('')
      setMessage('')
      setSent(true)
    } catch (err) {
      const text = err instanceof Error ? err.message : ''
      if (text.includes('web links')) setErrors({ message: w.noLinks })
      else setStatus(w.failed)
    } finally {
      setSending(false)
    }
  }

  return (
    <form className="iv-wish-form" aria-label={w.leaveWish} onSubmit={(e) => void submit(e)} noValidate>
      <input
        type="text"
        name="website"
        className="iv-hp"
        tabIndex={-1}
        autoComplete="off"
        aria-hidden="true"
        value={website}
        onChange={(e) => setWebsite(e.target.value)}
      />
      <h3 className="iv-rsvp-title">{w.leaveWish}</h3>
      <div className={`iv-field${errors.name ? ' has-error' : ''}`}>
        <label htmlFor="iv-wish-name">{w.yourName}</label>
        <input
          id="iv-wish-name"
          type="text"
          autoComplete="name"
          placeholder={w.fullName}
          maxLength={80}
          value={name}
          aria-invalid={!!errors.name}
          onChange={(e) => setName(e.target.value)}
        />
        {errors.name && <small className="iv-error">{errors.name}</small>}
      </div>
      <div className={`iv-field${errors.message ? ' has-error' : ''}`}>
        <label htmlFor="iv-wish-message">{w.yourMessage}</label>
        <textarea
          id="iv-wish-message"
          rows={4}
          maxLength={500}
          placeholder={w.wishPlaceholder}
          value={message}
          aria-invalid={!!errors.message}
          onChange={(e) => setMessage(e.target.value)}
        />
        {errors.message && <small className="iv-error">{errors.message}</small>}
      </div>
      <button type="submit" className="iv-btn iv-btn-submit" disabled={sending}>
        {sending ? w.sending : w.sendWish}
      </button>
      {status && (
        <p className="iv-form-status" role="alert">
          {status}
        </p>
      )}
    </form>
  )
}
