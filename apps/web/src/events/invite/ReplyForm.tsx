import { useState, type FormEvent } from 'react'
import { invitesApi, type Meal, type OwnReply } from '../../api'
import type { Words } from './words'

/**
 * The guest's browser keeps a secret key for this invitation. Sending the reply again with it
 * replaces the first one on the server, so a family that changes its mind is not counted twice.
 * The last reply is kept too, to fill the form in when they come back.
 */
function replyKey(token: string | undefined): string | undefined {
  if (!token) return undefined
  try {
    const k = `replykey:${token}`
    let key = localStorage.getItem(k)
    if (!key) {
      key = crypto.randomUUID()
      localStorage.setItem(k, key)
    }
    return key
  } catch {
    return undefined // private mode: each reply stands alone
  }
}

interface Remembered {
  name: string
  attending: boolean | null
  meal: Meal | null
  adults: string
  children: string
}

function remembered(token: string | undefined): Partial<Remembered> {
  if (!token) return {}
  try {
    return JSON.parse(localStorage.getItem(`replydata:${token}`) ?? '{}') as Partial<Remembered>
  } catch {
    return {}
  }
}

/**
 * D4/D5: the guest's reply. After sending, it thanks them, with a way to
 * answer again.
 */
export function ReplyForm({
  token,
  words: w,
  preview,
  onAnswered,
}: {
  /** The link's token; without one (builder previews) the form can't be sent. */
  token?: string
  words: Words
  /** The host is looking: show the form, but don't send. */
  preview: boolean
  onAnswered: () => void
}) {
  const [done, setDone] = useState<OwnReply | null>(null)
  const [last] = useState(() => remembered(token))
  const [name, setName] = useState(last.name ?? '')
  const [attending, setAttending] = useState<boolean | null>(last.attending ?? null)
  const [meal, setMeal] = useState<Meal | null>(last.meal ?? null)
  const [adults, setAdults] = useState(last.adults ?? '1')
  const [children, setChildren] = useState(last.children ?? '0')
  const [website, setWebsite] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [status, setStatus] = useState<string | null>(null)
  const [sending, setSending] = useState(false)

  if (done) {
    const first = done.name.split(' ')[0]
    return (
      <div className="iv-rsvp iv-rsvp-done" role="status">
        <p className="iv-label">{w.received}</p>
        <h3>{done.attending ? w.thankYou : w.missYou}</h3>
        <p className="iv-rsvp-done-text">{done.attending ? w.seeYou(first) : w.inOurHearts(first)}</p>
        <p className="iv-rsvp-done-note">{w.replaceNote}</p>
        <button type="button" className="iv-btn iv-btn-dark" onClick={() => setDone(null)}>
          {w.changeReply}
        </button>
      </div>
    )
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const found: Record<string, string> = {}
    if (!name.trim()) found.name = w.needName
    if (attending === null) found.attending = w.needAttending
    if (attending && !meal) found.meal = w.needMeal
    if (attending && !(Number.isInteger(Number(adults)) && Number(adults) >= 1 && Number(adults) <= 20)) found.adults = w.needAdults
    if (attending && !(Number.isInteger(Number(children)) && Number(children) >= 0 && Number(children) <= 20)) {
      found.children = w.needChildren
    }
    setErrors(found)
    if (Object.keys(found).length) {
      document.getElementById(`iv-${Object.keys(found)[0]}`)?.focus()
      return
    }
    await send()
  }

  const send = async () => {
    if (preview || !token) {
      setStatus('This is a preview: replies open once the invitation is published.')
      return
    }
    setSending(true)
    setStatus(null)
    try {
      const saved = await invitesApi.reply(token, {
        name: name.trim(),
        attending: !!attending,
        meal: attending ? meal : null,
        adults: attending ? Number(adults) : 0,
        children: attending ? Number(children) : 0,
        ...(website ? { website } : {}),
        ...(replyKey(token) ? { replyKey: replyKey(token) } : {}),
      })
      try {
        localStorage.setItem(`replydata:${token}`, JSON.stringify({ name: name.trim(), attending, meal, adults, children }))
      } catch {
        /* private mode: the form just starts empty next time */
      }
      setDone(saved)
      onAnswered()
    } catch {
      setStatus(w.failed)
    } finally {
      setSending(false)
    }
  }

  return (
    <form className="iv-rsvp" noValidate onSubmit={(e) => void submit(e)} aria-label={w.yourReply}>
      {/* Honeypot: hidden from people, filled in by bots. */}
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
      <div className="iv-rsvp-head">
        <h3 className="iv-rsvp-title">{w.yourReply}</h3>
        <p className="iv-rsvp-sub">{w.fillIn}</p>
      </div>

      <div className={`iv-field${errors.name ? ' has-error' : ''}`}>
        <label htmlFor="iv-name">{w.yourName}</label>
        <input
          id="iv-name"
          type="text"
          autoComplete="name"
          placeholder={w.fullName}
          maxLength={120}
          value={name}
          aria-invalid={!!errors.name}
          onChange={(e) => setName(e.target.value)}
        />
        {errors.name && <small className="iv-error">{errors.name}</small>}
      </div>

      <fieldset className="iv-field">
        <legend>{w.willYouAttend}</legend>
        <div className="iv-choice-row">
          {[
            [true, w.yes],
            [false, w.no],
          ].map(([value, label], i) => (
            <label key={String(value)} className="iv-choice">
              <input
                id={i === 0 ? 'iv-attending' : undefined}
                type="radio"
                name="attending"
                checked={attending === value}
                onChange={() => {
                  setAttending(value as boolean)
                  if (!value) setErrors((er) => ({ ...er, meal: '' }))
                }}
              />
              <span>{label as string}</span>
            </label>
          ))}
        </div>
        {errors.attending && <small className="iv-error">{errors.attending}</small>}
      </fieldset>

      {attending && (
        <fieldset className="iv-field">
          <legend>{w.howMany}</legend>
          <p className="iv-rsvp-hint">{w.howManyHint}</p>
          <div className="iv-count-row">
            <div className={`iv-count${errors.adults ? ' has-error' : ''}`}>
              <label htmlFor="iv-adults">{w.adults}</label>
              <input
                id="iv-adults"
                type="number"
                inputMode="numeric"
                min={1}
                max={20}
                value={adults}
                aria-invalid={!!errors.adults}
                onChange={(e) => setAdults(e.target.value)}
              />
            </div>
            <div className={`iv-count${errors.children ? ' has-error' : ''}`}>
              <label htmlFor="iv-children">{w.children}</label>
              <input
                id="iv-children"
                type="number"
                inputMode="numeric"
                min={0}
                max={20}
                value={children}
                aria-invalid={!!errors.children}
                onChange={(e) => setChildren(e.target.value)}
              />
            </div>
          </div>
          {errors.adults && <small className="iv-error">{errors.adults}</small>}
          {errors.children && <small className="iv-error">{errors.children}</small>}
        </fieldset>
      )}

      {attending && (
        <fieldset className="iv-field">
          <legend>{w.food}</legend>
          <div className="iv-choice-row">
            {(
              [
                ['veg', w.veg],
                ['non_veg', w.nonVeg],
              ] as const
            ).map(([value, label], i) => (
              <label key={value} className="iv-choice">
                <input
                  id={i === 0 ? 'iv-meal' : undefined}
                  type="radio"
                  name="meal"
                  checked={meal === value}
                  onChange={() => setMeal(value)}
                />
                <span>{label}</span>
              </label>
            ))}
          </div>
          {errors.meal && <small className="iv-error">{errors.meal}</small>}
        </fieldset>
      )}

      <button type="submit" className="iv-btn iv-btn-submit" disabled={sending}>
        {sending ? w.sending : w.send}
      </button>
      {status && (
        <p className="iv-form-status" role="alert">
          {status}
        </p>
      )}
    </form>
  )
}
