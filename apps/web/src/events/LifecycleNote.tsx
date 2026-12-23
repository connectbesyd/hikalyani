import type { EventDetail } from '../api'

const day = (iso: string) =>
  new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' }).format(
    new Date(`${iso.slice(0, 10)}T12:00:00+05:30`),
  )

/**
 * For the host: when the guest page closes and when the photos are deleted. After that the host
 * still has the register, replies, wishes, budget and to-do list.
 */
export function LifecycleNote({ event, where }: { event: EventDetail; where: 'home' | 'photos' }) {
  const life = event.lifecycle
  if (!life?.closesOn || !life.photosDeleteOn) return null
  const keep = 'Your guest list, replies, wishes, budget and to-do list stay here for you.'

  if (life.photosDue) {
    return (
      <section className="note lifecycle-note is-over" role="status" aria-label="This celebration is over">
        <strong>This celebration is over.</strong> The invitation closed to guests after {day(life.closesOn)}, and its photos were
        deleted{life.photosDeletedAt ? ` on ${day(life.photosDeletedAt)}` : ''}. {keep}
      </section>
    )
  }
  if (life.closed) {
    return (
      <section className="note lifecycle-note is-closed" role="status" aria-label="The invitation has closed">
        <strong>The invitation has closed.</strong> Guests could open it until {day(life.closesOn)}; the link now thanks them
        and shows them how to make their own. <strong>The photos will be deleted on {day(life.photosDeleteOn)}</strong>, so save
        any you want to keep before then. {keep}
      </section>
    )
  }
  if (event.status !== 'published' && where === 'home') return null
  return (
    <p className="lifecycle-hint muted small">
      Guests can open the invitation until {day(life.closesOn)}, 30 days after the last function. The photos are kept until{' '}
      {day(life.photosDeleteOn)}.
    </p>
  )
}
