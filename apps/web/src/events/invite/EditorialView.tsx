import { useEffect, useRef, useState } from 'react'
import type { EventFunction, InvitePage } from '../../api'
import { themeStyle } from '../themes'
import { Gallery } from './Gallery'
import { MediaSections } from './MediaSections'
import { Reveal } from './Reveal'
import { Link } from 'react-router'
import { ReplyForm } from './ReplyForm'
import { calendarFile, dayInWords, firstStart, longDate, shortDate, splitDuration, startOf, timeRange } from './time'
import { WORDS, type Words } from './words'
import './invite.css'

/** The product's name, shown top left of every public page instead of the host's name. */
export const PRODUCT_NAME = 'Hello Kalyani'

/**
 * Where the page is drawn:
 * - 'live': the guest's own page (/revanth-weds-athira-24-01-27): opening loader, fixed menu, scroll effects.
 * - 'phone': the builder's phone-sized preview, inside a frame.
 * - 'thumb': a small theme card; nothing moves.
 */
export type InviteFrame = 'live' | 'phone' | 'thumb'

export const num = (n: number) => `/${String(n).padStart(2, '0')}.`
export const mapSearch = (q: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`

/**
 * The guest page, in Besyd's editorial layout, in the event's theme: hero
 * photo with the names, reply form, countdown, a panel per function,
 * gallery, location and footer.
 */
export function EditorialView({ page, token, frame = 'live' }: { page: InvitePage; token?: string; frame?: InviteFrame }) {
  const { event, functions } = page
  const w = WORDS.en
  const live = frame === 'live'
  const couple = event.type === 'wedding' && !!event.name1 && !!event.name2
  const start = firstStart(functions)
  const first = functions[0]
  const venueFn = functions.find((f) => f.venueName || f.venueAddress)
  const hasGallery = event.gallery.length > 0
  const hasWishes = event.showWishes && frame !== 'thumb'
  const byLine = couple ? `${event.name1} + ${event.name2}` : event.title
  const kicker =
    event.welcomeLine ??
    (event.type === 'wedding' ? w.kickerWedding : event.type === 'housewarming' ? w.kickerHousewarming : w.kickerOther)
  const [answered, setAnswered] = useState(() => live && !!token && readAnswered(token))
  const now = useNow(frame === 'thumb' ? null : 1000)
  const loading = useLoader(live)
  const id = (s: string) => (live ? s : undefined) // anchors only on the real page

  return (
    <div className={`iv iv-${frame}`} style={themeStyle(event)} lang="en">
      {live && <Loader names={couple ? [event.name1!, event.name2!] : [event.title]} weds={'weds'} done={!loading} />}

      <Nav words={w} live={live} hasGallery={hasGallery} hasWishes={hasWishes} hasVenue={!!venueFn} />

      <section className={`iv-hero${event.hero ? ' has-photo' : ''}`} id={id('home')}>
        {event.hero && (
          <img
            className="iv-hero-img"
            src={event.hero.urls.lg}
            alt=""
            style={{ objectPosition: `${event.hero.focalX * 100}% ${event.hero.focalY * 100}%` }}
          />
        )}
        <div className="iv-hero-inner">
          <p className="iv-hero-kicker">{kicker}</p>
          <h1 className="iv-hero-names">
            {couple ? (
              <>
                <span>{event.name1}</span> <span className="iv-amp">&amp;</span> <span>{event.name2}</span>
              </>
            ) : (
              <span>{event.title}</span>
            )}
          </h1>
          {start && <p className="iv-label iv-label-light">{longDate(start)}</p>}
          {event.showCountdown && start && start.getTime() > now && (
            <HeroCount ms={start.getTime() - now} words={w} />
          )}
        </div>
        <div className="iv-hero-cta">
          <a href="#rsvp" className="iv-btn iv-btn-hero" onClick={jump('rsvp', live)}>
            {w.confirm}
          </a>
        </div>
        <a href="#rsvp" className="iv-hero-down" aria-label={w.scrollToReply} onClick={jump('rsvp', live)}>
          <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
            <path d="M12 4v16M6 14l6 6 6-6" fill="none" stroke="currentColor" strokeWidth="1.2" />
          </svg>
        </a>
      </section>

      <section className="iv-split iv-rsvp-section" id={id('rsvp')}>
        <div className="iv-panel">
          <span className="iv-panel-num">{num(1)}</span>
          <Reveal live={live} className="iv-panel-body">
            <p className="iv-label iv-label-light">{w.kindlyReply}</p>
            <h2 className="iv-display">
              {w.willYouJoin[0]}
              <br />
              {w.willYouJoin[1]}
            </h2>
            {first && (
              <ul className="iv-facts">
                <li>
                  <span>{w.event}</span>
                  <span>{first.name}</span>
                </li>
                <Facts fn={first} words={w} />
              </ul>
            )}
            {event.replyBy && (
              <p className="iv-panel-text">
                {w.confirmBy(dayInWords(event.replyBy)).map((part, i) => (i === 1 ? <strong key={i}>{part}</strong> : part))}
              </p>
            )}
          </Reveal>
        </div>
        <div className="iv-split-content">
          <Reveal live={live}>
            <ReplyForm
              token={token}
              words={w}
              preview={page.preview || !live}
              onAnswered={() => {
                setAnswered(true)
                if (token) writeAnswered(token)
              }}
            />
          </Reveal>
        </div>
      </section>

      {frame !== 'thumb' && <MediaSections media={page.media} words={w} live={live} now={now} />}

      {hasWishes && (
        <section className="iv-wall-band" id={id('wishes')} aria-label={w.wishesTitle.join(' ')}>
          <Reveal live={live} className="iv-wall-band-inner">
            <p className="iv-label">{w.wishesLabel}</p>
            <h2 className="iv-heading">{w.wishesTitle.join(' ')}</h2>
            <p className="iv-wishes-count">
              {page.wishes.length > 0 ? `${w.wishesCount(page.wishes.length)} · ` : ''}
              {w.wallTeaser}
            </p>
            <WallButton slug={token} live={live} className="iv-btn iv-btn-dark" label={w.enterWall} />
          </Reveal>
        </section>
      )}

      <section className="iv-intro">
        <Reveal live={live}>
          <p className="iv-label">{w.together}</p>
          <p className="iv-intro-line">{event.message ?? w.taglineDefault}</p>
          {event.showCountdown && start && <BigCount ms={start.getTime() - now} words={w} wedding={event.type === 'wedding'} />}
        </Reveal>
      </section>

      <section id={id('events')} aria-label={w.navEvents}>
        {functions.map((f, i) => (
          <article key={f.id} className="iv-split iv-split-solo">
            <div className="iv-panel">
              <span className="iv-panel-num">{num(i + 2)}</span>
              <Reveal live={live} className="iv-panel-body">
                <p className="iv-label iv-label-light">{byLine}</p>
                <h2 className="iv-display">{f.name}</h2>
                <ul className="iv-facts">
                  <Facts fn={f} words={w} />
                </ul>
                <div className="iv-panel-actions">
                  {startOf(f) && (
                    <button type="button" className="iv-btn iv-btn-light" onClick={() => downloadCalendar(f, event.title)}>
                      {w.addToCalendar}
                    </button>
                  )}
                  {(f.mapsUrl || f.venueName || f.venueAddress) && (
                    <a
                      className="iv-btn iv-btn-light"
                      href={f.mapsUrl ?? mapSearch([f.venueName, f.venueAddress].filter(Boolean).join(', '))}
                      target="_blank"
                      rel="noreferrer"
                    >
                      {w.viewMap}
                    </a>
                  )}
                </div>
              </Reveal>
            </div>
          </article>
        ))}
      </section>

      {hasGallery && (
        <section className="iv-gallery-section" id={id('gallery')}>
          <Reveal live={live} className="iv-section-head">
            <p className="iv-label">{w.moments}</p>
            <h2 className="iv-heading">
              {(couple ? w.ourStory : w.inPictures)[0]}
              <br />
              {(couple ? w.ourStory : w.inPictures)[1]}
            </h2>
          </Reveal>
          <Gallery photos={event.gallery} words={w} interactive={frame !== 'thumb'} />
        </section>
      )}

      {venueFn && (
        <section className="iv-split iv-split-reverse" id={id('location')}>
          <div className="iv-panel">
            <span className="iv-panel-num">{num(functions.length + 2)}</span>
            <Reveal live={live} className="iv-panel-body">
              <p className="iv-label iv-label-light">{w.findingUs}</p>
              <h2 className="iv-display">{venueFn.venueName ?? venueFn.name}</h2>
              {venueFn.venueAddress && <p className="iv-panel-text">{venueFn.venueAddress}</p>}
              <a
                className="iv-btn iv-btn-light"
                href={
                  venueFn.mapsUrl ??
                  `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(
                    [venueFn.venueName, venueFn.venueAddress].filter(Boolean).join(', '),
                  )}`
                }
                target="_blank"
                rel="noreferrer"
              >
                {w.directions}
              </a>
            </Reveal>
          </div>
          <div className="iv-split-map">
            {frame === 'thumb' ? null : (
              <iframe
                title="Venue map"
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
                src={`https://www.google.com/maps?q=${encodeURIComponent(
                  [venueFn.venueName, venueFn.venueAddress].filter(Boolean).join(', '),
                )}&output=embed`}
              />
            )}
          </div>
        </section>
      )}

      <footer className="iv-footer">
        <p className="iv-label">{w.withLove}</p>
        <p className="iv-footer-names">{couple ? `${event.name1} & ${event.name2}` : event.title}</p>
        {start && <p className="iv-footer-date">{shortDate(start)}</p>}
        {event.contactPhone && (
          <p className="iv-footer-contact">
            {w.questions} <a href={`tel:${event.contactPhone.replace(/[^\d+]/g, '')}`}>{event.contactPhone}</a>
          </p>
        )}
        {page.photographer && frame !== 'thumb' && (
          <p className="iv-footer-credit">
            {w.photographyBy}{' '}
            {live ? <Link to={`/p/${page.photographer.slug}`}>{page.photographer.studioName}</Link> : page.photographer.studioName}
          </p>
        )}
        {frame !== 'thumb' &&
          (live ? (
            <Link to="/" className="iv-footer-visit">
              Create your own invitation with {PRODUCT_NAME} →
            </Link>
          ) : (
            <span className="iv-footer-visit">Create your own invitation with {PRODUCT_NAME} →</span>
          ))}
        <p className="iv-footer-credit">
          Made by{' '}
          <a href="https://besyd.in" target="_blank" rel="noreferrer">
            Besyd
          </a>
          {" · "}
          <a href="/privacy">Privacy</a>
        </p>
      </footer>

      {live && !answered && <ReplyFab label={w.confirm} />}
      <ReplyReminder slug={token} words={w} enabled={live && !answered && !page.preview} />
    </div>
  )
}

/* ---------- Pieces ---------- */

export function Facts({ fn, words: w }: { fn: EventFunction; words: Words }) {
  const start = startOf(fn)
  const time = timeRange(fn)
  const venue = [fn.venueName, fn.venueAddress].filter(Boolean).join(', ')
  return (
    <>
      <li>
        <span>{w.date}</span>
        <span>{start ? longDate(start) : w.tba}</span>
      </li>
      {time && (
        <li>
          <span>{w.time}</span>
          <span>{time}</span>
        </li>
      )}
      {venue && (
        <li>
          <span>{w.venue}</span>
          <span>{venue}</span>
        </li>
      )}
    </>
  )
}

function Nav({
  words: w,
  live,
  hasGallery,
  hasWishes,
  hasVenue,
}: {
  words: Words
  live: boolean
  hasGallery: boolean
  hasWishes: boolean
  hasVenue: boolean
}) {
  const [scrolled, setScrolled] = useState(false)
  const [open, setOpen] = useState(false)
  useEffect(() => {
    if (!live) return
    const onScroll = () => setScrolled(window.scrollY > 40)
    window.addEventListener('scroll', onScroll, { passive: true })
    onScroll()
    return () => window.removeEventListener('scroll', onScroll)
  }, [live])
  const link = (target: string, label: string, cta = false) => (
    <a
      href={`#${target}`}
      className={cta ? 'iv-nav-cta' : undefined}
      onClick={(e) => {
        setOpen(false)
        jump(target, live)(e)
      }}
    >
      {label}
    </a>
  )
  return (
    <header className={`iv-nav${scrolled ? ' is-scrolled' : ''}${open ? ' is-open' : ''}`}>
      {live ? (
        <Link to="/" className="iv-nav-brand">
          {PRODUCT_NAME}
        </Link>
      ) : (
        <span className="iv-nav-brand">{PRODUCT_NAME}</span>
      )}
      <button
        type="button"
        className="iv-nav-toggle"
        aria-label={w.openMenu}
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <span />
        <span />
      </button>
      <nav className="iv-nav-links">
        {link('events', w.navEvents)}
        {hasGallery && link('gallery', w.navGallery)}
        {hasWishes && link('wishes', w.navWishes)}
        {hasVenue && link('location', w.navLocation)}
        {link('rsvp', w.navAttending, true)}
      </nav>
    </header>
  )
}

