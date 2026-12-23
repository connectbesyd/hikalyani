import { useEffect, useMemo, useState } from 'react'
import {
  ApiError,
  guestsApi,
  INVITED_VIA,
  eventLinkApi,
  type EventDetail,
  type Guest,
  type GuestChanges,
  type EventLink,
  type InvitedVia,
} from '../../api'
import { Field } from '../../components/Field'
import { CopyLinkButton, NotPublishedNote, inviteUrl, whatsappUrl } from './shared'

/** F2: suggested groups; the host can type their own. */
export const GUEST_GROUPS = [
  "Bride's side",
  "Groom's side",
  'Relatives',
  'Friends',
  'Office',
  'Church / temple',
  'Neighbours',
]

type Filter = 'all' | 'to-invite' | 'invited'

/** The greeting used when the host writes none. */
export const defaultMessage = (name: string, title: string) =>
  `Dear ${name.trim() || '…'},\n\nYou're warmly invited to ${title}. Please open the invitation and let us know if you can come.`

/** What is sent to the guest: their message, then the invite link. */
export const shareText = (guest: Pick<Guest, 'name' | 'message'>, title: string, path: string) =>
  `${guest.message?.trim() || defaultMessage(guest.name, title)}\n\n${inviteUrl(path)}`

/** F5: how many are decided, invited and still to invite, overall and per group. */
export function registerCounts(guests: Guest[]) {
  const sum = (list: Guest[]) => ({
    entries: list.length,
    people: list.reduce((n, g) => n + g.people, 0),
    invited: list.filter((g) => g.invitedAt).length,
    toInvite: list.filter((g) => !g.invitedAt).length,
  })
  const groups = [...new Set(guests.map((g) => g.guestGroup ?? 'No group'))]
  return {
    total: sum(guests),
    byGroup: groups.map((group) => ({ group, ...sum(guests.filter((g) => (g.guestGroup ?? 'No group') === group)) })),
  }
}

/**
 * F: the register book. Everyone the host decides to invite, with a tick
 * once they are invited. Each guest is sent the event's link on WhatsApp,
 * with a message written for them.
 */
