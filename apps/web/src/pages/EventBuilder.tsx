import { useCallback, useEffect, useState, type Dispatch, type SetStateAction } from 'react'
import { Link, Navigate, NavLink, useNavigate, useParams } from 'react-router'
import { ApiError, eventsApi, type Design, type EventChanges, type EventDetail, type EventFunction, type FunctionChanges } from '../api'
import { AppShell } from '../components/AppShell'
import { Field } from '../components/Field'
import { SaveIndicator, SaveStatusProvider, useAutosave } from '../events/autosave'
import { EVENT_TYPES, eventTitle, eventType } from '../events/eventTypes'
import { PublishStep } from '../events/PublishStep'
import { Cohosts } from '../events/invites/Cohosts'
import { BudgetPage } from '../events/planner/Budget'
import { TodoPage } from '../events/planner/Todo'
import { EventMediaPage } from '../events/invites/EventMedia'
import { EventPhotographerPage } from '../events/invites/EventPhotographer'
import { Wishes } from '../events/invites/Wishes'
import { Register } from '../events/invites/Register'
import { Replies } from '../events/invites/Replies'
import { PhotosStep } from '../events/PhotosStep'
import { ThemeStep } from '../events/ThemeStep'

/** The builder's steps (spec section C). Later ones arrive in the next slices. */
const STEPS = [
  { key: 'details', label: 'Details', ready: true },
  { key: 'functions', label: 'Functions & venues', ready: true },
  { key: 'photos', label: 'Photos', ready: true },
  { key: 'theme', label: 'Theme', ready: true },
  { key: 'publish', label: 'Preview & publish', ready: true },
] as const

/** Planning the event: usable any time. */
const PLAN_PAGES = [
  { key: 'budget', label: 'Budget' },
  { key: 'todo', label: 'To-do list' },
] as const

/** Inviting guests: not steps, usable any time. */
const GUEST_PAGES = [
  { key: 'register', label: 'Register book' },
  { key: 'replies', label: 'Replies' },
  { key: 'wishes', label: 'Wishes' },
  { key: 'photographer', label: 'Photographer' },
  { key: 'media', label: 'Album & live stream' },
  { key: 'cohosts', label: 'Co-host' },
] as const

