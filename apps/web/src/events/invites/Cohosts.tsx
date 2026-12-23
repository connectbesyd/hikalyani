import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router'
import { ApiError, cohostsApi, type Cohosts as CohostsData, type EventDetail } from '../../api'
import { Field } from '../../components/Field'

/**
 * E10: co-hosts. The owner adds a person by their Gmail (or any email) address;
 * when they sign in with it, the event appears under their My events.
 */
export function Cohosts({ event }: { event: EventDetail }) {
  const navigate = useNavigate()
  const [data, setData] = useState<CohostsData | null>(null)
  const [loadError, setLoadError] = useState(false)
  const [email, setEmail] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    cohostsApi
      .list(event.id)
      .then(setData)
      .catch(() => setLoadError(true))
  }, [event.id])

  if (loadError) return <p className="error">Could not load the co-host. Check your connection and refresh the page.</p>
  if (!data) return <p className="loading">Loading…</p>

  const add = async () => {
    setBusy(true)
    setError(null)
    try {
      setData(await cohostsApi.add(event.id, email))
      setEmail('')
    } catch (e) {
      setError(
        e instanceof ApiError
          ? (e.fieldErrors.email ?? e.message)
          : 'Could not add the co-host. Check your connection.',
      )
    } finally {
      setBusy(false)
    }
  }

  const remove = async (address: string) => {
    if (!window.confirm(`Remove ${address}? They will no longer see this event.`)) return
    setError(null)
    try {
      setData(await cohostsApi.remove(event.id, address))
    } catch {
      setError('Could not remove. Check your connection.')
    }
  }

  const leave = async (address: string) => {
    if (!window.confirm('Leave this event? You will no longer see it unless the owner adds you again.')) return
    try {
      await cohostsApi.remove(event.id, address)
      navigate('/')
    } catch {
      setError('Could not leave. Check your connection.')
    }
  }

  const me = data.cohosts.find((c) => c.email === data.me)

  return (
    <div className="step-body">
      <h2>Co-host</h2>
      <p className="muted">
        You can add one co-host. They can edit the invitation, manage the guest list and replies, and publish. They cannot
        delete the event or change the co-host.
      </p>

      <ul className="invite-list" aria-label="People who can work on this event">
        <li className="invite-card">
          <div className="guest-main">
            <div className="guest-info">
              <h3>{data.owner.email}</h3>
              <p className="guest-meta">
                <span className="pill">Owner</span>
              </p>
            </div>
          </div>
        </li>
        {data.cohosts.map((c) => (
          <li key={c.email} className="invite-card">
            <div className="guest-main">
              <div className="guest-info">
                <h3>{c.email}</h3>
                <p className="guest-meta">
                  <span className="pill">Co-host</span>
                  {!c.joined && <span className="pill pill-muted">Has not signed in yet</span>}
                </p>
              </div>
            </div>
            {data.isOwner && (
              <div className="invite-actions">
                <button type="button" className="btn-link danger" onClick={() => void remove(c.email)}>
                  Remove
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>

      {data.isOwner && data.cohosts.length >= data.max ? (
        <p className="muted">To choose someone else, remove the current co-host first.</p>
      ) : data.isOwner ? (
        <form
          className="form-section invite-form"
          aria-label="Add a co-host"
          onSubmit={(e) => {
            e.preventDefault()
            void add()
          }}
        >
          <Field
            id="cohost-email"
            label="Email address (e.g. their Gmail)"
            hint="They sign in at Hello Kalyani with this address, and the event appears under My events. We do not email them yet, so tell them."
            error={error ?? undefined}
          >
            <input
              id="cohost-email"
              type="email"
              value={email}
              maxLength={254}
              placeholder="name@gmail.com"
              onChange={(e) => setEmail(e.target.value)}
            />
          </Field>
          <div className="form-actions">
            <button type="submit" className="btn btn-primary" disabled={busy || !email.trim()}>
              {busy ? 'Adding…' : 'Add co-host'}
            </button>
          </div>
        </form>
      ) : (
        <>
          {error && (
            <p role="alert" className="error">
              {error}
            </p>
          )}
          {me && (
            <button type="button" className="btn btn-outline" onClick={() => void leave(me.email)}>
              Leave this event
            </button>
          )}
        </>
      )}
    </div>
  )
}