export function HeroCount({ ms, words: w }: { ms: number; words: Words }) {
  const d = splitDuration(ms)
  const parts: [string, string][] = [
    [String(d.days), w.days],
    [pad(d.hours), w.hrs],
    [pad(d.minutes), w.min],
    [pad(d.seconds), w.sec],
  ]
  return (
    <div className="iv-hero-count" role="timer" aria-label="Countdown">
      {parts.map(([n, label], i) => (
        <span key={label} className="iv-hero-count-part">
          {i > 0 && <i aria-hidden="true" />}
          <span>
            <b>{n}</b>
            {label}
          </span>
        </span>
      ))}
    </div>
  )
}

function BigCount({ ms, words: w, wedding }: { ms: number; words: Words; wedding: boolean }) {
  if (ms <= 0) return <p className="iv-countdown-done">{wedding ? w.justMarried : w.celebrated}</p>
  const d = splitDuration(ms)
  return (
    <div className="iv-countdown">
      {(
        [
          [d.days, w.Days],
          [d.hours, w.Hours],
          [d.minutes, w.Minutes],
          [d.seconds, w.Seconds],
        ] as const
      ).map(([n, label]) => (
        <div key={label}>
          <strong>{n}</strong>
          <span>{label}</span>
        </div>
      ))}
    </div>
  )
}