export function EventBuilder() {
  const { id = '', step = 'details' } = useParams()
  const navigate = useNavigate()
  const [event, setEvent] = useState<EventDetail | null>(null)
  const [loadError, setLoadError] = useState<'not-found' | 'failed' | null>(null)

  useEffect(() => {
    eventsApi
      .get(id)
      .then(setEvent)
      .catch((e) => setLoadError(e instanceof ApiError && (e.status === 404 || e.status === 400) ? 'not-found' : 'failed'))
  }, [id])

  // On phones the steps are a scrolling bar: keep the current one in view.
  useEffect(() => {
    document.querySelector('.builder-nav .step-link.active')?.scrollIntoView?.({ block: 'nearest', inline: 'center' })
  }, [step, event])

  const known = STEPS.some((s) => s.key === step && s.ready) || GUEST_PAGES.some((p) => p.key === step) || PLAN_PAGES.some((p) => p.key === step)
  if (!known) return <Navigate to={`/events/${id}/edit/details`} replace />

  if (loadError) {
    return (
      <AppShell>
        <div className="container page">
          <h1>{loadError === 'not-found' ? 'Event not found' : 'Could not load the event'}</h1>
          <p className="muted">
            {loadError === 'not-found'
              ? "It may have been deleted, or it belongs to another account."
              : 'Check your connection and refresh the page.'}
          </p>
          <Link to="/" className="btn btn-outline">
            Back to My events
          </Link>
        </div>
      </AppShell>
    )
  }
  if (!event) return <p className="loading">Loading…</p>

  const deleteEvent = async () => {
    if (!window.confirm(`Delete "${event.title}"? This cannot be undone.`)) return
    try {
      await eventsApi.delete(event.id)
      navigate('/', { replace: true })
    } catch {
      window.alert('Could not delete the event. Check your connection and try again.')
    }
  }

  return (
    <SaveStatusProvider>
      <AppShell>
        <div className="container builder">
          <aside className="builder-nav" aria-label="Builder steps">
            <Link to="/" className="back-link">
              ← My events
            </Link>
            <ol className="step-list">
              {event.status === 'published' && !STEPS.some((s) => s.key === step) && (
                <li>
                  {/* A live invitation: the five set-up steps stay out of the way behind one Edit button. */}
                  <NavLink to={`/events/${event.id}/edit/details`} className="step-link">
                    <span className="step-num" aria-hidden="true">
                      ✎
                    </span>
                    Edit invitation
                  </NavLink>
                </li>
              )}
              {(event.status !== 'published' || STEPS.some((s) => s.key === step)) &&
                STEPS.map((s, i) => (
                <li key={s.key}>
                  {s.ready ? (
                    <NavLink to={`/events/${event.id}/edit/${s.key}`} className="step-link">
                      <span className="step-num">{i + 1}</span>
                      {s.label}
                    </NavLink>
                  ) : (
                    <span className="step-link disabled" title="Coming soon">
                      <span className="step-num">{i + 1}</span>
                      {s.label}
                      <span className="soon">Soon</span>
                    </span>
                  )}
                </li>
              ))}
            </ol>
            {/* The guest tools and planning pages open up once the invitation is live. */}
            {event.status === 'published' && (
              <>
              <h2 className="nav-heading">Invite guests</h2>
              <ul className="step-list">
                {GUEST_PAGES.map((p) => (
                  <li key={p.key}>
                    <NavLink to={`/events/${event.id}/edit/${p.key}`} className="step-link">
                      {p.label}
                    </NavLink>
                  </li>
                ))}
              </ul>
              <h2 className="nav-heading">Plan</h2>
              <ul className="step-list">
                {PLAN_PAGES.map((p) => (
                  <li key={p.key}>
                    <NavLink to={`/events/${event.id}/edit/${p.key}`} className="step-link">
                      {p.label}
                    </NavLink>
                  </li>
                ))}
              </ul>
              </>
            )}
            {event.role === 'owner' && (
              <button type="button" className="btn-link danger" onClick={() => void deleteEvent()}>
                Delete this event
              </button>
            )}
          </aside>

          <section className="builder-main">
            <header className="builder-head">
              <div>
                <span className="badge badge-draft">{event.status === 'draft' ? 'Draft' : 'Published'}</span>
                {event.role === 'cohost' && <span className="badge badge-cohost">You are a co-host</span>}
                <h1 className="builder-title">{event.title}</h1>
                {event.status === 'draft' && STEPS.some((x) => x.key === step) && (
                  <div className="builder-progress">
                    <p className="builder-progress-text">
                      Step {STEPS.findIndex((x) => x.key === step) + 1} of {STEPS.length}: {STEPS.find((x) => x.key === step)?.label}
                    </p>
                    <div className="start-progress" role="progressbar" aria-label="Step progress" aria-valuemin={1} aria-valuemax={STEPS.length} aria-valuenow={STEPS.findIndex((x) => x.key === step) + 1}>
                      <span style={{ width: `${((STEPS.findIndex((x) => x.key === step) + 1) / STEPS.length) * 100}%` }} />
                    </div>
                  </div>
                )}
              </div>
              <SaveIndicator />
            </header>

            {step === 'details' && <DetailsStep event={event} setEvent={setEvent} />}
            {step === 'functions' && <FunctionsStep event={event} setEvent={setEvent} />}
            {step === 'photos' && <PhotosStep event={event} setEvent={setEvent} />}
            {step === 'theme' && <ThemeStep event={event} setEvent={setEvent} />}
            {step === 'publish' && <PublishStep event={event} setEvent={setEvent} />}
            {step === 'budget' && <BudgetPage event={event} />}
            {step === 'todo' && <TodoPage event={event} />}
            {step === 'register' && <Register event={event} />}
            {step === 'replies' && <Replies event={event} />}
            {step === 'wishes' && <Wishes event={event} />}
            {step === 'photographer' && <EventPhotographerPage event={event} />}
            {step === 'media' && <EventMediaPage event={event} />}
            {step === 'cohosts' && <Cohosts event={event} />}
          </section>
        </div>
      </AppShell>
    </SaveStatusProvider>
  )
}

