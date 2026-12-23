import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { partnersApi, type PartnerCard } from '../api'
import { PartnerCards } from '../partners/PartnerCards'
import './landing.css'

/**
 * The public front page: a big headline, and five invitation cards fanned out
 * beneath it: the kinds of celebration people make an invitation for.
 */
/** In the order a host uses them. */
export const FEATURES = [
  { icon: '☰', title: 'Guest register', text: 'Start with your guest book: everyone you want to invite, with groups and phone numbers, in one list.' },
  { icon: '✦', title: 'Looks & countdown', text: 'Choose from six page layouts with colours to match your celebration, and a countdown to the day.' },
  { icon: '✉', title: 'Personalised messages', text: 'A WhatsApp message written for each guest by name, with your invitation link ready to send.' },
  { icon: '✓', title: 'Replies & food counts', text: 'See who is coming, how many are joining, and how many want veg or non-veg.' },
  { icon: '₹', title: 'Expense tracker', text: 'Set a budget, add every cost, note what is paid, and always know what is left.' },
  { icon: '☑', title: 'To-do list', text: 'Tasks with due dates and reminders, with the late and urgent ones shown first.' },
  { icon: '＋', title: 'Co-hosts & photographer', text: 'Let family help manage the event, and credit your photographer on the page.' },
  { icon: '▶', title: 'Live stream & album', text: 'On the day, share the live stream link and the photo album so family far away can join in.' },
  { icon: '✎', title: 'Guestbook', text: 'Guests leave their wishes on a wall. You approve which ones everyone gets to read.' },
]