/** The opening screen with the names, while the page and photo load (at least 1.8 s, at most 5 s). */
/** How the opening screen looks: each template has its own. */
export type LoaderStyle = 'editorial' | 'arch' | 'monogram'

/**
 * The opening screen of every public page: the couple's names (or the event's name) while the page loads.
 * `monogram` adds their initials in script above the names.
 */
export function Loader({
  names,
  weds,
  done,
  style = 'editorial',
  monogram,
}: {
  names: string[]
  weds: string
  done: boolean
  style?: LoaderStyle
  monogram?: [string, string]
}) {
  const [gone, setGone] = useState(false)
  useEffect(() => {
    if (!done) return
    const t = setTimeout(() => setGone(true), 900)
    return () => clearTimeout(t)
  }, [done])
  if (gone) return null
  return (
    <div className={`iv-loader iv-loader-${style}${done ? ' is-done' : ''}`} aria-hidden="true">
      <div className="iv-loader-inner">
        {monogram && (
          <span className="iv-loader-letters">
            <span>{monogram[0]}</span>
            {monogram[1] && <span>{monogram[1]}</span>}
          </span>
        )}
        <span className="iv-loader-name">{names[0]}</span>
        {names[1] && (
          <>
            {weds && <span className="iv-loader-weds">{weds}</span>}
            <span className="iv-loader-name iv-loader-name-2">{names[1]}</span>
          </>
        )}
        <span className="iv-loader-line" />
      </div>
    </div>
  )
}

