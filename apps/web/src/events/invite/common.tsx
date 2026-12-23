import { useState } from 'react'
import { Link } from 'react-router'
import type { EventFunction, InvitePage, Photo } from '../../api'
import { Gallery } from './Gallery'
import { downloadCalendar, Loader, PRODUCT_NAME, mapSearch, readAnswered, ReplyFab, ReplyReminder, useLoader, useNow, WallButton, writeAnswered, type InviteFrame, type LoaderStyle } from './EditorialView'
import { MediaSections } from './MediaSections'
import { ReplyForm } from './ReplyForm'
import { Reveal } from './Reveal'
import { dayInWords, firstStart, longDate, shortDate, splitDuration, startOf } from './time'
import { WORDS } from './words'
import './templates.css'

export interface TemplateProps {
  page: InvitePage
  token?: string
  frame: InviteFrame
}

const pad2 = (n: number) => String(n).padStart(2, '0')
export const number2 = (i: number) => `${pad2(i + 1)}.`

/** Two letters for a monogram: the couple's initials, or the first two words of the title. */
export function monogramLetters(page: InvitePage): [string, string] {
  const { event } = page
  if (event.type === 'wedding' && event.name1 && event.name2) return [event.name1[0].toUpperCase(), event.name2[0].toUpperCase()]
  const words = event.title.split(/\s+/).filter(Boolean)
  return [(words[0]?.[0] ?? 'H').toUpperCase(), (words[1]?.[0] ?? '').toUpperCase()]
}

/** What every template works out from the page the same way. */
export function useBasics({ page, token, frame }: TemplateProps) {
  const { event, functions } = page
  const w = WORDS.en
  const live = frame === 'live'
  const couple = event.type === 'wedding' && !!event.name1 && !!event.name2
  const names = couple ? `${event.name1} & ${event.name2}` : event.title
  const start = firstStart(functions)
  const now = useNow(frame === 'thumb' ? null : 1000)
  const [answered, setAnswered] = useState(() => live && !!token && readAnswered(token))
  const loading = useLoader(live)
  const photos = [event.hero, ...event.gallery].filter((p): p is Photo => !!p)
  const photoAt = (i: number): Photo | null => (photos.length ? photos[i % photos.length] : null)
  const kicker =
    event.welcomeLine ??
    (event.type === 'wedding' ? w.kickerWedding : event.type === 'housewarming' ? w.kickerHousewarming : w.kickerOther)
  return {
    page,
    token,
    frame,
    event,
    functions,
    w,
    live,
    couple,
    names,
    start,
    now,
    answered,
    setAnswered,
    loading,
    photoAt,
    kicker,
    venueFn: functions.find((f) => f.venueName || f.venueAddress),
    hasGallery: event.gallery.length > 0,
    hasWishes: event.showWishes && frame !== 'thumb',
    /** An anchor only on the real page. */
    id: (s: string) => (live ? s : undefined),
  }
}
export type Basics = ReturnType<typeof useBasics>

/** The opening screen with the couple's (or the event's) name, on the real page only. */
export function TemplateLoader({ b, style, monogram }: { b: Basics; style: LoaderStyle; monogram?: [string, string] }) {
  if (!b.live) return null
  const { event } = b
  return (
    <Loader
      names={b.couple ? [event.name1!, event.name2!] : [event.title]}
      weds={'&'}
      done={!b.loading}
      style={style}
      monogram={monogram}
    />
  )
}

export const focus = (p: Photo) => ({ objectPosition: `${p.focalX * 100}% ${p.focalY * 100}%` })

/** Days, hours, minutes, seconds to go. */
export function Countdown({ ms, b, className = '' }: { ms: number; b: Basics; className?: string }) {
  const d = splitDuration(Math.max(ms, 0))
  const parts: [string, string][] = [
    [String(d.days), b.w.Days],
    [pad2(d.hours), b.w.Hours],
    [pad2(d.minutes), b.w.Minutes],
    [pad2(d.seconds), b.w.Seconds],
  ]
  return (
    <div className={`tp-count ${className}`} role="timer" aria-label={parts.map(([n, l]) => `${n} ${l}`).join(', ')}>
      {parts.map(([n, l]) => (
        <span key={l} aria-hidden="true">
          <b>{n}</b>
          <i>{l}</i>
        </span>
      ))}
    </div>
  )
}