export function Register({ event }: { event: EventDetail }) {
  const [guests, setGuests] = useState<Guest[] | null>(null)
  const [link, setLink] = useState<EventLink | null>(null)
  const [loadError, setLoadError] = useState(false)
  const [editing, setEditing] = useState<string | 'new' | null>(null)
  const [filter, setFilter] = useState<Filter>('all')
  const [group, setGroup] = useState('')
  const [search, setSearch] = useState('')
  const [actionError, setActionError] = useState<string | null>(null)

  useEffect(() => {
    Promise.all([guestsApi.list(event.id), eventLinkApi.get(event.id)])
      .then(([g, l]) => {
        setGuests(g.guests)
        setLink(l)
      })
      .catch(() => setLoadError(true))
  }, [event.id])

  const counts = useMemo(() => registerCounts(guests ?? []), [guests])

  if (loadError) return <p className="error">Could not load the register. Check your connection and refresh the page.</p>
  if (!guests || !link) return <p className="loading">Loading…</p>

  const replace = (saved: Guest) => setGuests((gs) => gs!.map((g) => (g.id === saved.id ? saved : g)))

  const change = async (guest: Guest, body: GuestChanges, failure: string) => {
    setActionError(null)
    try {
      replace(await guestsApi.update(event.id, guest.id, body))
    } catch {
      setActionError(failure)
    }
  }

  const remove = async (guest: Guest) => {
    if (!window.confirm(`Remove ${guest.name} from the register?`)) return
    try {
      await guestsApi.delete(event.id, guest.id)
      setGuests((gs) => gs!.filter((g) => g.id !== guest.id))
    } catch {
      setActionError('Could not remove. Check your connection.')
    }
  }

  /** F4: sending it on WhatsApp counts as inviting them, unless already ticked. */
  const shared = (guest: Guest) => {
    if (!guest.invitedAt) void change(guest, { invited: true, invitedVia: 'whatsapp' }, 'Could not save the tick. Check your connection.')
  }

  const groups = [...new Set([...GUEST_GROUPS, ...guests.map((g) => g.guestGroup).filter((g): g is string => !!g)])]
  const q = search.trim().toLowerCase()
  const shown = guests.filter(
    (g) =>
      (filter === 'all' || (filter === 'invited' ? !!g.invitedAt : !g.invitedAt)) &&
      (!group || (g.guestGroup ?? '') === group) &&
      (!q || g.name.toLowerCase().includes(q) || (g.phone ?? '').includes(q)),
  )

  return (
    <div className="step-body">
      <h2>Register book</h2>
      <p className="muted">
        Everyone you decide to invite. <strong>Share</strong> sends the invitation link to a guest on WhatsApp with a
        message written for them. Tick <strong>Invited</strong> once you have invited them.
      </p>
      <section className="event-link" aria-label="Your invitation link">
        {link.path ? (
          <>
            <input readOnly aria-label="Invitation link" value={inviteUrl(link.path)} onFocus={(e) => e.target.select()} />
            <CopyLinkButton path={link.path} />
            <a className="btn btn-outline btn-sm" href={link.path} target="_blank" rel="noreferrer">
              Preview
            </a>
          </>
        ) : (
          <p className="note">{link.problem}</p>
        )}
      </section>
      <NotPublishedNote published={event.status === 'published'} />

      <dl className="register-counts" aria-label="Register counts">
        <div>
          <dt>Decided</dt>
          <dd>
            {counts.total.entries} <span className="muted">({counts.total.people} people)</span>
          </dd>
        </div>
        <div>
          <dt>Invited</dt>
          <dd>{counts.total.invited}</dd>
        </div>
        <div>
          <dt>Still to invite</dt>
          <dd>{counts.total.toInvite}</dd>
        </div>
      </dl>
      {counts.byGroup.length > 1 && (
        <table className="group-counts">
          <caption className="visually-hidden">Counts by group</caption>
          <thead>
            <tr>
              <th scope="col">Group</th>
              <th scope="col">Decided</th>
              <th scope="col">People</th>
              <th scope="col">Invited</th>
              <th scope="col">Still to invite</th>
            </tr>
          </thead>
          <tbody>
            {counts.byGroup.map((g) => (
              <tr key={g.group}>
                <th scope="row">{g.group}</th>
                <td>{g.entries}</td>
                <td>{g.people}</td>
                <td>{g.invited}</td>
                <td>{g.toInvite}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {actionError && (
        <p role="alert" className="error">
          {actionError}
        </p>
      )}

      {editing === 'new' ? (
        <GuestForm
          event={event}
          groups={groups}
          onSaved={(saved) => {
            setGuests((gs) => [...gs!, saved])
            setEditing(null)
          }}
          onCancel={() => setEditing(null)}
        />
      ) : (
        <button type="button" className="btn btn-primary" onClick={() => setEditing('new')}>
          + Add guest
        </button>
      )}

      {guests.length > 0 && (
        <div className="register-filters">
          <div role="group" aria-label="Show" className="segmented">
            {(
              [
                ['all', `All (${guests.length})`],
                ['to-invite', `Not yet invited (${counts.total.toInvite})`],
                ['invited', `Invited (${counts.total.invited})`],
              ] as const
            ).map(([key, label]) => (
              <button key={key} type="button" aria-pressed={filter === key} onClick={() => setFilter(key)}>
                {label}
              </button>
            ))}
          </div>
          <select aria-label="Group" value={group} onChange={(e) => setGroup(e.target.value)}>
            <option value="">All groups</option>
            {groups.map((g) => (
              <option key={g}>{g}</option>
            ))}
          </select>
          <input type="search" placeholder="Search name or phone" aria-label="Search" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
      )}

      {guests.length > 0 && shown.length === 0 && <p className="muted">No one matches.</p>}

      <ul className="invite-list">
        {shown.map((g) =>
          editing === g.id ? (
            <li key={g.id}>
              <GuestForm
                event={event}
                groups={groups}
                      guest={g}
                onSaved={(saved) => {
                  replace(saved)
                  setEditing(null)
                }}
                onCancel={() => setEditing(null)}
              />
            </li>
          ) : (
            <li key={g.id} className={`invite-card guest-card${g.invitedAt ? ' is-invited' : ''}`}>
              <div className="guest-main">
                <label className="invited-tick">
                  <input
                    type="checkbox"
                    checked={!!g.invitedAt}
                    aria-label={`Invited ${g.name}`}
                    onChange={(e) =>
                      void change(g, { invited: e.target.checked }, 'Could not save the tick. Check your connection.')
                    }
                  />
                </label>
                <div className="guest-info">
                  <h3>
                    {g.name}{' '}
                    <span className="muted guest-people">
                      · {g.people} {g.people === 1 ? 'person' : 'people'}
                    </span>
                  </h3>
                  <p className="guest-meta">
                    {[g.guestGroup, g.phone].filter(Boolean).join(' · ')}
                  </p>
                  {g.notes && <p className="muted">{g.notes}</p>}
                  {g.invitedAt && (
                    <p className="invited-line">
                      Invited {new Date(g.invitedAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
                      <select
                        aria-label={`How ${g.name} was invited`}
                        value={g.invitedVia ?? ''}
                        onChange={(e) =>
                          void change(
                            g,
                            { invitedVia: (e.target.value || null) as InvitedVia | null },
                            'Could not save. Check your connection.',
                          )
                        }
                      >
                        <option value="">How?</option>
                        {INVITED_VIA.map((v) => (
                          <option key={v.key} value={v.key}>
                            {v.label}
                          </option>
                        ))}
                      </select>
                    </p>
                  )}
                </div>
              </div>
              <div className="invite-actions">
                {link.path ? (
                  <>
                    <a
                      className="btn btn-whatsapp btn-sm"
                      href={whatsappUrl(shareText(g, event.title, link.path), g.phone)}
                      target="_blank"
                      rel="noreferrer"
                      aria-label={`Share with ${g.name} on WhatsApp`}
                      onClick={() => shared(g)}
                    >
                      <WhatsAppIcon />
                      Share on WhatsApp
                    </a>
                    <CopyMessageButton text={shareText(g, event.title, link.path)} name={g.name} />
                  </>
                ) : (
                  <>
                    <button type="button" className="btn btn-whatsapp btn-sm" disabled aria-label={`Share with ${g.name} on WhatsApp`}>
                      <WhatsAppIcon />
                      Share on WhatsApp
                    </button>
                    <span className="muted">The link needs a function date first</span>
                  </>
                )}
                <button type="button" className="btn-link" onClick={() => setEditing(g.id)}>
                  Edit
                </button>
                <button type="button" className="btn-link danger" onClick={() => void remove(g)}>
                  Remove
                </button>
              </div>
            </li>
          ),
        )}
      </ul>
    </div>
  )
}

/** The WhatsApp mark, so the button reads at a glance. */
function WhatsAppIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="currentColor">
      <path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2c-1.5 0-2.9-.4-4.1-1.1l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.700 6.700 0 0 1-3.300-2.900c-.2-.4.200-.4.600-1.200.1-.2 0-.3 0-.5l-.8-1.800c-.2-.5-.4-.4-.6-.4h-.5c-.2 0-.5.100-.7.300-.2.300-.9.900-.9 2.200s.9 2.500 1.100 2.700c.1.200 1.800 2.800 4.400 3.900 1.600.7 2.200.7 3 .6.500-.1 1.500-.6 1.700-1.200.2-.6.200-1.100.2-1.200-.1-.1-.2-.2-.5-.3Z" />
    </svg>
  )
}

function GuestForm({
  event,
  groups,
  guest,
  onSaved,
  onCancel,
}: {
  event: EventDetail
  groups: string[]
  guest?: Guest
  onSaved: (g: Guest) => void
  onCancel: () => void
}) {
  const [name, setName] = useState(guest?.name ?? '')
  const [guestGroup, setGuestGroup] = useState(guest?.guestGroup ?? '')
  const [people, setPeople] = useState(String(guest?.people ?? 1))
  const [phone, setPhone] = useState(guest?.phone ?? '')
  const [notes, setNotes] = useState(guest?.notes ?? '')
  const [message, setMessage] = useState(guest?.message ?? '')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const id = guest?.id ?? 'new'

  const save = async () => {
    const count = Number(people)
    const body: GuestChanges = { name, guestGroup, phone, notes, message, people: count }
    setBusy(true)
    setErrors({})
    try {
      onSaved(guest ? await guestsApi.update(event.id, guest.id, body) : await guestsApi.create(event.id, body))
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
      aria-label={guest ? `Edit ${guest.name}` : 'Add guest'}
      onSubmit={(e) => {
        e.preventDefault()
        void save()
      }}
    >
      <div className="grid-2">
        <Field id={`guest-name-${id}`} label="Name or family name" error={errors.name}>
          <input id={`guest-name-${id}`} value={name} maxLength={80} placeholder="e.g. Thomas family" onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field id={`guest-group-${id}`} label="Group" hint="Choose one, or type your own." error={errors.guestGroup}>
          <input
            id={`guest-group-${id}`}
            list={`guest-groups-${id}`}
            value={guestGroup}
            maxLength={40}
            onChange={(e) => setGuestGroup(e.target.value)}
          />
          <datalist id={`guest-groups-${id}`}>
            {groups.map((g) => (
              <option key={g} value={g} />
            ))}
          </datalist>
        </Field>
      </div>
      <div className="grid-2">
        <Field id={`guest-people-${id}`} label="Number of people" error={errors.people}>
          <input id={`guest-people-${id}`} type="number" min={1} max={100} value={people} onChange={(e) => setPeople(e.target.value)} />
        </Field>
        <Field id={`guest-phone-${id}`} label="Phone (optional)" hint="For sending the link on WhatsApp." error={errors.phone}>
          <input id={`guest-phone-${id}`} type="tel" value={phone} placeholder="+91 98470 12345" onChange={(e) => setPhone(e.target.value)} />
        </Field>
      </div>
      <Field
        id={`guest-message-${id}`}
        label="WhatsApp message (optional)"
        hint="Sent with the invitation link, which is added at the end. Leave empty to use the greeting shown."
        error={errors.message}
      >
        <textarea
          id={`guest-message-${id}`}
          rows={4}
          maxLength={1000}
          value={message}
          placeholder={defaultMessage(name, event.title)}
          onChange={(e) => setMessage(e.target.value)}
        />
      </Field>
      <Field id={`guest-notes-${id}`} label="Notes (only you see these)" error={errors.notes}>
        <input id={`guest-notes-${id}`} value={notes} maxLength={500} onChange={(e) => setNotes(e.target.value)} />
      </Field>
      {errors.form && (
        <p role="alert" className="error">
          {errors.form}
        </p>
      )}
      <div className="form-actions">
        <button type="submit" className="btn btn-primary" disabled={busy}>
          {busy ? 'Saving…' : guest ? 'Save' : 'Add to register'}
        </button>
        <button type="button" className="btn btn-outline" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  )
}

/** Copies the message with the link, to paste anywhere. */
function CopyMessageButton({ text, name }: { text: string; name: string }) {
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      window.prompt('Copy this message:', text)
    }
  }
  return (
    <button type="button" className="btn btn-outline btn-sm" aria-label={`Copy message for ${name}`} onClick={() => void copy()}>
      {copied ? '✓ Copied' : 'Copy message'}
    </button>
  )
}