/** Phones only (by CSS): shown while neither the hero nor the reply form is on screen. */
export function ReplyFab({ label }: { label: string }) {
  const [show, setShow] = useState(false)
  useEffect(() => {
    if (!('IntersectionObserver' in window)) return
    const seen = { home: true, rsvp: false }
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((en) => (seen[en.target.id as 'home' | 'rsvp'] = en.isIntersecting))
        setShow(!seen.home && !seen.rsvp)
      },
      { threshold: 0.15 },
    )
    ;['home', 'rsvp'].forEach((x) => {
      const el = document.getElementById(x)
      if (el) io.observe(el)
    })
    return () => io.disconnect()
  }, [])
  if (!show) return null
  return (
    <a href="#rsvp" className="iv-fab" onClick={jump('rsvp', true)}>
      {label}
    </a>
  )
}

/**
 * A gentle popup for a guest who has not replied: when they reach the end of the
 * page, move to leave (desktop), or have been here a while. Once per visit, and not
 * again for a day once dismissed. Never while the reply form is on screen.
 */
/** How long a guest is left alone, in ms (tests shorten these). */
export const REMIND_AFTER = { idle: 45_000, bottomGrace: 5000, leaveGrace: 8000 }

export function ReplyReminder({
  slug,
  words,
  enabled,
}: {
  slug: string | undefined
  words: { reminderTitle: string; reminderText: string; reminderNow: string; reminderLater: string }
  enabled: boolean
}) {
  const [open, setOpen] = useState(false)
  const now = useRef<HTMLButtonElement>(null)
  const key = `reminded:${slug}`

  useEffect(() => {
    if (!enabled || !slug) return
    try {
      if (sessionStorage.getItem(key) || Date.now() - Number(localStorage.getItem(key) ?? 0) < 24 * 3600_000) return
    } catch {
      /* private mode: remind once per page load */
    }
    const started = Date.now()
    let done = false
    const formVisible = () => {
      const r = document.getElementById('rsvp')?.getBoundingClientRect()
      return !!r && r.top < window.innerHeight && r.bottom > 0
    }
    const fire = () => {
      if (done || formVisible()) return
      done = true
      cleanup()
      setOpen(true)
    }
    const onScroll = () => {
      const doc = document.documentElement
      if (window.scrollY + window.innerHeight >= doc.scrollHeight - 80 && Date.now() - started > REMIND_AFTER.bottomGrace) fire()
    }
    const onLeave = (ev: MouseEvent) => {
      if (ev.clientY <= 0 && Date.now() - started > REMIND_AFTER.leaveGrace) fire()
    }
    const timer = setTimeout(fire, REMIND_AFTER.idle)
    const cleanup = () => {
      clearTimeout(timer)
      window.removeEventListener('scroll', onScroll)
      document.removeEventListener('mouseout', onLeave)
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    document.addEventListener('mouseout', onLeave)
    return cleanup
  }, [enabled, slug, key])

  useEffect(() => {
    if (!open) return
    try {
      sessionStorage.setItem(key, '1')
      localStorage.setItem(key, String(Date.now()))
    } catch {
      /* ignore */
    }
    now.current?.focus()
    const onKey = (ev: KeyboardEvent) => ev.key === 'Escape' && setOpen(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, key])

  if (!open) return null
  return (
    <div className="iv-remind" onClick={() => setOpen(false)}>
      <div className="iv-remind-card" role="dialog" aria-modal="true" aria-labelledby="iv-remind-title" onClick={(ev) => ev.stopPropagation()}>
        <h2 id="iv-remind-title">{words.reminderTitle}</h2>
        <p>{words.reminderText}</p>
        <div className="iv-remind-actions">
          <button
            ref={now}
            type="button"
            className="iv-remind-primary"
            onClick={(ev) => {
              setOpen(false)
              jump("rsvp", true)(ev)
            }}
          >
            {words.reminderNow}
          </button>
          <button type="button" className="iv-remind-later" onClick={() => setOpen(false)}>
            {words.reminderLater}
          </button>
        </div>
      </div>
    </div>
  )
}

/* ---------- Helpers ---------- */

export const pad = (n: number) => String(n).padStart(2, '0')

/** Ticks every `ms` (null: frozen). */
export function useNow(ms: number | null) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (ms === null) return
    const t = setInterval(() => setNow(Date.now()), ms)
    return () => clearInterval(t)
  }, [ms])
  return now
}

