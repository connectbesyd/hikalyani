import { useEffect, useState } from 'react'
import { ApiError, eventPhotographerApi, partnersApi, type EventDetail, type EventPhotographer, type PartnerCard } from '../../api'
import { Stars } from '../../partners/Stars'
import { partnerPath } from '../../partners/partners'

const STATUS_TEXT = {
  pending: 'Waiting for them to accept',
  accepted: 'Accepted: their name shows on your invitation',
  declined: 'Declined',
} as const

/**
 * D14/I8: the host names the photographer who worked on the event. The
 * photographer must accept; then their name shows on the invitation and, after
 * the event, the host can review them.
 */
export function EventPhotographerPage({ event }: { event: EventDetail }) {
  const [data, setData] = useState<EventPhotographer | null>(null)
  const [loadError, setLoadError] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    eventPhotographerApi
      .get(event.id)
      .then(setData)
      .catch(() => setLoadError(true))
  }, [event.id])

  if (loadError) return <p className="error">Could not load this page. Check your connection and refresh.</p>
  if (!data) return <p className="loading">Loading…</p>

  const act = async (action: () => Promise<EventPhotographer>) => {
    setError(null)
    try {
      setData(await action())
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not save. Check your connection.')
    }
  }

  const p = data.photographer
  return (
    <div className="step-body">
      <h2>Photographer</h2>
      <p className="muted">
        Name the photographer who worked on your event. Once they accept, “Photography by …” shows on your invitation, linking to
        their page, and after the event you can review them.
      </p>

      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}

      {p ? (
        <section className="invite-card" aria-label="Your photographer">
          <div className="guest-info">
            <h3>
              <a href={partnerPath(p.slug)} target="_blank" rel="noreferrer">
                {p.studioName}
              </a>
            </h3>
            <p className="guest-meta">
              {p.district}
              <span className={`pill${p.status === 'accepted' ? ' pill-yes' : p.status === 'pending' ? ' pill-warn' : ' pill-muted'}`}>{STATUS_TEXT[p.status]}</span>
            </p>
          </div>
          <div className="invite-actions">
            <button
              type="button"
              className="btn-link danger"
              onClick={() => {
                if (window.confirm(`Remove ${p.studioName} from this event?`)) void act(() => eventPhotographerApi.remove(event.id))
              }}
            >
              Remove
            </button>
          </div>
        </section>
      ) : (
        <p className="empty-inline">No photographer named yet.</p>
      )}

      <Picker current={p?.slug ?? null} onChoose={(slug) => void act(() => eventPhotographerApi.set(event.id, slug))} />

      {p && <ReviewBox eventId={event.id} data={data} onSaved={setData} />}
    </div>
  )
}

/** Search the directory and choose. */
function Picker({ current, onChoose }: { current: string | null; onChoose: (slug: string) => void }) {
  const [q, setQ] = useState('')
  const [results, setResults] = useState<PartnerCard[] | null>(null)

  useEffect(() => {
    let cancelled = false
    const t = setTimeout(() => {
      partnersApi
        .directory({ q: q.trim() })
        .then((r) => !cancelled && setResults(r.partners))
        .catch(() => !cancelled && setResults([]))
    }, q ? 250 : 0)
    return () => {
      cancelled = true
      clearTimeout(t)
    }
  }, [q])

  return (
    <section className="form-section" aria-label="Choose a photographer">
      <h3>{current ? 'Choose a different photographer' : 'Choose a photographer'}</h3>
      <input type="search" placeholder="Search by name or place" aria-label="Search photographers" value={q} onChange={(e) => setQ(e.target.value)} />
      {results && results.length === 0 && <p className="muted">No listed photographers match.</p>}
      <ul className="invite-list">
        {results
          ?.filter((r) => r.slug !== current)
          .map((r) => (
            <li key={r.slug} className="invite-card">
              <div className="guest-info">
                <h3>{r.studioName}</h3>
                <p className="guest-meta">
                  {r.district ?? 'Kerala'}
                  {r.rating && <Stars average={r.rating.average} count={r.rating.count} />}
                </p>
              </div>
              <div className="invite-actions">
                <button type="button" className="btn btn-primary btn-sm" aria-label={`Choose ${r.studioName}`} onClick={() => onChoose(r.slug)}>
                  Choose
                </button>
              </div>
            </li>
          ))}
      </ul>
    </section>
  )
}

/** Stars and a few words, once the event has happened and the photographer accepted. */
function ReviewBox({ eventId, data, onSaved }: { eventId: string; data: EventPhotographer; onSaved: (d: EventPhotographer) => void }) {
  const [rating, setRating] = useState(data.review?.rating ?? 0)
  const [comment, setComment] = useState(data.review?.comment ?? '')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(false)

  if (!data.canReview) {
    return data.reviewNote ? <p className="note">{data.reviewNote}</p> : null
  }

  const save = async () => {
    if (rating < 1) return setError('Choose 1 to 5 stars')
    setBusy(true)
    setError(null)
    setDone(false)
    try {
      onSaved(await eventPhotographerApi.review(eventId, { rating, comment: comment.trim() || null }))
      setDone(true)
    } catch (e) {
      setError(e instanceof ApiError ? (e.fieldErrors.rating ?? e.fieldErrors.comment ?? e.message) : 'Could not save. Check your connection.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form
      className="form-section"
      aria-label="Review your photographer"
      onSubmit={(e) => {
        e.preventDefault()
        void save()
      }}
    >
      <h3>{data.review ? 'Your review' : 'Review your photographer'}</h3>
      <fieldset className="function-picker">
        <legend>Stars</legend>
        <div className="check-row">
          {[1, 2, 3, 4, 5].map((n) => (
            <label key={n} className={`check-chip${rating === n ? ' checked' : ''}`}>
              <input type="radio" name="rating" checked={rating === n} onChange={() => setRating(n)} />
              {n} {n === 1 ? 'star' : 'stars'}
            </label>
          ))}
        </div>
      </fieldset>
      <label htmlFor="review-comment">What was it like? (optional)</label>
      <textarea id="review-comment" rows={4} maxLength={600} value={comment} onChange={(e) => setComment(e.target.value)} />
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      <div className="form-actions">
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {busy ? 'Saving…' : data.review ? 'Update review' : 'Post review'}
        </button>
        {done && (
          <span role="status" className="muted">
            Saved ✓ It shows on their page.
          </span>
        )}
      </div>
    </form>
  )
}
