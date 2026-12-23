import { themeStyle } from '../themes'
import { jump } from './EditorialView'
import { Countdown, FunctionActions, FunctionFacts, focus, monogramLetters, Tail, TemplateLoader, useBasics, type TemplateProps } from './common'
import { Reveal } from './Reveal'
import { longDate, shortDate, startOf, timeRange } from './time'

/**
 * Template "Monogram": cinematic. Initials over a full photo, an invitation with
 * a framed photo, a countdown band, and the programme as a timeline.
 */
export function MonogramView(props: TemplateProps) {
  const b = useBasics(props)
  const { event, functions, w, live, frame, id, photoAt, start, now } = b
  const [a, c] = monogramLetters(props.page)
  const hero = photoAt(0)
  const framed = photoAt(1)
  const band = photoAt(2)
  const first = functions[0]
  const time = first ? timeRange(first) : null
  const counting = event.showCountdown && !!start && start.getTime() > now

  return (
    <div className={`iv iv-${frame} tpl tpl-mono`} style={themeStyle(event)} lang="en">
      <TemplateLoader b={b} style="monogram" monogram={[a, c]} />

      <section className="mg-hero" id={id('home')}>
        {hero && <img className="mg-hero-img" src={hero.urls.lg} alt="" style={focus(hero)} />}
        <div className="mg-hero-inner">
          <p className="mg-monogram" aria-hidden="true">
            <span>{a}</span>
            {c && <span>{c}</span>}
          </p>
          <h1 className="mg-names">{b.names}</h1>
          {start && <p className="mg-date">{shortDate(start)}</p>}
        </div>
        <a href="#invited" className="mg-down" aria-label={w.scrollToReply} onClick={jump('invited', live)}>
          <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true">
            <path d="M12 4v16M6 14l6 6 6-6" fill="none" stroke="currentColor" strokeWidth="1.2" />
          </svg>
        </a>
      </section>

      <section className="mg-invited" id={id('invited')}>
        {framed && (
          <Reveal live={live} className="mg-frame">
            <img src={framed.urls.md} alt="" style={focus(framed)} />
          </Reveal>
        )}
        <Reveal live={live} className="mg-invited-text">
          <h2 className="mg-script">{w.invitedScript}</h2>
          <p className="mg-small">
            {b.kicker} {b.names}
          </p>
          <p className="mg-message">{event.message ?? w.taglineDefault}</p>
          {start && <p className="mg-when">{longDate(start)}</p>}
          {time && <p className="mg-small">{w.startsAt(time)}</p>}
          <a href="#rsvp" className="tp-btn" onClick={jump('rsvp', live)}>
            {w.confirm}
          </a>
        </Reveal>
      </section>

      {counting && (
        <section className="mg-band" aria-label={w.Days}>
          {band && <img className="mg-band-img" src={band.urls.lg} alt="" style={focus(band)} />}
          <Countdown ms={start!.getTime() - now} b={b} className="mg-count" />
        </section>
      )}

      <section className="mg-programme" id={id('events')} aria-label={w.programme}>
        <Reveal live={live}>
          <p className="iv-label">{b.names}</p>
          <h2 className="tp-heading">{w.programme}</h2>
        </Reveal>
        <ol className="mg-timeline">
          {functions.map((f) => {
            const date = startOf(f)
            return (
              <li key={f.id}>
                <Reveal live={live}>
                  <time className="mg-time">{timeRange(f) ?? (date ? shortDate(date) : w.tba)}</time>
                  <h3 className="mg-fn">{f.name}</h3>
                  <FunctionFacts f={f} b={b} />
                  <FunctionActions f={f} b={b} />
                </Reveal>
              </li>
            )
          })}
        </ol>
      </section>

      <Tail b={b} />
    </div>
  )
}
