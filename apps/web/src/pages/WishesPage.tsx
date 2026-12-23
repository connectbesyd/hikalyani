import { useEffect } from 'react'
import { Link, useParams } from 'react-router'
import { Loader, useLoader } from '../events/invite/EditorialView'
import { WishesWall } from '../events/invite/WishesWall'
import { themeStyle } from '../events/themes'
import { WORDS } from '../events/invite/words'
import { useInvitePage } from '../events/invite/useInvitePage'
import { InviteEnded } from '../events/invite/InviteEnded'
import { NotAvailable } from './Invite'
import '../events/invite/invite.css'

/**
 * The Wishes Wall on a page of its own: the wishes the hosts approved, and a
 * form to leave one. Opened from the button on the invitation.
 */
export function WishesPage() {
  const { slug = '' } = useParams()
  const { page, error, ended } = useInvitePage(slug)
  const loading = useLoader(true)

  useEffect(() => {
    if (page) document.title = `${WORDS.en.wishesTitle.join(' ')} · ${page.event.title}`
  }, [page])

  if (error === 'ended') return <InviteEnded ended={ended} />
  if (error) return <NotAvailable failed={error === 'failed'} />
  if (!page) return <p className="loading">Loading…</p>
  // The host switched wishes off: there is no wall to enter.
  if (!page.event.showWishes) return <NotAvailable failed={false} />

  const { event } = page
  const w = WORDS.en
  const couple = event.type === 'wedding' && !!event.name1 && !!event.name2

  return (
    <main>
      {page.preview && (
        <p className="preview-banner" role="note">
          <strong>Preview</strong> · only you can see this until you publish
        </p>
      )}
      <div className="iv iv-live iv-wall-page" style={themeStyle(event)} lang="en">
        <Loader names={couple ? [event.name1!, event.name2!] : [event.title]} weds="weds" done={!loading} />
        <header className="iv-wall-top">
          <Link to={`/${slug}`} className="iv-btn iv-btn-dark">
            {w.backToInvite}
          </Link>
          <p className="iv-wall-names">{couple ? `${event.name1} & ${event.name2}` : event.title}</p>
        </header>
        <p className="iv-wall-intro">{w.wallIntro}</p>
        <WishesWall slug={slug} wishes={page.wishes} words={w} live preview={page.preview} />
      </div>
    </main>
  )
}
