import { useEffect } from 'react'
import { Link } from 'react-router'
import type { EndedInvite } from '../../api'
import { FEATURES } from '../../pages/Landing'
import '../../pages/landing.css'
import { templateInfo } from '../templates'
import { themeInfo, themeStyle } from '../themes'
import { PRODUCT_NAME } from './EditorialView'
import './ended.css'

const longDate = (iso: string) =>
  new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Kolkata' }).format(
    new Date(`${iso}T12:00:00+05:30`),
  )

/** The features to show a guest who might host next: the ones they have just seen working, first. */
const PITCH = ['Guest register', 'Personalised messages', 'Replies & food counts', 'Looks & countdown', 'Live stream & album', 'Guestbook']
  .map((t) => FEATURES.find((f) => f.title === t))
  .filter((f): f is (typeof FEATURES)[number] => !!f)

/**
 * What the link shows once the celebration is over and the invitation has closed. It is built
 * like the front page (the same bar, hero, portrait and pills), with one keepsake card in the
 * couple's own colours: a thank-you first, then an invitation to make their own. Every guest
 * who opens an old link meets Hello Kalyani right after seeing it work.
 */
export function InviteEnded({ ended }: { ended: EndedInvite | null }) {
  const couple = ended?.type === 'wedding' && !!ended.name1 && !!ended.name2
  const names = !ended ? 'this celebration' : couple ? `${ended.name1} & ${ended.name2}` : ended.title
  const design = ended ? `${templateInfo(ended.template).label} design in ${themeInfo(ended.theme).label}` : null

  useEffect(() => {
    document.title = `Thank you · ${names}`
  }, [names])

  return (
    <div className="lp lp-ended">
      <div className="lp-panel">
        <header className="lp-nav">
          <Link to="/" className="lp-logo">
            <span className="lp-logo-mark" aria-hidden="true">
              ✦
            </span>
            {PRODUCT_NAME}
          </Link>
          <div className="lp-nav-actions">
            <Link to="/sign-in" className="lp-pill lp-pill-dark lp-pill-sm">
              Create your invitation
            </Link>
          </div>
        </header>

        <section className="lp-hero" aria-label="The celebration has ended">
          <div className="lp-hero-grid">
            <div className="lp-hero-copy">
              <p className="lpe-badge">
                <span aria-hidden="true">✓</span> The celebration has ended
              </p>
              <h1>
                Thank you for celebrating with <span className="lpe-names">{names}</span>.
              </h1>
              <p className="lp-lede">
                The invitation has closed now, but the memories stay.
                {ended?.albumUrl ? ' The photos from the day are still here for you.' : ''}
              </p>
              <div className="lp-actions">
                {ended?.albumUrl && (
                  <a className="lp-pill lp-pill-dark" href={ended.albumUrl} target="_blank" rel="noreferrer">
                    View the photo album
                    <span className="lpe-out" aria-hidden="true">
                      ↗
                    </span>
                  </a>
                )}
                <Link to="/" className={`lp-pill ${ended?.albumUrl ? 'lp-pill-light' : 'lp-pill-dark'}`}>
                  Make your own invitation
                </Link>
              </div>
            </div>

            <div className="lp-hero-art">
              <div className="lp-arch">
                <img src="/namaste.jpg" alt="" width="900" height="1200" />
              </div>
              {/* A keepsake of their invitation, in its own colours. */}
              <div
                className="lpe-keepsake"
                style={themeStyle({ theme: ended?.theme ?? 'kasavu', accentColor: ended?.accentColor ?? null })}
                aria-hidden="true"
              >
                <p className="lpe-keepsake-kicker">With gratitude</p>
                <p className="lpe-keepsake-names">{names}</p>
                {ended?.lastDate && <p className="lpe-keepsake-date">celebrated on {longDate(ended.lastDate)}</p>}
              </div>
            </div>
          </div>
        </section>
      </div>

      <section className="lp-section lp-how" aria-label={`Make your own invitation with ${PRODUCT_NAME}`}>
        <p className="lp-kicker">Your turn</p>
        <h2>Have a celebration coming up?</h2>
        <p className="lp-how-lede">
          Make an invitation as lovely as this one in minutes. One link for everyone on WhatsApp, and everything you need to host
          in one place.
        </p>
        <ul className="lp-features">
          {PITCH.map((f) => (
            <li key={f.title}>
              <span className="lp-feat-icon" aria-hidden="true">
                {f.icon}
              </span>
              <span className="lp-feat-no" aria-hidden="true" />
              <h4>{f.title}</h4>
              <p>{f.text}</p>
            </li>
          ))}
        </ul>
        <div className="lpe-cta">
          <Link to="/sign-in" className="lp-pill lp-pill-dark">
            Create your invitation
          </Link>
          <Link to="/#how" className="lp-pill lp-pill-light">
            See how it works
          </Link>
          <p className="lpe-cta-note">₹249 per event. No subscription.</p>
        </div>
        {design && <p className="lpe-design">This invitation used the {design}.</p>}
      </section>

      <footer className="lp-footer">
        Made with {PRODUCT_NAME} by{' '}
        <a href="https://besyd.in" target="_blank" rel="noreferrer">
          Besyd
        </a>
      </footer>
    </div>
  )
}
