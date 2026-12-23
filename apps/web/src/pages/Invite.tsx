import { useEffect } from 'react'
import { useParams } from 'react-router'
import { InviteEnded } from '../events/invite/InviteEnded'
import { InviteView } from '../events/invite/InviteView'
import { useInvitePage } from '../events/invite/useInvitePage'

/** Shown when an address does not open anything. */
export function NotAvailable({ failed }: { failed: boolean }) {
  return (
    <main className="invite-missing">
      <h1>{failed ? 'Could not open the invitation' : 'This invitation is not available'}</h1>
      <p className="muted">
        {failed ? 'Check your connection and try again.' : 'Check the link, or ask the host to send it again.'}
      </p>
    </main>
  )
}

/**
 * What a guest opens from the event's link (e.g. /revanth-weds-athira-24-01-27):
 * every function, with the host's message, in the event's theme.
 */
export function Invite() {
  const { slug = '' } = useParams()
  const { page, error, ended } = useInvitePage(slug)

  useEffect(() => {
    if (page) document.title = page.event.title
  }, [page])

  if (error === 'ended') return <InviteEnded ended={ended} />
  if (error) return <NotAvailable failed={error === 'failed'} />
  if (!page) return <p className="loading">Loading…</p>

  return (
    <main>
      {page.preview && (
        <p className="preview-banner" role="note">
          <strong>Preview</strong> · only you can see this until you publish
        </p>
      )}
      <InviteView page={page} token={slug} />
    </main>
  )
}