/** True while the opening screen shows. */
export function useLoader(live: boolean) {
  const [loading, setLoading] = useState(live)
  useEffect(() => {
    if (!live) return
    const begun = Date.now()
    let done = false
    const finish = () => {
      if (done) return
      done = true
      setTimeout(() => setLoading(false), Math.max(0, 1800 - (Date.now() - begun)))
    }
    if (document.readyState === 'complete') finish()
    else window.addEventListener('load', finish)
    const cap = setTimeout(finish, 5000) // never block the page on a slow connection
    return () => {
      window.removeEventListener('load', finish)
      clearTimeout(cap)
    }
  }, [live])
  return loading
}

/** In-page links: scroll on the real page; do nothing in the builder's previews. */
export function jump(target: string, live: boolean) {
  return (e: { preventDefault: () => void }) => {
    e.preventDefault()
    if (!live) return
    document.getElementById(target)?.scrollIntoView({ behavior: 'smooth' })
    history.replaceState(null, '', `#${target}`)
  }
}

export function downloadCalendar(f: EventFunction, title: string) {
  const ics = calendarFile(f, title)
  if (!ics) return
  const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }))
  const a = Object.assign(document.createElement('a'), { href: url, download: `${f.name}.ics` })
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** A guest has answered on this device: no floating button next time. */
export const readAnswered = (token: string) => {
  try {
    return localStorage.getItem(`replied:${token}`) === '1'
  } catch {
    return false
  }
}
export const writeAnswered = (token: string) => {
  try {
    localStorage.setItem(`replied:${token}`, '1')
  } catch {
    /* private mode: the button just shows again */
  }
}

/** The way into the Wishes Wall. In the builder's previews it is only drawn: there is nowhere to go. */
export function WallButton({ slug, live, className, label }: { slug?: string; live: boolean; className: string; label: string }) {
  if (!live || !slug) return <span className={className}>{label}</span>
  return (
    <Link to={`/${slug}/wishes`} className={className}>
      {label} →
    </Link>
  )
}
