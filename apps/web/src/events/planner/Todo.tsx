import { useEffect, useRef, useState } from 'react'
import { ApiError, tasksApi, type EventDetail, type Task, type Tasks } from '../../api'
import { Field } from '../../components/Field'
import { formatDate } from '../eventTypes'
import { fromIstInput, toIstInput } from '../media'
import { ATTENTION_TEXT, reminderText } from './planner'

type Filter = 'open' | 'done' | 'all'

/**
 * E18: the host's to-do list. Each task can have a due date and a reminder; the
 * ones that are late, due today or have a reminder that has come are shown first,
 * here and on the event's home page.
 */
export function TodoPage({ event }: { event: EventDetail }) {
  const [data, setData] = useState<Tasks | null>(null)
  const [loadError, setLoadError] = useState(false)
  const [filter, setFilter] = useState<Filter>('open')
  const [editing, setEditing] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)

  useEffect(() => {
    tasksApi
      .list(event.id)
      .then(setData)
      .catch(() => setLoadError(true))
  }, [event.id])

  useReminderNotifications(event.title, data?.tasks ?? [])

  if (loadError) return <p className="error">Could not load the list. Check your connection and refresh the page.</p>
  if (!data) return <p className="loading">Loading…</p>

  const act = async (action: () => Promise<Tasks>, failure = 'Could not save. Check your connection.') => {
    setActionError(null)
    try {
      setData(await action())
      return true
    } catch {
      setActionError(failure)
      return false
    }
  }

  const needYou = data.tasks.filter((t) => t.attention)
  const shown = data.tasks.filter((t) => filter === 'all' || t.done === (filter === 'done'))

  return (
    <div className="step-body">
      <h2>To-do list</h2>
      <p className="muted">Keep track of what is left to do, with a due date and a reminder for the important things.</p>

      {needYou.length > 0 && (
        <section className="note needs-you-note" aria-label="Needs you now">
          <strong>Needs you now</strong>
          <ul>
            {needYou.map((t) => (
              <li key={t.id}>
                <span className={`pill pill-warn${t.attention === 'overdue' ? ' pill-late' : ''}`}>{ATTENTION_TEXT[t.attention!]}</span> {t.title}
              </li>
            ))}
          </ul>
        </section>
      )}

      <dl className="register-counts" aria-label="Task counts">
        <div>
          <dt>To do</dt>
          <dd>{data.counts.open}</dd>
        </div>
        <div>
          <dt>Done</dt>
          <dd>{data.counts.done}</dd>
        </div>
        <div>
          <dt>Need you now</dt>
          <dd>{data.counts.needAttention}</dd>
        </div>
      </dl>

      <AddForm eventId={event.id} onAdded={setData} />

      <div className="form-actions">
        <button
          type="button"
          className="btn btn-outline btn-sm"
          onClick={() => void act(() => tasksApi.suggested(event.id), 'Could not add the checklist. Check your connection.')}
        >
          Add a starting checklist
        </button>
        <NotifyToggle />
      </div>

      {actionError && (
        <p role="alert" className="error">
          {actionError}
        </p>
      )}

      {data.tasks.length === 0 ? (
        <p className="empty-inline">Nothing on your list yet. Add a task, or start from the checklist.</p>
      ) : (
        <>
          <div role="group" aria-label="Show" className="segmented">
            {(
              [
                ['open', `To do (${data.counts.open})`],
                ['done', `Done (${data.counts.done})`],
                ['all', 'All'],
              ] as const
            ).map(([key, label]) => (
              <button key={key} type="button" aria-pressed={filter === key} onClick={() => setFilter(key)}>
                {label}
              </button>
            ))}
          </div>
          {shown.length === 0 && <p className="muted">{filter === 'open' ? 'Everything is done. 🎉' : 'Nothing here.'}</p>}
          <ul className="task-list">
            {shown.map((t) =>
              editing === t.id ? (
                <li key={t.id}>
                  <EditForm
                    task={t}
                    onSave={async (body) => {
                      if (await act(() => tasksApi.update(event.id, t.id, body))) setEditing(null)
                    }}
                    onCancel={() => setEditing(null)}
                  />
                </li>
              ) : (
                <li key={t.id} className={`task${t.done ? ' is-done' : ''}${t.attention ? ' needs-you' : ''}`}>
                  <label className="task-check">
                    <input
                      type="checkbox"
                      checked={t.done}
                      aria-label={`Done: ${t.title}`}
                      onChange={(e) => void act(() => tasksApi.update(event.id, t.id, { done: e.target.checked }))}
                    />
                  </label>
                  <div className="task-main">
                    <p className="task-title">{t.title}</p>
                    <p className="muted small">
                      {t.dueDate && `Due ${formatDate(t.dueDate)}`}
                      {t.dueDate && t.remindAt && ' · '}
                      {t.remindAt && `Reminder ${reminderText(t.remindAt)}`}
                      {t.attention && <span className={`pill pill-warn${t.attention === 'overdue' ? ' pill-late' : ''}`}>{ATTENTION_TEXT[t.attention]}</span>}
                    </p>
                    {t.notes && <p className="muted small">{t.notes}</p>}
                  </div>
                  <div className="invite-actions">
                    <button type="button" className="btn-link" aria-label={`Edit ${t.title}`} onClick={() => setEditing(t.id)}>
                      Edit
                    </button>
                    <button
                      type="button"
                      className="btn-link danger"
                      aria-label={`Delete ${t.title}`}
                      onClick={() => {
                        if (window.confirm(`Delete “${t.title}”?`)) void act(() => tasksApi.remove(event.id, t.id), 'Could not delete. Check your connection.')
                      }}
                    >
                      Delete
                    </button>
                  </div>
                </li>
              ),
            )}
          </ul>
        </>
      )}
    </div>
  )
}