type SetEvent = Dispatch<SetStateAction<EventDetail | null>>

/** Applies a change to the functions in the builder's copy of the event. */
const withFunctions = (setEvent: SetEvent, change: (fns: EventFunction[]) => EventFunction[]) =>
  setEvent((e) => (e ? { ...e, functions: change(e.functions) } : e))

/** Replaces one saved function in the builder's copy of the event. */
const replaceFunction = (setEvent: SetEvent, saved: EventFunction) =>
  withFunctions(setEvent, (fns) => fns.map((f) => (f.id === saved.id ? saved : f)))

/* ---------- Step 1: details (with the event type, date and time) ---------- */


type DetailsForm = Required<Omit<EventChanges, 'type' | keyof Design>>

function DetailsStep({ event, setEvent }: { event: EventDetail; setEvent: SetEvent }) {
  const onSaved = setEvent as (e: EventDetail) => void
  const [form, setForm] = useState<DetailsForm>(() => ({
    name1: event.name1,
    name2: event.name2,
    welcomeLine: event.welcomeLine,
    message: event.message,
    replyBy: event.replyBy,
    contactPhone: event.contactPhone,
  }))
  const save = useCallback(
    async (changes: EventChanges) => onSaved(await eventsApi.update(event.id, changes)),
    [event.id, onSaved],
  )
  const { queue, flush, fieldErrors } = useAutosave<EventChanges>(save)
  // Local, so the name fields switch the moment the type changes.
  const [typeKey, setTypeKey] = useState(event.type)
  const type = eventType(typeKey)

  // The event's date and time are the first function's: the same values as in Functions & venues.
  const first = event.functions[0]
  const [when, setWhen] = useState({ date: first.date, startTime: first.startTime })
  const saveFirst = useCallback(
    async (changes: FunctionChanges) => replaceFunction(setEvent, await eventsApi.updateFunction(event.id, first.id, changes)),
    [event.id, first.id, setEvent],
  )
  const firstSaver = useAutosave<FunctionChanges>(saveFirst)
  const bindWhen = (key: 'date' | 'startTime', id: string) => ({
    id,
    value: when[key] ?? '',
    onChange: (e: { target: { value: string } }) => {
      const value = e.target.value
      setWhen((w) => ({ ...w, [key]: value }))
      firstSaver.queue({ [key]: value === '' ? null : value })
    },
    onBlur: () => void firstSaver.flush(),
    'aria-invalid': firstSaver.fieldErrors[key] ? true : undefined,
  })
  const replyAfterEvent = Boolean(form.replyBy && when.date && form.replyBy > when.date)

  /** Props for a text input bound to one field. */
  const bind = (key: keyof DetailsForm) => ({
    id: key,
    value: form[key] ?? '',
    onChange: (e: { target: { value: string } }) => {
      const value = e.target.value
      setForm((f) => ({ ...f, [key]: value }))
      queue({ [key]: value === '' ? null : value })
    },
    onBlur: () => void flush(),
    'aria-invalid': fieldErrors[key] ? true : undefined,
  })

  return (
    <div className="step-body">
      <h2>Details</h2>
      <p className="muted">
        How the invitation will read: <strong className="title-preview">{eventTitle(typeKey, form.name1, form.name2)}</strong>
      </p>

      <fieldset className="form-section">
        <legend>Event</legend>
        <div className="grid-1">
          <Field id="type" label="Event type" hint="Sets the wording on your invitation. Your details are kept if you change it." error={fieldErrors.type}>
            <select
              id="type"
              value={typeKey}
              onChange={(e) => {
                setTypeKey(e.target.value)
                queue({ type: e.target.value })
                void flush()
              }}
            >
              {EVENT_TYPES.map((t) => (
                <option key={t.key} value={t.key}>
                  {t.label}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <div className="grid-2">
          <Field
            id="eventDate"
            label="Event date"
            hint={
              event.functions.length > 1
                ? `The date of "${first.name}". Other functions have their own dates in Functions & venues.`
                : 'More functions, such as a reception, can be added in the next step.'
            }
            error={firstSaver.fieldErrors.date}
          >
            <input {...bindWhen('date', 'eventDate')} type="date" />
          </Field>
          <Field id="eventTime" label="Starts at" error={firstSaver.fieldErrors.startTime}>
            <input {...bindWhen('startTime', 'eventTime')} type="time" />
          </Field>
        </div>
      </fieldset>

      <fieldset className="form-section">
        <legend>Names</legend>
        <div className={type.couple ? 'grid-2' : 'grid-1'}>
          <Field id="name1" label={type.name1Label} error={fieldErrors.name1}>
            <input {...bind('name1')} placeholder={type.name1Placeholder} maxLength={60} autoComplete="off" />
          </Field>
          {type.couple && (
            <Field id="name2" label="Partner's name" error={fieldErrors.name2}>
              <input {...bind('name2')} placeholder="e.g. Athira" maxLength={60} autoComplete="off" />
            </Field>
          )}
        </div>
      </fieldset>

      <fieldset className="form-section">
        <legend>Message</legend>
        <Field
          id="welcomeLine"
          label="Welcome line (optional)"
          hint="A short line above the names, e.g. 'With the blessings of the Almighty'"
          error={fieldErrors.welcomeLine}
        >
          <input {...bind('welcomeLine')} maxLength={120} />
        </Field>
        <Field id="message" label="Invitation message (optional)" error={fieldErrors.message}>
          <textarea {...bind('message')} rows={5} maxLength={1000} placeholder="We joyfully invite you and your family…" />
        </Field>
      </fieldset>

      <fieldset className="form-section">
        <legend>Replies and contact</legend>
        <div className="grid-2">
          <Field
            id="replyBy"
            label="Last date for guests to reply (optional)"
            hint="Not the event date. Guests are asked to confirm whether they're coming before this date."
            error={
              fieldErrors.replyBy ??
              (replyAfterEvent ? 'This is after the event date. Guests should reply before the event.' : undefined)
            }
          >
            <input {...bind('replyBy')} type="date" />
          </Field>
          <Field
            id="contactPhone"
            label="Contact number (optional)"
            hint="Shown on the invitation for guests to call"
            error={fieldErrors.contactPhone}
          >
            <input {...bind('contactPhone')} type="tel" inputMode="tel" placeholder="+91 98470 12345" maxLength={20} />
          </Field>
        </div>
      </fieldset>

      <div className="step-actions">
        <Link to={`/events/${event.id}/edit/functions`} className="btn btn-primary">
          Next: Functions & venues →
        </Link>
      </div>
    </div>
  )
}

/* ---------- Step 2: functions and venues ---------- */

function FunctionsStep({ event, setEvent }: { event: EventDetail; setEvent: SetEvent }) {
  const onSaved = useCallback((saved: EventFunction) => replaceFunction(setEvent, saved), [setEvent])
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const add = async () => {
    setBusy(true)
    setError(null)
    try {
      const fn = await eventsApi.addFunction(event.id)
      withFunctions(setEvent, (fns) => [...fns, fn])
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not add the function.')
    } finally {
      setBusy(false)
    }
  }

  const remove = async (fn: EventFunction) => {
    if (!window.confirm(`Remove "${fn.name}"?`)) return
    setError(null)
    try {
      await eventsApi.deleteFunction(event.id, fn.id)
      withFunctions(setEvent, (fns) => fns.filter((f) => f.id !== fn.id))
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not remove the function.')
    }
  }

  return (
    <div className="step-body">
      <h2>Functions & venues</h2>
      <p className="muted">
        A function is one part of your celebration, such as the betrothal, wedding or reception. Add each one with its own date, time and place. If you have only one, keep just that one.
      </p>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}

      <div className="function-list">
        {event.functions.map((fn, i) => (
          <FunctionCard
            key={fn.id}
            eventId={event.id}
            fn={fn}
            index={i}
            canRemove={event.functions.length > 1}
            onRemove={() => void remove(fn)}
            onSaved={onSaved}
          />
        ))}
      </div>

      <button type="button" className="btn btn-outline" onClick={() => void add()} disabled={busy}>
        + Add another function
      </button>

      <div className="step-actions">
        <Link to={`/events/${event.id}/edit/photos`} className="btn btn-primary">
          Next: Photos →
        </Link>
      </div>
    </div>
  )
}

function FunctionCard({
  eventId,
  fn,
  index,
  canRemove,
  onRemove,
  onSaved,
}: {
  eventId: string
  fn: EventFunction
  index: number
  canRemove: boolean
  onRemove: () => void
  onSaved: (fn: EventFunction) => void
}) {
  // Local copy for typing; seeded once, so saves coming back don't move the cursor.
  const [form, setForm] = useState(fn)
  const save = useCallback(
    async (changes: FunctionChanges) => onSaved(await eventsApi.updateFunction(eventId, fn.id, changes)),
    [eventId, fn.id, onSaved],
  )
  const { queue, flush, fieldErrors } = useAutosave<FunctionChanges>(save)

  const bind = (key: keyof FunctionChanges) => ({
    id: `${key}-${fn.id}`,
    value: form[key] ?? '',
    onChange: (e: { target: { value: string } }) => {
      const value = e.target.value
      setForm((f) => ({ ...f, [key]: value }))
      // The name is required; leave it unsaved while empty.
      if (key === 'name' && !value.trim()) return
      queue({ [key]: value === '' ? null : value })
    },
    onBlur: () => void flush(),
    'aria-invalid': fieldErrors[key] ? true : undefined,
  })

  return (
    <article className="function-card" aria-label={`Function ${index + 1}`}>
      <div className="function-card-head">
        <span className="step-num">{index + 1}</span>
        <Field id={`name-${fn.id}`} label="Function name" error={fieldErrors.name}>
          <input {...bind('name')} maxLength={60} placeholder="e.g. Wedding, Reception" />
        </Field>
        {canRemove && (
          <button type="button" className="btn-link danger" onClick={onRemove}>
            Remove
          </button>
        )}
      </div>

      <div className="grid-3">
        <Field id={`date-${fn.id}`} label="Date" error={fieldErrors.date}>
          <input {...bind('date')} type="date" />
        </Field>
        <Field id={`startTime-${fn.id}`} label="Starts at" error={fieldErrors.startTime}>
          <input {...bind('startTime')} type="time" />
        </Field>
        <Field id={`endTime-${fn.id}`} label="Ends at (optional)" error={fieldErrors.endTime}>
          <input {...bind('endTime')} type="time" />
        </Field>
      </div>

      <div className="grid-2">
        <Field id={`venueName-${fn.id}`} label="Venue" error={fieldErrors.venueName}>
          <input {...bind('venueName')} maxLength={120} placeholder="e.g. St. Mary's Church" />
        </Field>
        <Field id={`venueAddress-${fn.id}`} label="Address (optional)" error={fieldErrors.venueAddress}>
          <input {...bind('venueAddress')} maxLength={300} placeholder="e.g. Kuravilangad, Kottayam" />
        </Field>
      </div>
      <Field
        id={`mapsUrl-${fn.id}`}
        label="Google Maps link (optional)"
        hint="In Google Maps, open the place, tap Share and copy the link"
        error={fieldErrors.mapsUrl}
      >
        <input {...bind('mapsUrl')} type="url" inputMode="url" placeholder="https://maps.app.goo.gl/…" />
      </Field>
    </article>
  )
}
