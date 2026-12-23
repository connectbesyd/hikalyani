import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { ApiError, partnersApi, type CreditRequest, type Enquiry } from '../api'
import { Field } from '../components/Field'
import { fromIstInput, toIstInput } from '../events/media'
import { AppShell } from '../components/AppShell'
import { formatDate } from '../events/eventTypes'
import { whatsappUrl } from '../events/invites/shared'

/**
 * I6/I7: what the photographer receives: enquiries from families, and hosts who
 * credit them on an event, which they accept ("I worked on this") or decline.
 */
export function PartnerInbox() {
  const [enquiries, setEnquiries] = useState<Enquiry[] | null>(null)
  const [requests, setRequests] = useState<CreditRequest[] | null>(null)
  const [noPage, setNoPage] = useState(false)
  const [loadError, setLoadError] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)

  const load = async () => {
    const [e, r] = await Promise.all([partnersApi.enquiries(), partnersApi.requests()])
    setEnquiries(e.enquiries)
    setRequests(r.requests)
  }

  useEffect(() => {
    load().catch((e) => (e instanceof ApiError && e.status === 404 ? setNoPage(true) : setLoadError(true)))
  }, [])

  const act = async (action: () => Promise<unknown>, failure: string) => {
    setActionError(null)
    try {
      await action()
      await load()
    } catch {
      setActionError(failure)
    }
  }

  const unread = enquiries?.filter((e) => e.status === 'new').length ?? 0

  return (
    <AppShell>
      <div className="container page">
        <Link to="/photographer" className="back-link">
          ← Your photographer page
        </Link>
        <h1>Enquiries and requests</h1>

        {noPage && (
          <p className="note">
            You have no photographer page yet. <Link to="/photographer">Create it</Link> to receive enquiries.
          </p>
        )}
        {loadError && (
          <p role="alert" className="error">
            Could not load. Check your connection and refresh the page.
          </p>
        )}
        {actionError && (
          <p role="alert" className="error">
            {actionError}
          </p>
        )}

        {requests && (
          <section aria-label="Event credits">
            <h2>Events that credit you</h2>
            <p className="muted">
              A host named you as their photographer. Accept if you worked on it: your name then shows on their invitation, and
              they can review you after the event.
            </p>
            {requests.length === 0 && <p className="empty-inline">No requests yet.</p>}
            <ul className="invite-list">
              {requests.map((r) => (
                <li key={r.eventId} className="invite-card">
                  <div className="guest-info">
                    <h3>{r.title}</h3>
                    <p className="guest-meta">
                      {r.firstDate ? formatDate(r.firstDate) : 'Date not set'}
                      <span className={`pill${r.status === 'accepted' ? ' pill-yes' : r.status === 'pending' ? ' pill-warn' : ' pill-muted'}`}>
                        {r.status === 'accepted' ? 'Accepted' : r.status === 'pending' ? 'Waiting for you' : 'Declined'}
                      </span>
                    </p>
                  </div>
                  {r.status === 'accepted' && <LinksForm request={r} onSaved={() => void load()} />}
                  <div className="invite-actions">
                    {r.status !== 'accepted' && (
                      <button type="button" className="btn btn-primary btn-sm" aria-label={`Accept ${r.title}`} onClick={() => void act(() => partnersApi.respond(r.eventId, 'accept'), 'Could not save. Check your connection.')}>
                        Accept
                      </button>
                    )}
                    {r.status !== 'declined' && (
                      <button type="button" className="btn btn-outline btn-sm" aria-label={`Decline ${r.title}`} onClick={() => void act(() => partnersApi.respond(r.eventId, 'decline'), 'Could not save. Check your connection.')}>
                        Decline
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}

        {enquiries && (
          <section aria-label="Enquiries">
            <h2>Enquiries {unread > 0 && <span className="pill pill-warn">{unread} new</span>}</h2>
            {enquiries.length === 0 && <p className="empty-inline">No enquiries yet. They appear here when a family writes from your page.</p>}
            <ul className="invite-list">
              {enquiries.map((e) => (
                <li key={e.id} className={`invite-card wish-card${e.status === 'new' ? ' needs-you' : ''}`}>
                  <div className="guest-info">
                    <p className="wish-message">{e.message}</p>
                    <p className="guest-meta">
                      <strong>{e.name}</strong>
                      <span>{e.phone}</span>
                      {e.eventDate && <span className="muted">Event: {formatDate(e.eventDate)}</span>}
                      <span className="muted">
                        {new Date(e.createdAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}
                      </span>
                    </p>
                  </div>
                  <div className="invite-actions">
                    <a
                      className="btn btn-primary btn-sm"
                      href={whatsappUrl(`Hello ${e.name}, thank you for your enquiry.`, e.phone)}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`Reply to ${e.name} on WhatsApp`}
                    >
                      Reply on WhatsApp
                    </a>
                    <a className="btn btn-outline btn-sm" href={`tel:${e.phone.replace(/[^\d+]/g, '')}`} aria-label={`Call ${e.name}`}>
                      Call
                    </a>
                    <button
                      type="button"
                      className="btn-link"
                      aria-label={e.status === 'new' ? `Mark ${e.name}'s enquiry read` : `Mark ${e.name}'s enquiry unread`}
                      onClick={() => void act(() => partnersApi.setEnquiryStatus(e.id, e.status === 'new' ? 'read' : 'new'), 'Could not save. Check your connection.')}
                    >
                      {e.status === 'new' ? 'Mark read' : 'Mark unread'}
                    </button>
                    <button
                      type="button"
                      className="btn-link danger"
                      aria-label={`Delete ${e.name}'s enquiry`}
                      onClick={() => {
                        if (window.confirm(`Delete ${e.name}'s enquiry?`)) void act(() => partnersApi.deleteEnquiry(e.id), 'Could not delete. Check your connection.')
                      }}
                    >
                      Delete
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </AppShell>
  )
}

/** D9: the album and live stream for an event the photographer accepted. Nothing else of the event is theirs to change. */
function LinksForm({ request: r, onSaved }: { request: CreditRequest; onSaved: () => void }) {
  const [albumUrl, setAlbumUrl] = useState(r.albumUrl ?? '')
  const [streamUrl, setStreamUrl] = useState(r.streamUrl ?? '')
  const [starts, setStarts] = useState(toIstInput(r.streamStartsAt))
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState(false)

  const save = async () => {
    setBusy(true)
    setSaved(false)
    setErrors({})
    try {
      await partnersApi.setLinks(r.eventId, { albumUrl, streamUrl, streamStartsAt: fromIstInput(starts) })
      setSaved(true)
      onSaved()
    } catch (e) {
      setErrors(
        e instanceof ApiError
          ? Object.keys(e.fieldErrors).length
            ? e.fieldErrors
            : { form: e.message }
          : { form: 'Could not save. Check your connection.' },
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <form
      className="form-section"
      aria-label={`Links for ${r.title}`}
      onSubmit={(e) => {
        e.preventDefault()
        void save()
      }}
    >
      <Field id={`album-${r.eventId}`} label="Photo album (Google Drive or Google Photos)" hint="Shown on the invitation from the day of the event, if the host keeps it on." error={errors.albumUrl}>
        <input id={`album-${r.eventId}`} value={albumUrl} placeholder="https://drive.google.com/drive/folders/…" onChange={(e) => setAlbumUrl(e.target.value)} />
      </Field>
      <div className="grid-2">
        <Field id={`stream-${r.eventId}`} label="Live stream (YouTube or Facebook)" error={errors.streamUrl}>
          <input id={`stream-${r.eventId}`} value={streamUrl} placeholder="https://www.youtube.com/watch?v=…" onChange={(e) => setStreamUrl(e.target.value)} />
        </Field>
        <Field id={`starts-${r.eventId}`} label="Stream starts (India time)" error={errors.streamStartsAt}>
          <input id={`starts-${r.eventId}`} type="datetime-local" value={starts} onChange={(e) => setStarts(e.target.value)} />
        </Field>
      </div>
      {errors.form && (
        <p role="alert" className="error">
          {errors.form}
        </p>
      )}
      <div className="form-actions">
        <button type="submit" className="btn btn-primary btn-sm" disabled={busy}>
          {busy ? 'Saving…' : 'Save links'}
        </button>
        {saved && (
          <span role="status" className="muted">
            Saved ✓
          </span>
        )}
      </div>
    </form>
  )
}