/** Calendar and map buttons of one function. */
export function FunctionActions({ f, b, className = 'tp-btn' }: { f: EventFunction; b: Basics; className?: string }) {
  return (
    <div className="tp-actions">
      {startOf(f) && (
        <button type="button" className={className} onClick={() => downloadCalendar(f, b.event.title)}>
          {b.w.addToCalendar}
        </button>
      )}
      {(f.mapsUrl || f.venueName || f.venueAddress) && (
        <a
          className={className}
          href={f.mapsUrl ?? mapSearch([f.venueName, f.venueAddress].filter(Boolean).join(', '))}
          target="_blank"
          rel="noreferrer"
        >
          {b.w.viewMap}
        </a>
      )}
    </div>
  )
}

/** Date, time and venue of a function, as plain lines. */
export function FunctionFacts({ f, b }: { f: EventFunction; b: Basics }) {
  const start = startOf(f)
  const venue = [f.venueName, f.venueAddress].filter(Boolean).join(', ')
  return (
    <p className="tp-facts">
      <span>{start ? longDate(start) : b.w.tba}</span>
      {venue && <span>{venue}</span>}
    </p>
  )
}

/** The same ending for every template: reply, stream and album, gallery, wishes, location, footer. */
export function Tail({ b }: { b: Basics }) {
  const { w, event, page, live, frame, token } = b
  const first = b.functions[0]
  const venueFn = b.venueFn
  return (
    <>
      <section className="tp-rsvp" id={b.id('rsvp')}>
        <Reveal live={live}>
          <p className="iv-label">{w.kindlyReply}</p>
          <h2 className="tp-heading">{w.willYouJoin.join(' ')}</h2>
          {first && <p className="tp-sub">{first.name}</p>}
          {event.replyBy && (
            <p className="tp-sub">
              {w.confirmBy(dayInWords(event.replyBy)).map((part, i) => (i === 1 ? <strong key={i}>{part}</strong> : part))}
            </p>
          )}
        </Reveal>
        <Reveal live={live}>
          <ReplyForm
            token={token}
            words={w}
            preview={page.preview || !live}
            onAnswered={() => {
              b.setAnswered(true)
              if (token) writeAnswered(token)
            }}
          />
        </Reveal>
      </section>

      {frame !== 'thumb' && <MediaSections media={page.media} words={w} live={live} now={b.now} />}

      {b.hasGallery && (
        <section className="iv-gallery-section" id={b.id('gallery')}>
          <Reveal live={live} className="iv-section-head">
            <p className="iv-label">{w.moments}</p>
            <h2 className="iv-heading">{(b.couple ? w.ourStory : w.inPictures).join(' ')}</h2>
          </Reveal>
          <Gallery photos={event.gallery} words={w} interactive={frame !== 'thumb'} />
        </section>
      )}

      {b.hasWishes && (
        <section className="iv-wall-band" id={b.id('wishes')} aria-label={w.wishesTitle.join(' ')}>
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

      {venueFn && (
        <section className="tp-location" id={b.id('location')}>
          <Reveal live={live}>
            <p className="iv-label">{w.findingUs}</p>
            <h2 className="tp-heading">{venueFn.venueName ?? venueFn.name}</h2>
            {venueFn.venueAddress && <p className="tp-sub">{venueFn.venueAddress}</p>}
            <a
              className="tp-btn"
              href={
                venueFn.mapsUrl ??
                `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent([venueFn.venueName, venueFn.venueAddress].filter(Boolean).join(', '))}`
              }
              target="_blank"
              rel="noreferrer"
            >
              {w.directions}
            </a>
          </Reveal>
          {frame !== 'thumb' && (
            <iframe
              className="tp-map"
              title="Venue map"
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
              src={`https://www.google.com/maps?q=${encodeURIComponent([venueFn.venueName, venueFn.venueAddress].filter(Boolean).join(', '))}&output=embed`}
            />
          )}
        </section>
      )}

      <footer className="iv-footer">
        <p className="iv-label">{w.withLove}</p>
        <p className="iv-footer-names">{b.names}</p>
        {b.start && <p className="iv-footer-date">{shortDate(b.start)}</p>}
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
        {frame !== 'thumb' && (
          live ? (
            <Link to="/" className="iv-footer-visit">
              Create your own invitation with {PRODUCT_NAME} →
            </Link>
          ) : (
            <span className="iv-footer-visit">Create your own invitation with {PRODUCT_NAME} →</span>
          )
        )}
        <p className="iv-footer-credit">
          Made by{' '}
          <a href="https://besyd.in" target="_blank" rel="noreferrer">
            Besyd
          </a>
          {" · "}
          <a href="/privacy">Privacy</a>
        </p>
      </footer>

      {live && !b.answered && <ReplyFab label={w.confirm} />}
      <ReplyReminder slug={b.token} words={w} enabled={live && !b.answered && !b.page.preview} />
    </>
  )
}
