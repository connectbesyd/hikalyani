import { useEffect, useState, type Dispatch, type SetStateAction } from 'react'
import { Link } from 'react-router'
import { ApiError, publishApi, type EventDetail, type Publish } from '../api'
import { CardDownload } from './CardDownload'
import { PaymentPanel } from './PaymentPanel'
import { InviteView } from './invite/InviteView'
import { pageFromEvent } from './ThemeStep'
import { CopyLinkButton, inviteUrl, whatsappUrl } from './invites/shared'

type SetEvent = Dispatch<SetStateAction<EventDetail | null>>

/**
 * C11/C15: what is ready, a look at the page as guests will see it, and the
 * Publish button. Once live: the link, ready to copy or send on WhatsApp.
 */
export function PublishStep({ event, setEvent }: { event: EventDetail; setEvent: SetEvent }) {
  const [state, setState] = useState<Publish | null>(null)
  const [loadError, setLoadError] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    publishApi
      .get(event.id)
      .then(setState)
      .catch(() => setLoadError(true))
  }, [event.id])

  const change = async (action: () => Promise<Publish>, failure: string) => {
    setBusy(true)
    setError(null)
    try {
      const next = await action()
      setState(next)
      setEvent((e) => (e ? { ...e, status: next.status } : e))
    } catch (e) {
      setError(e instanceof ApiError ? e.message : failure)
    } finally {
      setBusy(false)
    }
  }

  const takeOffline = () => {
    if (!window.confirm('Take the invitation offline? Guests who open the link will see that it is not available. Replies and your register are kept.')) return
    void change(() => publishApi.unpublish(event.id), 'Could not take it offline. Check your connection.')
  }

  if (loadError) return <p className="error">Could not load this step. Check your connection and refresh the page.</p>
  if (!state) return <p className="loading">Loading…</p>

  const live = state.status === 'published'
  const missing = state.checklist.filter((i) => i.required && !i.done)
  const url = state.path ? inviteUrl(state.path) : ''

  return (
    <div className="step-body">
      <h2>Preview &amp; publish</h2>

      {live && state.path ? (
        <section className="publish-live" aria-label="Your invitation is live">
          <p className="publish-live-title">
            <span aria-hidden="true">✓</span> Your invitation is live
          </p>
          <p className="muted">Anyone with this link can open it and reply.</p>
          <div className="event-link">
            <input readOnly aria-label="Invitation link" value={url} onFocus={(e) => e.target.select()} />
            <CopyLinkButton path={state.path} />
            <a className="btn btn-outline btn-sm" href={state.path} target="_blank" rel="noreferrer">
              Open
            </a>
          </div>
          <div className="form-actions">
            <a
              className="btn btn-primary"
              href={whatsappUrl(`You are warmly invited to ${event.title}.\n\n${url}`)}
              target="_blank"
              rel="noreferrer"
            >
              Share on WhatsApp
            </a>
            <Link to={`/events/${event.id}/edit/register`} className="btn btn-outline">
              Send to your guests one by one
            </Link>
          </div>
          <p className="muted">
            Changes you make to the invitation show on the page straight away. The link stays the same.
          </p>
          <button type="button" className="btn-link danger" disabled={busy} onClick={takeOffline}>
            Take offline
          </button>
        </section>
      ) : (
        <div className="publish-draft">
          <div className="publish-draft-main">
          <p className="muted">Check that everything is ready, look at the invitation on the phone, then publish. Your link appears once it is published.</p>
          <ul className="checklist" aria-label="Before you publish">
            {state.checklist.map((i) => (
              <li key={i.key} className={i.done ? 'done' : i.required ? 'todo' : 'maybe'}>
                <span className="check-mark" aria-hidden="true">
                  {i.done ? '✓' : i.required ? '!' : '–'}
                </span>
                <span className="check-label">
                  {i.label}
                  {!i.done && <span className="muted"> {i.required ? '(needed)' : '(suggested)'}</span>}
                </span>
                {!i.done && (
                  <Link to={`/events/${event.id}/edit/${i.step}`} className="btn-link">
                    Fix
                  </Link>
                )}
              </li>
            ))}
          </ul>

          {state.payment?.required && !state.payment.paid && (
            <PaymentPanel
              eventId={event.id}
              title={event.title}
              payment={state.payment}
              onPaid={() => void publishApi.get(event.id).then(setState)}
            />
          )}
          {state.payment?.required && state.payment.paid && <p className="pay-done">✓ Paid. You can publish whenever you are ready.</p>}

          <div className="form-actions">
            <button
              type="button"
              className="btn btn-primary"
              disabled={busy || !state.canPublish}
              onClick={() => void change(() => publishApi.publish(event.id), 'Could not publish. Check your connection.')}
            >
              {busy ? 'Publishing…' : 'Publish invitation'}
            </button>
          </div>
          {missing.length > 0 && (
            <p className="muted">Finish: {missing.map((i) => i.label.toLowerCase()).join(', ')}.</p>
          )}
          </div>
          <aside className="publish-phone" aria-label="Preview on a phone">
            <p className="theme-preview-label">How guests will see it</p>
            <div className="phone-frame">
              <InviteView frame="phone" page={pageFromEvent(event)} />
            </div>
            <p className="field-hint">Scroll inside the phone to see the whole invitation.</p>
          </aside>
        </div>
      )}
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {live && <CardDownload eventId={event.id} />}
    </div>
  )
}
