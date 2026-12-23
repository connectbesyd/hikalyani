import { useId } from 'react'
import { themeStyle } from '../themes'
import { Link } from 'react-router'
import { jump, PRODUCT_NAME } from './EditorialView'
import { Countdown, FunctionActions, FunctionFacts, focus, number2, monogramLetters, Tail, TemplateLoader, useBasics, type TemplateProps } from './common'
import { Reveal } from './Reveal'
import { shortDate, startOf } from './time'

/**
 * Template "Arch": airy and minimal. A tall headline, and every function as an
 * arched photo with its number, date and name underneath.
 */
export function ArchView(props: TemplateProps) {
  const b = useBasics(props)
  const { event, functions, w, live, frame, id, photoAt, start, now } = b
  const lines = event.type === 'wedding' ? (functions.length > 1 ? w.saveTheDates : w.saveTheDate) : w.inviteLines
  const [a] = monogramLetters(props.page)

  return (
    <div className={`iv iv-${frame} tpl tpl-arch`} style={themeStyle(event)} lang="en">
      <TemplateLoader b={b} style="arch" />

      <header className="ar-top">
        {live ? (
          <Link to="/" className="ar-mark ar-brand">
            {PRODUCT_NAME}
          </Link>
        ) : (
          <span className="ar-mark ar-brand">{PRODUCT_NAME}</span>
        )}
        <nav className="ar-links" aria-label="Sections">
          <a href="#events" onClick={jump('events', live)}>
            {w.navEvents}
          </a>
          {b.hasGallery && (
            <a href="#gallery" onClick={jump('gallery', live)}>
              {w.navGallery}
            </a>
          )}
          {b.hasWishes && (
            <a href="#wishes" onClick={jump('wishes', live)}>
              {w.navWishes}
            </a>
          )}
          {b.venueFn && (
            <a href="#location" onClick={jump('location', live)}>
              {w.navLocation}
            </a>
          )}
        </nav>
        <a href="#rsvp" className="ar-attend" onClick={jump('rsvp', live)}>
          {w.navAttending} →
        </a>
      </header>

      <section className="ar-hero" id={id('home')}>
        <div className="ar-title">
          <h1 className="ar-heading">
            {lines.map((l) => (
              <span key={l}>{l}</span>
            ))}
          </h1>
          <p className="ar-names">{b.names}</p>
          {start && <p className="ar-date">{shortDate(start)}</p>}
          <Badge text={w.invitedBadge} />
        </div>

        <ol className="ar-arches" aria-label={w.navEvents}>
          {functions.map((f, i) => {
            const photo = photoAt(i)
            const date = startOf(f)
            return (
              <li key={f.id} className="ar-item">
                <a href={`#fn-${i}`} className="ar-arch" onClick={jump(`fn-${i}`, live)}>
                  <span className="ar-arch-photo">
                    {photo ? <img src={photo.urls.md} alt="" style={focus(photo)} /> : <span className="ar-arch-fill" aria-hidden="true">{a}</span>}
                  </span>
                  <span className="ar-num" aria-hidden="true">
                    {number2(i)}
                  </span>
                </a>
                <span className="ar-stem" aria-hidden="true" />
                {date && <time className="ar-when">{shortDate(date)}</time>}
                <span className="ar-fn">{f.name}</span>
              </li>
            )
          })}
        </ol>
      </section>

      <section className="ar-intro">
        <Reveal live={live}>
          <p className="iv-label">{b.kicker}</p>
          <p className="ar-message">{event.message ?? w.taglineDefault}</p>
          {event.showCountdown && start && start.getTime() > now && <Countdown ms={start.getTime() - now} b={b} />}
        </Reveal>
      </section>

      <section id={id('events')} className="ar-details" aria-label={w.navEvents}>
        {functions.map((f, i) => (
          <article key={f.id} className="ar-detail" id={id(`fn-${i}`)}>
            <Reveal live={live}>
              <span className="ar-detail-num" aria-hidden="true">
                {number2(i)}
              </span>
              <h2 className="tp-heading">{f.name}</h2>
              <FunctionFacts f={f} b={b} />
              <FunctionActions f={f} b={b} />
            </Reveal>
          </article>
        ))}
      </section>

      <Tail b={b} />
    </div>
  )
}

/** The round "you are invited" seal. */
function Badge({ text }: { text: string }) {
  const id = useId()
  const label = `${text} · ${text} · `
  return (
    <svg className="ar-badge" viewBox="0 0 120 120" aria-hidden="true">
      <defs>
        <path id={id} d="M60,60 m-42,0 a42,42 0 1,1 84,0 a42,42 0 1,1 -84,0" />
      </defs>
      <text className="ar-badge-text">
        <textPath href={`#${id}`} startOffset="0">
          {label.toUpperCase()}
        </textPath>
      </text>
      <circle cx="60" cy="60" r="3" fill="currentColor" />
    </svg>
  )
}
