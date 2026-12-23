import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { eventsApi, type EventSummary } from '../api'
import { useAuth } from '../auth'
import { AppShell } from '../components/AppShell'
import { formatDate } from '../events/eventTypes'

/** The host's events, as cards: open one for its register, replies, wishes and page editing. */
export function Home() {
  const { isPhotographer } = useAuth()
  const [events, setEvents] = useState<EventSummary[] | null>(null)
  const [error, setError] = useState(false)

  useEffect(() => {
    eventsApi
      .list()
      .then(({ events }) => setEvents(events))
      .catch(() => setError(true))
  }, [])

  return (
    <AppShell>
      <div className="container page">
        <div className="page-head">
          <div>
            <h1>My events</h1>
            <p className="muted">Your invitations, drafts included.</p>
          </div>
          {isPhotographer ? (
            <Link to="/photographer" className="btn btn-primary">
              My photographer page
            </Link>
          ) : (
            <Link to="/events/new" className="btn btn-primary">
              Create your invitation
            </Link>
          )}
        </div>

        {error && (
          <p role="alert" className="error">
            Could not load your events. Refresh the page to try again.
          </p>
        )}
        {events === null && !error && <p className="muted">Loading…</p>}

        {events?.length === 0 && (
          <section className="empty-state">
            <h2>No events yet</h2>
            <p className="muted">Your weddings, housewarmings and other celebrations will be listed here.</p>
            {!isPhotographer && (
              <Link to="/events/new" className="btn btn-primary">
                Create your first invitation
              </Link>
            )}
          </section>
        )}

        {events && events.length > 0 && (
          <ul className="event-grid">
            {events.map((e) => (
              <li key={e.id}>
                <Link to={`/events/${e.id}`} className="event-card">
                  <span className="event-card-photo">
                    {e.heroUrl ? <img src={e.heroUrl} alt="" loading="lazy" /> : <span aria-hidden>No photo yet</span>}
                  </span>
                  <span className={`badge badge-${e.status}`}>{e.status === 'draft' ? 'Draft' : 'Published'}</span>
                  {e.role === 'cohost' && <span className="muted small">Shared with you as co-host</span>}
                  <span className="event-card-title">{e.title}</span>
                  <span className="muted small">
                    {e.typeLabel} · {formatDate(e.firstDate)}
                  </span>
                  <span className="event-card-stats">{statsLine(e)}</span>
                  <span className="event-card-action">Open →</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </AppShell>
  )
}

const statsLine = (e: EventSummary) => {
  const c = e.counts
  const parts = []
  if (c.replies > 0) parts.push(`${c.replies} ${c.replies === 1 ? 'reply' : 'replies'}: ${c.attending} coming (${c.peopleComing} ${c.peopleComing === 1 ? 'person' : 'people'}), ${c.notAttending} not`)
  if (c.guests > 0) parts.push(`Invited ${c.invited} of ${c.guests} on your list`)
  if (c.tasksDue > 0) parts.push(`${c.tasksDue} ${c.tasksDue === 1 ? 'task needs' : 'tasks need'} you`)
  if (parts.length === 0) parts.push(e.status === 'published' ? 'No replies yet' : 'Not published yet')
  return parts.join(' · ')
}