export function Landing() {
  const [partners, setPartners] = useState<PartnerCard[]>([])
  /** The card under a finger: it pops up while touched, and again as the finger slides over the next. */
  const [touched, setTouched] = useState<string | null>(null)
  const touch = (k: string) => ({
    onPointerDown: (e: React.PointerEvent) => {
      if (e.pointerType !== 'touch') return
      ;(e.target as Element).releasePointerCapture?.(e.pointerId)
      setTouched(k)
    },
    onPointerEnter: (e: React.PointerEvent) => e.pointerType === 'touch' && e.buttons > 0 && setTouched(k),
    onPointerUp: (e: React.PointerEvent) => e.pointerType === 'touch' && setTouched(null),
    onPointerCancel: (e: React.PointerEvent) => e.pointerType === 'touch' && setTouched(null),
  })

  useEffect(() => {
    partnersApi
      .directory()
      .then((r) => setPartners(r.partners.slice(0, 6)))
      .catch(() => setPartners([]))
    const previous = document.title
    document.title = 'Hello Kalyani · Invitations for every celebration'
    return () => {
      document.title = previous
    }
  }, [])

  return (
    <div className="lp">
      <div className="lp-panel">
        <header className="lp-nav">
          <Link to="/" className="lp-logo">
            <span className="lp-logo-mark" aria-hidden="true">
              ✦
            </span>
            Hello Kalyani
          </Link>
          <nav className="lp-links" aria-label="Main">
            <a href="#how">How it works</a>
            <a href="#pricing">Pricing</a>
            <Link to="/photographers">Photographers</Link>
          </nav>
          <div className="lp-nav-actions">
            <Link to="/sign-in" className="lp-link-quiet">
              Sign in
            </Link>
            <Link to="/sign-in" className="lp-pill lp-pill-dark lp-pill-sm">
              Get started
            </Link>
          </div>
        </header>

        <section className="lp-hero">
          <div className="lp-hero-grid">
            <div className="lp-hero-copy">
              <h1>
                A place to invite everyone to your celebration.
              </h1>
              <p className="lp-lede">
                Make an invitation page for a wedding, housewarming or any event. Share it on WhatsApp, see who is coming and
                what they will eat, and keep every guest, wish and rupee in one place.
              </p>
              <div className="lp-actions">
                <Link to="/sign-in" className="lp-pill lp-pill-dark">
                  Create your invitation
                </Link>
                <Link to="/photographers" className="lp-pill lp-pill-light">
                  Find a photographer
                </Link>
              </div>
              <ul className="lp-points" aria-label="What you get">
                <li>Guest register</li>
                <li>Personalised WhatsApp messages</li>
                <li>Replies &amp; food counts</li>
                <li>Expense tracker</li>
                <li>Guestbook</li>
                <li>Live stream &amp; album</li>
              </ul>
            </div>

            <div className="lp-hero-art">
              <div className="lp-arch">
                <img src="/namaste.jpg" alt="A woman in a green floral saree and gold jewellery, hands folded in welcome" width="900" height="1200" />
              </div>
              <div className="lp-stage">
                <ul className="lp-cards" aria-label="Kinds of invitation">
                  <li className={`lp-card lp-housewarming${touched === 'housewarming' ? ' is-up' : ''}`} {...touch('housewarming')} style={{ '--r': '-9deg', '--y': '22px', '--z': 1 } as React.CSSProperties} aria-label="Housewarming invitation">
                    <Housewarming />
                  </li>
                  <li className={`lp-card lp-birthday${touched === 'birthday' ? ' is-up' : ''}`} {...touch('birthday')} style={{ '--r': '-4.5deg', '--y': '8px', '--z': 2 } as React.CSSProperties} aria-label="Birthday invitation">
                    <Birthday />
                  </li>
                  <li className={`lp-card lp-wedding lp-card-main${touched === 'wedding' ? ' is-up' : ''}`} {...touch('wedding')} style={{ '--r': '0deg', '--y': '-6px', '--z': 5 } as React.CSSProperties} aria-label="Wedding invitation">
                    <Wedding />
                  </li>
                  <li className={`lp-card lp-baptism${touched === 'baptism' ? ' is-up' : ''}`} {...touch('baptism')} style={{ '--r': '4.5deg', '--y': '8px', '--z': 3 } as React.CSSProperties} aria-label="Baptism invitation">
                    <Baptism />
                  </li>
                  <li className={`lp-card lp-jubilee${touched === 'jubilee' ? ' is-up' : ''}`} {...touch('jubilee')} style={{ '--r': '9deg', '--y': '22px', '--z': 1 } as React.CSSProperties} aria-label="Anniversary invitation">
                    <Jubilee />
                  </li>
                </ul>
              </div>
            </div>
          </div>

        </section>
      </div>

      <section id="how" className="lp-section lp-how" aria-label="How it works">
        <p className="lp-kicker">How it works</p>
        <h2>From first idea to full house</h2>
        <p className="lp-how-lede">Three simple steps, and everything you need to host is already in one place.</p>

        <ol className="lp-steps">
          <li>
            <span className="lp-step-num">1</span>
            <h3>Create it</h3>
            <p>Pick a wedding, housewarming or any event. Add each function with its date and venue, your photos, and choose a look.</p>
          </li>
          <li>
            <span className="lp-step-num">2</span>
            <h3>Share it</h3>
            <p>One clean link for everyone, and a WhatsApp message written for each guest, ready to send in a tap.</p>
          </li>
          <li>
            <span className="lp-step-num">3</span>
            <h3>Run it</h3>
            <p>Watch replies come in, plan the food, track your costs, and go live with the stream and album on the day.</p>
          </li>
        </ol>

        <h3 className="lp-feat-title">Everything in one place</h3>
        <ul className="lp-features">
          {FEATURES.map((f) => (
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

        <div className="lp-how-cta">
          <Link to="/sign-in" className="lp-pill lp-pill-dark">
            Start creating yours
          </Link>
        </div>
      </section>

      <section id="pricing" className="lp-section lp-pricing" aria-label="Pricing">
        <p className="lp-kicker">Pricing</p>
        <h2>Simple pricing</h2>
        <p className="lp-how-lede">One price for each event, and one for photographers who want to be found.</p>
        <div className="lp-plans">
          <article className="lp-plan lp-plan-main">
            <p className="lp-plan-for">For hosts</p>
            <p className="lp-plan-price">
              <span>₹249</span> per event
            </p>
            <ul>
              <li>Invitation page with six looks and a countdown</li>
              <li>Guest register and personalised WhatsApp messages</li>
              <li>Replies with veg and non-veg counts</li>
              <li>Expense tracker and to-do list</li>
              <li>Guestbook for wishes you approve</li>
              <li>Live stream and photo album links</li>
              <li>Co-hosts to help you manage</li>
            </ul>
            <Link to="/sign-in" className="lp-pill lp-pill-dark">
              Start an event
            </Link>
          </article>
          <article className="lp-plan">
            <p className="lp-plan-for">For photographers</p>
            <p className="lp-plan-price">
              <span>₹199</span> enrollment
            </p>
            <ul>
              <li>Your own portfolio page in the photographers directory</li>
              <li>Enquiries from families, in your inbox</li>
              <li>Be attached to a host’s event and credited on its page</li>
              <li>Share your album and live stream links with the family</li>
            </ul>
            <Link to="/photographer" className="lp-pill lp-pill-light">
              Enroll as a photographer
            </Link>
          </article>
        </div>
      </section>

      {partners.length > 0 && (
        <section className="lp-section" aria-label="Photographers">
          <div className="lp-section-head">
            <h2>Photographers</h2>
            <Link to="/photographers" className="lp-link-quiet">
              See all →
            </Link>
          </div>
          <PartnerCards partners={partners} />
        </section>
      )}

      <section className="lp-section lp-cta">
        <h2>Are you a photographer?</h2>
        <p>Show your work to families planning their celebration, and share albums and live streams through their invitation.</p>
        <Link to="/photographer" className="lp-pill lp-pill-dark">
          Create your portfolio
        </Link>
      </section>

      <footer className="lp-footer">
        <nav className="legal-links" aria-label="Policies">
        <Link to="/privacy">Privacy</Link>
        <Link to="/terms">Terms</Link>
        <Link to="/refunds">Refunds</Link>
        <Link to="/contact">Contact</Link>
        </nav>
        <span>© {new Date().getFullYear()} Besyd</span>
      </footer>
    </div>
  )
}

/* The five cards: small invitations, each in its own style. Text is sized in the card's own width, so they scale together. */

function Wedding() {
  return (
    <div className="lp-in lp-in-wedding">
      <p className="lp-in-kicker">Together with our families</p>
      <p className="lp-in-names">
        Revanth
        <span>&amp;</span>
        Athira
      </p>
      <p className="lp-in-rule" aria-hidden="true" />
      <p className="lp-in-date">24 · 01 · 2027</p>
      <p className="lp-in-place">Kochi</p>
      <span className="lp-in-btn">Confirm your presence</span>
    </div>
  )
}

function Housewarming() {
  return (
    <div className="lp-in lp-in-house">
      <svg viewBox="0 0 64 56" aria-hidden="true" className="lp-in-icon">
        <path d="M6 28 32 6l26 22" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M13 26v26h38V26" fill="none" stroke="currentColor" strokeWidth="5" strokeLinejoin="round" />
        <rect x="27" y="34" width="10" height="18" fill="currentColor" />
      </svg>
      <p className="lp-in-title">Griha Pravesham</p>
      <p className="lp-in-sub">Thomas Family</p>
      <p className="lp-in-date">5 Feb 2027</p>
    </div>
  )
}

function Birthday() {
  return (
    <div className="lp-in lp-in-birthday">
      <p className="lp-in-sub">Anu turns</p>
      <p className="lp-in-big">7</p>
      <p className="lp-in-title">Come and celebrate!</p>
      <p className="lp-in-date">Sat · 4 pm</p>
      <span className="lp-dot lp-dot-a" aria-hidden="true" />
      <span className="lp-dot lp-dot-b" aria-hidden="true" />
      <span className="lp-dot lp-dot-c" aria-hidden="true" />
    </div>
  )
}

function Baptism() {
  return (
    <div className="lp-in lp-in-baptism">
      <svg viewBox="0 0 40 56" aria-hidden="true" className="lp-in-cross">
        <path d="M20 4v48M6 18h28" stroke="currentColor" strokeWidth="5" strokeLinecap="round" fill="none" />
      </svg>
      <p className="lp-in-kicker">Baptism</p>
      <p className="lp-in-names lp-in-names-small">Joel Mathew</p>
      <p className="lp-in-date">St. Mary’s Church</p>
      <p className="lp-in-place">12 March 2027</p>
    </div>
  )
}

function Jubilee() {
  return (
    <div className="lp-in lp-in-jubilee">
      <p className="lp-in-big">25</p>
      <p className="lp-in-kicker">years together</p>
      <p className="lp-in-title">Silver Jubilee</p>
      <p className="lp-in-sub">Mathew &amp; Mary</p>
    </div>
  )
}
