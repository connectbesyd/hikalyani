import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { ApiError, budgetApi, eventLinkApi, eventsApi, guestsApi, publishApi, repliesApi, tasksApi, wishesApi, type ChecklistItem, type EventDetail, type Task } from '../api'
import { CardDownload } from '../events/CardDownload'
import { LifecycleNote } from '../events/LifecycleNote'
import { AppShell } from '../components/AppShell'
import { formatDate } from '../events/eventTypes'
import { CopyLinkButton, inviteUrl, whatsappUrl } from '../events/invites/shared'
import { ATTENTION_TEXT, rupees } from '../events/planner/planner'

interface Numbers {
  guests: number
  invited: number
  replies: number
  attending: number
  people: number
  wishesWaiting: number
  wishesShown: number
  path: string | null
  budgetPaid: number | null
  budgetPlanned: number | null
  budgetTotal: number | null
  tasksOpen: number
  needYou: Task[]
}

/**
 * One event's home: the things to do with it, as big buttons. Editing the
 * invitation page, the guest register, replies, the wishes to approve, and
 * the co-host each open their own page.
 */
export function EventHome() {
  const { id = '' } = useParams()
  const [event, setEvent] = useState<EventDetail | null>(null)
  const [error, setError] = useState<'not-found' | 'failed' | null>(null)
  const [n, setN] = useState<Numbers | null>(null)
  const [checklist, setChecklist] = useState<ChecklistItem[] | null>(null)

  useEffect(() => {
    let cancelled = false
    eventsApi
      .get(id)
      .then((e) => !cancelled && setEvent(e))
      .catch((e) => !cancelled && setError(e instanceof ApiError && e.status === 404 ? 'not-found' : 'failed'))
    // What is left before publishing, for the "getting started" guide.
    publishApi
      .get(id)
      .then((p) => !cancelled && setChecklist(p.checklist))
      .catch(() => undefined)
    // The numbers are a bonus: a failure leaves the buttons without them.
    void Promise.allSettled([guestsApi.list(id), repliesApi.list(id), wishesApi.list(id), eventLinkApi.get(id), budgetApi.get(id), tasksApi.list(id)]).then(
      ([g, r, w, l, bu, ta]) => {
        if (cancelled) return
        setN({
          guests: g.status === 'fulfilled' ? g.value.guests.length : 0,
          invited: g.status === 'fulfilled' ? g.value.guests.filter((x) => x.invitedAt).length : 0,
          replies: r.status === 'fulfilled' ? r.value.counts.replies : 0,
          attending: r.status === 'fulfilled' ? r.value.counts.attending : 0,
          people: r.status === 'fulfilled' ? r.value.counts.people : 0,
          wishesWaiting: w.status === 'fulfilled' ? w.value.counts.pending : 0,
          wishesShown: w.status === 'fulfilled' ? w.value.counts.approved : 0,
          path: l.status === 'fulfilled' ? l.value.path : null,
          budgetPaid: bu.status === 'fulfilled' ? bu.value.summary.paid : null,
          budgetPlanned: bu.status === 'fulfilled' ? bu.value.summary.planned : null,
          budgetTotal: bu.status === 'fulfilled' ? bu.value.total : null,
          tasksOpen: ta.status === 'fulfilled' ? ta.value.counts.open : 0,
          needYou: ta.status === 'fulfilled' ? ta.value.tasks.filter((t) => t.attention) : [],
        })
      },
    )
    return () => {
      cancelled = true
    }
  }, [id])

  if (error) {
    return (
      <AppShell>
        <div className="container page">
          <h1>{error === 'not-found' ? 'Event not found' : 'Could not load the event'}</h1>
          <p className="muted">{error === 'not-found' ? 'It may have been deleted, or it is not yours.' : 'Check your connection and refresh the page.'}</p>
          <Link to="/" className="btn btn-outline">
            ← My events
          </Link>
        </div>
      </AppShell>
    )
  }
  if (!event) {
    return (
      <AppShell>
        <p className="loading">Loading…</p>
      </AppShell>
    )
  }

  const live = event.status === 'published'
  const first = event.functions.map((f) => f.date).filter((d): d is string => !!d).sort()[0] ?? null
  const to = (step: string) => `/events/${event.id}/edit/${step}`
  type Action = { step: string; title: string; detail: string; attention?: boolean }

  const edit: Action = { step: 'details', title: 'Edit invitation page', detail: 'Names, functions, photos and theme' }
  const link: Action = { step: 'publish', title: 'Link and publishing', detail: 'Copy your link, or take it offline' }
  const guests: Action[] = [
    {
      step: 'register',
      title: 'Guest register',
      detail: n ? (n.guests === 0 ? 'Add the people you are inviting' : `${n.guests} listed · ${n.invited} invited`) : 'Your guest list',
    },
    {
      step: 'replies',
      title: 'Replies',
      detail: n ? (n.replies === 0 ? 'No replies yet' : `${n.replies} replies · ${n.people} ${n.people === 1 ? 'person' : 'people'} coming`) : 'Who is coming',
    },
    {
      step: 'wishes',
      title: 'Guest wishes',
      detail: n
        ? n.wishesWaiting > 0
          ? `${n.wishesWaiting} waiting for your approval`
          : n.wishesShown > 0
            ? `${n.wishesShown} on the wall`
            : 'No wishes yet'
        : 'Approve wishes for the wall',
      attention: !!n && n.wishesWaiting > 0,
    },
  ]
  const plan: Action[] = [
    {
      step: 'todo',
      title: 'To-do list',
      detail: !n ? 'Tasks and reminders' : n.needYou.length > 0 ? `${n.needYou.length} need you now · ${n.tasksOpen} to do` : n.tasksOpen === 0 ? 'Nothing to do yet' : `${n.tasksOpen} to do`,
      attention: !!n && n.needYou.length > 0,
    },
    {
      step: 'budget',
      title: 'Budget',
      detail: !n
        ? 'Track what you spend'
        : n.budgetPlanned === null
          ? 'Track what you spend'
          : n.budgetPlanned === 0 && n.budgetTotal === null
            ? 'Nothing added yet'
            : `${rupees(n.budgetPaid ?? 0)} paid${n.budgetTotal !== null ? ` of ${rupees(n.budgetTotal)}` : ` · ${rupees(n.budgetPlanned)} planned`}`,
    },
    { step: 'photographer', title: 'Photographer', detail: 'Credit your photographer and review them' },
    { step: 'media', title: 'Album & live stream', detail: 'Share a stream and your photo album' },
    { step: 'cohosts', title: 'Co-host', detail: 'Let one more person help' },
  ]

  const Card = ({ a }: { a: Action }) => (
    <li>
      <Link to={to(a.step)} className={`hub-card${a.attention ? ' needs-you' : ''}`}>
        <span className="hub-title">{a.title}</span>
        <span className="muted">{a.detail}</span>
        <span className="event-card-action">Open →</span>
      </Link>
    </li>
  )

  // One clear thing to do next, for a live invitation.
  const nextUp: { text: string; step: string; button: string } | null =
    !live || !n
      ? null
      : n.guests === 0
        ? { text: 'Your invitation is live. Next, add the people you want to invite.', step: 'register', button: 'Add your guests' }
        : n.invited < n.guests
          ? { text: `${n.guests - n.invited} of your ${n.guests} guests have not been sent the link yet.`, step: 'register', button: 'Send the link to your guests' }
          : n.wishesWaiting > 0
            ? { text: `${n.wishesWaiting} wish${n.wishesWaiting === 1 ? ' is' : 'es are'} waiting for your approval.`, step: 'wishes', button: 'Approve wishes' }
            : null

  return (
    <AppShell>
      <div className="container page">
        <Link to="/" className="back-link">
          ← My events
        </Link>
        <div className="page-head">
          <div>
            <span className={`badge badge-${event.status}`}>{live ? 'Published' : 'Draft'}</span>
            {event.role === 'cohost' && <span className="badge badge-cohost">You are a co-host</span>}
            <h1>{event.title}</h1>
            <p className="muted">
              {event.typeLabel}
              {first ? ` · ${formatDate(first)}` : ''}
            </p>
          </div>
        </div>

        <LifecycleNote event={event} where="home" />
        {!live && <GettingStarted eventId={event.id} checklist={checklist} />}

        {live && n?.path && (
          <section className="live-card" aria-label="Your invitation link">
            <p className="live-title">
              <span aria-hidden="true">✓</span> Your invitation is live. Share this link with your guests.
            </p>
            <div className="event-link">
              <input readOnly aria-label="Invitation link" value={inviteUrl(n.path)} onFocus={(e) => e.target.select()} />
              <CopyLinkButton path={n.path} />
              <a className="btn btn-outline btn-sm" href={n.path} target="_blank" rel="noreferrer">
                Open
              </a>
              <a
                className="btn btn-whatsapp btn-sm"
                href={whatsappUrl(`You are warmly invited to ${event.title}.\n\n${inviteUrl(n.path)}`)}
                target="_blank"
                rel="noreferrer"
              >
                Share on WhatsApp
              </a>
            </div>
          </section>
        )}

        {nextUp && (
          <section className="next-card" aria-label="What to do next">
            <div>
              <strong>Next step</strong>
              <p>{nextUp.text}</p>
            </div>
            <Link to={to(nextUp.step)} className="btn btn-primary">
              {nextUp.button} →
            </Link>
          </section>
        )}

        {live && n && n.needYou.length > 0 && (
          <section className="note needs-you-note" aria-label="Reminders">
            <strong>Reminders</strong>
            <ul>
              {n.needYou.slice(0, 4).map((t) => (
                <li key={t.id}>
                  <span className={`pill pill-warn${t.attention === 'overdue' ? ' pill-late' : ''}`}>{ATTENTION_TEXT[t.attention!]}</span> {t.title}
                </li>
              ))}
            </ul>
            <Link to={to('todo')} className="btn-link">
              Open the to-do list →
            </Link>
          </section>
        )}

        {live && (
          <>
            <h2 className="hub-group">Invite your guests</h2>
            <ul className="hub-grid">
              {guests.map((a) => (
                <Card key={a.step} a={a} />
              ))}
            </ul>
            <h2 className="hub-group">Plan the day</h2>
            <ul className="hub-grid">
              {plan.map((a) => (
                <Card key={a.step} a={a} />
              ))}
            </ul>
            <h2 className="hub-group">Your invitation</h2>
            <ul className="hub-grid">
              <Card a={edit} />
              <Card a={link} />
            </ul>
          </>
        )}

        {live && <CardDownload eventId={event.id} />}
      </div>
    </AppShell>
  )
}