function AddForm({ eventId, onAdded }: { eventId: string; onAdded: (t: Tasks) => void }) {
  const [title, setTitle] = useState('')
  const [dueDate, setDueDate] = useState('')
  const [remind, setRemind] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const add = async () => {
    if (!title.trim()) return setError('Enter the task')
    setBusy(true)
    setError(null)
    try {
      onAdded(await tasksApi.add(eventId, { title: title.trim(), dueDate: dueDate || null, remindAt: fromIstInput(remind) }))
      setTitle('')
      setDueDate('')
      setRemind('')
    } catch (e) {
      setError(e instanceof ApiError ? (e.fieldErrors.title ?? e.message) : 'Could not add. Check your connection.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <form
      className="form-section"
      aria-label="Add a task"
      onSubmit={(e) => {
        e.preventDefault()
        void add()
      }}
    >
      <Field id="task-title" label="New task" error={error ?? undefined}>
        <input id="task-title" value={title} maxLength={160} placeholder="e.g. Book the caterer" onChange={(e) => setTitle(e.target.value)} />
      </Field>
      <div className="grid-2">
        <Field id="task-due" label="Due date (optional)">
          <input id="task-due" type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
        </Field>
        <Field id="task-remind" label="Remind me at (optional, India time)">
          <input id="task-remind" type="datetime-local" value={remind} onChange={(e) => setRemind(e.target.value)} />
        </Field>
      </div>
      <div className="form-actions">
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {busy ? 'Adding…' : 'Add task'}
        </button>
      </div>
    </form>
  )
}

function EditForm({ task, onSave, onCancel }: { task: Task; onSave: (b: { title: string; notes: string; dueDate: string | null; remindAt: string | null }) => void; onCancel: () => void }) {
  const [title, setTitle] = useState(task.title)
  const [notes, setNotes] = useState(task.notes ?? '')
  const [dueDate, setDueDate] = useState(task.dueDate ?? '')
  const [remind, setRemind] = useState(toIstInput(task.remindAt))
  const [error, setError] = useState<string | null>(null)

  return (
    <form
      className="form-section invite-form"
      aria-label={`Edit ${task.title}`}
      onSubmit={(e) => {
        e.preventDefault()
        if (!title.trim()) return setError('Enter the task')
        onSave({ title: title.trim(), notes, dueDate: dueDate || null, remindAt: fromIstInput(remind) })
      }}
    >
      <Field id={`task-title-${task.id}`} label="Task" error={error ?? undefined}>
        <input id={`task-title-${task.id}`} value={title} maxLength={160} onChange={(e) => setTitle(e.target.value)} />
      </Field>
      <div className="grid-2">
        <Field id={`task-due-${task.id}`} label="Due date">
          <input id={`task-due-${task.id}`} type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
        </Field>
        <Field id={`task-remind-${task.id}`} label="Remind me at (India time)">
          <input id={`task-remind-${task.id}`} type="datetime-local" value={remind} onChange={(e) => setRemind(e.target.value)} />
        </Field>
      </div>
      <Field id={`task-notes-${task.id}`} label="Notes">
        <input id={`task-notes-${task.id}`} value={notes} maxLength={500} onChange={(e) => setNotes(e.target.value)} />
      </Field>
      <div className="form-actions">
        <button type="submit" className="btn btn-primary">
          Save
        </button>
        <button type="button" className="btn btn-outline" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  )
}

const NOTIFY_KEY = 'reminders:notify'
const canNotify = () => typeof Notification !== 'undefined'

/** "Notify me on this device": a pop-up when a reminder comes, while the app is open in a browser tab. */
function NotifyToggle() {
  const [on, setOn] = useState(() => canNotify() && Notification.permission === 'granted' && localStorage.getItem(NOTIFY_KEY) === '1')
  const [message, setMessage] = useState<string | null>(null)
  if (!canNotify()) return null

  const toggle = async (checked: boolean) => {
    setMessage(null)
    if (!checked) {
      localStorage.removeItem(NOTIFY_KEY)
      return setOn(false)
    }
    const permission = Notification.permission === 'granted' ? 'granted' : await Notification.requestPermission()
    if (permission === 'granted') {
      localStorage.setItem(NOTIFY_KEY, '1')
      setOn(true)
    } else {
      setMessage('Notifications are blocked for this site. Allow them in your browser settings to use this.')
    }
  }

  return (
    <div>
      <label className="radio-line">
        <input type="checkbox" checked={on} onChange={(e) => void toggle(e.target.checked)} /> Notify me on this device while the app is open
      </label>
      {message && <p className="field-error">{message}</p>}
    </div>
  )
}

/** Shows a browser notification, once, for each reminder that has come, while this page is open. */
function useReminderNotifications(eventTitle: string, tasks: Task[]) {
  const shown = useRef(new Set<string>())
  useEffect(() => {
    if (!canNotify()) return
    const check = () => {
      if (Notification.permission !== 'granted' || localStorage.getItem(NOTIFY_KEY) !== '1') return
      for (const t of tasks) {
        const key = `${t.id}:${t.remindAt}`
        if (t.done || !t.remindAt || new Date(t.remindAt).getTime() > Date.now() || shown.current.has(key)) continue
        if (localStorage.getItem(`reminded:${key}`)) continue
        shown.current.add(key)
        localStorage.setItem(`reminded:${key}`, '1')
        new Notification(`Reminder: ${t.title}`, { body: eventTitle })
      }
    }
    check()
    const timer = setInterval(check, 30_000)
    return () => clearInterval(timer)
  }, [eventTitle, tasks])
}
