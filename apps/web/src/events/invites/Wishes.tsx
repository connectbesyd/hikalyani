import { useEffect, useState } from 'react'
import { wishesApi, type EventDetail, type Wish } from '../../api'
import { NotPublishedNote } from './shared'

type Filter = 'all' | 'pending' | 'approved'

/**
 * G2/G3: every wish waits here first. Approve the ones that should show on the
 * wishes wall of the invitation, take one off again, or delete it.
 */
export function Wishes({ event }: { event: EventDetail }) {
  const [data, setData] = useState<{ wishes: Wish[]; counts: { pending: number; approved: number } } | null>(null)
  const [loadError, setLoadError] = useState(false)
  const [filter, setFilter] = useState<Filter>('all')
  const [actionError, setActionError] = useState<string | null>(null)

  useEffect(() => {
    wishesApi
      .list(event.id)
      .then(setData)
      .catch(() => setLoadError(true))
  }, [event.id])

  if (loadError) return <p className="error">Could not load the wishes. Check your connection and refresh the page.</p>
  if (!data) return <p className="loading">Loading…</p>

  const act = async (action: () => Promise<unknown>, failure: string) => {
    setActionError(null)
    try {
      await action()
      setData(await wishesApi.list(event.id))
    } catch {
      setActionError(failure)
    }
  }

  const remove = (w: Wish) => {
    if (!window.confirm(`Delete ${w.name}'s wish?`)) return
    void act(() => wishesApi.delete(event.id, w.id), 'Could not delete. Check your connection.')
  }

  const { counts } = data
  const shown = data.wishes.filter((w) => filter === 'all' || w.approved === (filter === 'approved'))

  return (
    <div className="step-body">
      <h2>Wishes</h2>
      <p className="muted">
        Guests can leave a wish on the invitation. Nothing is public until you approve it: approved wishes appear on the
        wishes wall of the page, newest first.
      </p>
      <NotPublishedNote published={event.status === 'published'} />
      {!event.showWishes && (
        <p className="note">
          The wishes wall is switched off, so guests cannot leave wishes. Turn on <strong>Wishes</strong> in the Theme step.
        </p>
      )}

      <dl className="register-counts" aria-label="Wish counts">
        <div>
          <dt>Waiting for you</dt>
          <dd>{counts.pending}</dd>
        </div>
        <div>
          <dt>On the wall</dt>
          <dd>{counts.approved}</dd>
        </div>
      </dl>

      {actionError && (
        <p role="alert" className="error">
          {actionError}
        </p>
      )}

      {data.wishes.length === 0 ? (
        <p className="empty-inline">No wishes yet. They appear here as guests send them.</p>
      ) : (
        <>
          <div role="group" aria-label="Show" className="segmented">
            {(
              [
                ['all', `All (${data.wishes.length})`],
                ['pending', `Waiting (${counts.pending})`],
                ['approved', `On the wall (${counts.approved})`],
              ] as const
            ).map(([key, label]) => (
              <button key={key} type="button" aria-pressed={filter === key} onClick={() => setFilter(key)}>
                {label}
              </button>
            ))}
          </div>
          <ul className="invite-list">
            {shown.map((w) => (
              <li key={w.id} className={`invite-card wish-card${w.approved ? ' is-invited' : ''}`}>
                <div className="guest-info">
                  <p className="wish-message">{w.message}</p>
                  <p className="guest-meta">
                    <strong>{w.name}</strong>
                    <span className="muted">
                      {new Date(w.at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}
                    </span>
                    <span className={`pill${w.approved ? ' pill-yes' : ' pill-warn'}`}>{w.approved ? 'On the wall' : 'Waiting'}</span>
                  </p>
                </div>
                <div className="invite-actions">
                  {w.approved ? (
                    <button
                      type="button"
                      className="btn btn-outline btn-sm"
                      aria-label={`Take ${w.name}'s wish off the wall`}
                      onClick={() => void act(() => wishesApi.review(event.id, w.id, false), 'Could not save. Check your connection.')}
                    >
                      Take off the wall
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      aria-label={`Approve ${w.name}'s wish`}
                      onClick={() => void act(() => wishesApi.review(event.id, w.id, true), 'Could not save. Check your connection.')}
                    >
                      Approve
                    </button>
                  )}
                  <button type="button" className="btn-link danger" aria-label={`Delete ${w.name}'s wish`} onClick={() => remove(w)}>
                    Delete
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}