/**
 * A new invitation: what is left to do, in order, with one big button for the next step.
 * The guest and planning tools open up once the invitation is published.
 */
function GettingStarted({ eventId, checklist }: { eventId: string; checklist: ChecklistItem[] | null }) {
  const to = (step: string) => `/events/${eventId}/edit/${step}`
  const help: Record<string, { todo: string; step: string }> = {
    names: { todo: 'Add the names', step: 'details' },
    date: { todo: 'Add the date', step: 'functions' },
    venue: { todo: 'Add the venue', step: 'functions' },
    photo: { todo: 'Add a main photo', step: 'photos' },
    replyBy: { todo: 'Set the last date to reply', step: 'details' },
  }
  const items = (checklist ?? []).map((i) => ({ ...i, ...help[i.key] }))
  const done = items.filter((i) => i.done).length
  const next = items.find((i) => !i.done)
  const allDone = items.length > 0 && !next

  return (
    <section className="start-card" aria-label="Get your invitation ready">
      <p className="start-kicker">Getting started</p>
      <h2>Let&rsquo;s get your invitation ready</h2>
      <p className="muted">Follow these steps. Each one takes about a minute, and everything you type is saved automatically.</p>
      {checklist ? (
        <>
          <div className="start-progress" role="progressbar" aria-label="Progress" aria-valuemin={0} aria-valuemax={items.length} aria-valuenow={done}>
            <span style={{ width: `${items.length ? (done / items.length) * 100 : 0}%` }} />
          </div>
          <p className="start-count">
            {done} of {items.length} done
          </p>
          <ol className="start-steps">
            {items.map((i) => (
              <li key={i.key} className={i.done ? 'done' : i === next ? 'now' : ''}>
                <span className="start-mark" aria-hidden="true">
                  {i.done ? '✓' : ''}
                </span>
                <span className="start-label">
                  {i.label}
                  {!i.required && !i.done && <span className="muted"> (optional)</span>}
                </span>
                {!i.done && (
                  <Link to={to(i.step)} className="btn-link">
                    {i.todo}
                  </Link>
                )}
              </li>
            ))}
            <li className={allDone ? 'now' : ''}>
              <span className="start-mark" aria-hidden="true" />
              <span className="start-label">Preview and publish your invitation</span>
            </li>
          </ol>
          <Link to={allDone ? to('publish') : to(next?.step ?? 'details')} className="btn btn-primary btn-lg">
            {allDone ? 'Preview & publish →' : `Continue: ${next?.todo ?? 'Edit the invitation'} →`}
          </Link>
        </>
      ) : (
        <p className="muted">Checking what is left…</p>
      )}
      <p className="start-later muted">
        After you publish, you can add your guest list, see replies and wishes, plan the budget and tasks, and invite a co-host or photographer.
      </p>
    </section>
  )
}
