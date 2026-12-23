import { useEffect, useState } from 'react'
import { ApiError, repliesApi, type EventDetail, type Meal, type OwnReply, type Reply, type ReplyCounts } from '../../api'
import { Field } from '../../components/Field'
import { NotPublishedNote } from './shared'

type Filter = 'all' | 'yes' | 'no'

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

/** "2 adults, 3 children": who is coming. */
export const partyText = (r: Pick<OwnReply, 'adults' | 'children'>) =>
  r.children > 0 ? `${plural(r.adults, 'adult', 'adults')}, ${plural(r.children, 'child', 'children')}` : plural(r.adults, 'adult', 'adults')

/** "Attending · 2 adults, 3 children · Veg", "Not attending". */
export const answerText = (r: Pick<OwnReply, 'attending' | 'meal' | 'adults' | 'children'>) =>
  r.attending
    ? `Attending · ${partyText(r)}${r.meal ? ` · ${r.meal === 'veg' ? 'Veg' : 'Non-veg'}` : ''}`
    : 'Not attending'

/** E1-E4: every reply with the counts the caterer needs; search, fix, add by hand, and download. */
export function Replies({ event }: { event: EventDetail }) {
  const [data, setData] = useState<{ replies: Reply[]; counts: ReplyCounts } | null>(null)
  const [loadError, setLoadError] = useState(false)
  const [filter, setFilter] = useState<Filter>('all')
  const [actionError, setActionError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [editing, setEditing] = useState<string | 'new' | null>(null)

  useEffect(() => {
    repliesApi
      .list(event.id)
      .then(setData)
      .catch(() => setLoadError(true))
  }, [event.id])

  if (loadError) return <p className="error">Could not load the replies. Check your connection and refresh the page.</p>
  if (!data) return <p className="loading">Loading…</p>

  const remove = async (r: Reply) => {
    if (!window.confirm(`Delete ${r.name}'s reply?`)) return
    try {
      await repliesApi.delete(event.id, r.id)
      setData(await repliesApi.list(event.id))
    } catch {
      setActionError('Could not delete. Check your connection.')
    }
  }

  const { counts } = data
  const q = search.trim().toLowerCase()
  const shown = data.replies.filter(
    (r) => (filter === 'all' || r.attending === (filter === 'yes')) && (!q || r.name.toLowerCase().includes(q)),
  )
  const reload = async () => {
    setData(await repliesApi.list(event.id))
    setEditing(null)
  }
  const duplicates = new Set(data.replies.filter((r) => r.duplicate).map((r) => r.name.trim().replace(/\s+/g, ' ').toLowerCase()))

  return (
    <div className="step-body">
      <h2>Replies</h2>
      <p className="muted">What guests answered on their invitation, newest first.</p>
      <NotPublishedNote published={event.status === 'published'} />

      <dl className="register-counts replies-counts" aria-label="Reply counts">
        <div>
          <dt>Replies</dt>
          <dd>{counts.replies}</dd>
        </div>
        <div>
          <dt>Attending</dt>
          <dd>{counts.attending}</dd>
        </div>
        <div>
          <dt>Not attending</dt>
          <dd>{counts.notAttending}</dd>
        </div>
        <div>
          <dt>People coming</dt>
          <dd>{counts.people}</dd>
        </div>
        <div>
          <dt>Veg (people)</dt>
          <dd>{counts.veg}</dd>
        </div>
        <div>
          <dt>Non-veg (people)</dt>
          <dd>{counts.nonVeg}</dd>
        </div>
      </dl>

      {actionError && (
        <p role="alert" className="error">
          {actionError}
        </p>
      )}

      {duplicates.size > 0 && (
        <p className="note" role="status">
          {duplicates.size === 1 ? 'One name has' : `${duplicates.size} names have`} replied more than once, so they may be counted twice. They are marked
          below: delete the extra reply, or fix the name if they are different people.
        </p>
      )}

      <div className="form-actions">
        {editing !== 'new' && (
          <button type="button" className="btn btn-primary" onClick={() => setEditing('new')}>
            + Add a reply
          </button>
        )}
        {data.replies.length > 0 && (
          <a className="btn btn-outline" href={repliesApi.exportUrl(event.id)} download="replies.csv">
            Download as spreadsheet
          </a>
        )}
      </div>
      {editing === 'new' && <ReplyEditor eventId={event.id} onSaved={() => void reload()} onCancel={() => setEditing(null)} />}

      {data.replies.length === 0 ? (
        <p className="empty-inline">No replies yet. They appear here as guests answer.</p>
      ) : (
        <>
          <div role="group" aria-label="Show" className="segmented">
            {(
              [
                ['all', `All (${counts.replies})`],
                ['yes', `Attending (${counts.attending})`],
                ['no', `Not attending (${counts.notAttending})`],
              ] as const
            ).map(([key, label]) => (
              <button key={key} type="button" aria-pressed={filter === key} onClick={() => setFilter(key)}>
                {label}
              </button>
            ))}
          </div>
          <input type="search" placeholder="Search by name" aria-label="Search" value={search} onChange={(e) => setSearch(e.target.value)} />
          {shown.length === 0 && <p className="muted">No one matches.</p>}
          <table className="replies-table">
            <thead>
              <tr>
                <th scope="col">Name</th>
                <th scope="col">Answer</th>
                <th scope="col">When</th>
                <th scope="col">
                  <span className="visually-hidden">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {shown.map((r) =>
                editing === r.id ? (
                  <tr key={r.id}>
                    <td colSpan={4}>
                      <ReplyEditor eventId={event.id} reply={r} onSaved={() => void reload()} onCancel={() => setEditing(null)} />
                    </td>
                  </tr>
                ) : (
                  <tr key={r.id}>
                    <th scope="row">
                      {r.name}
                      {r.duplicate && <span className="pill pill-warn">Same name again</span>}
                    </th>
                    <td>
                      <span className={`pill${r.attending ? '' : ' pill-muted'}`}>{answerText(r)}</span>
                    </td>
                    <td className="muted">
                      {new Date(r.at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}
                    </td>
                    <td>
                      <button type="button" className="btn-link" aria-label={`Edit ${r.name}'s reply`} onClick={() => setEditing(r.id)}>
                        Edit
                      </button>{' '}
                      <button type="button" className="btn-link danger" aria-label={`Delete ${r.name}'s reply`} onClick={() => void remove(r)}>
                        Delete
                      </button>
                    </td>
                  </tr>
                ),
              )}
            </tbody>
          </table>
        </>
      )}
    </div>
  )
}

/** Add a reply by hand, or fix one. */
function ReplyEditor({
  eventId,
  reply,
  onSaved,
  onCancel,
}: {
  eventId: string
  reply?: Reply
  onSaved: () => void
  onCancel: () => void
}) {
  const id = reply?.id ?? 'new'
  const [name, setName] = useState(reply?.name ?? '')
  const [attending, setAttending] = useState<boolean | null>(reply ? reply.attending : null)
  const [meal, setMeal] = useState<Meal | null>(reply?.meal ?? null)
  const [adults, setAdults] = useState(String(reply?.attending ? reply.adults : 1))
  const [children, setChildren] = useState(String(reply?.children ?? 0))
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)

  const save = async () => {
    const found: Record<string, string> = {}
    if (!name.trim()) found.name = 'Enter a name'
    if (attending === null) found.attending = 'Choose Yes or No'
    else if (attending && !meal) found.meal = 'Choose Veg or Non-veg'
    if (attending && !(Number.isInteger(Number(adults)) && Number(adults) >= 1 && Number(adults) <= 20)) found.adults = 'Enter 1 to 20'
    if (attending && !(Number.isInteger(Number(children)) && Number(children) >= 0 && Number(children) <= 20)) found.children = 'Enter 0 to 20'
    setErrors(found)
    if (Object.keys(found).length) return
    setBusy(true)
    try {
      const body = {
        name: name.trim(),
        attending: !!attending,
        meal: attending ? meal : null,
        adults: attending ? Number(adults) : 0,
        children: attending ? Number(children) : 0,
      }
      await (reply ? repliesApi.edit(eventId, reply.id, body) : repliesApi.add(eventId, body))
      onSaved()
    } catch (e) {
      setErrors(
        e instanceof ApiError
          ? Object.keys(e.fieldErrors).length
            ? e.fieldErrors
            : { form: e.message }
          : { form: 'Could not save. Check your connection.' },
      )
      setBusy(false)
    }
  }

  return (
    <form
      className="form-section invite-form"
      aria-label={reply ? `Edit ${reply.name}'s reply` : 'Add a reply'}
      onSubmit={(e) => {
        e.preventDefault()
        void save()
      }}
    >
      <Field id={`reply-name-${id}`} label="Name" error={errors.name}>
        <input id={`reply-name-${id}`} value={name} maxLength={120} onChange={(e) => setName(e.target.value)} />
      </Field>
      <fieldset className="function-picker">
        <legend>Coming?</legend>
        <label className="radio-line">
          <input type="radio" name={`attending-${id}`} checked={attending === true} onChange={() => setAttending(true)} /> Yes
        </label>
        <label className="radio-line">
          <input type="radio" name={`attending-${id}`} checked={attending === false} onChange={() => setAttending(false)} /> No
        </label>
        {errors.attending && <p className="field-error">{errors.attending}</p>}
      </fieldset>
      {attending && (
        <div className="grid-2">
          <Field id={`reply-adults-${id}`} label="Adults" error={errors.adults}>
            <input id={`reply-adults-${id}`} type="number" min={1} max={20} value={adults} onChange={(e) => setAdults(e.target.value)} />
          </Field>
          <Field id={`reply-children-${id}`} label="Children" error={errors.children}>
            <input id={`reply-children-${id}`} type="number" min={0} max={20} value={children} onChange={(e) => setChildren(e.target.value)} />
          </Field>
        </div>
      )}
      {attending && (
        <fieldset className="function-picker">
          <legend>Food</legend>
          <label className="radio-line">
            <input type="radio" name={`meal-${id}`} checked={meal === 'veg'} onChange={() => setMeal('veg')} /> Veg
          </label>
          <label className="radio-line">
            <input type="radio" name={`meal-${id}`} checked={meal === 'non_veg'} onChange={() => setMeal('non_veg')} /> Non-veg
          </label>
          {errors.meal && <p className="field-error">{errors.meal}</p>}
        </fieldset>
      )}
      {errors.form && (
        <p role="alert" className="error">
          {errors.form}
        </p>
      )}
      <div className="form-actions">
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {busy ? 'Saving…' : reply ? 'Save' : 'Add reply'}
        </button>
        <button type="button" className="btn btn-outline" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  )
}
