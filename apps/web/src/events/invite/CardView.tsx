import { themeStyle } from '../themes'
import { jump } from './EditorialView'
import { Countdown, FunctionActions, FunctionFacts, focus, Tail, TemplateLoader, useBasics, type TemplateProps } from './common'
import { Reveal } from './Reveal'
import { longDate, shortDate, timeRange } from './time'

/**
 * Template "Card": a classic printed invitation. One centred card with a framed
 * oval photo, the names in script, and each function as a small card below.
 */
export function CardView(props: TemplateProps) {
  const b = useBasics(props)
  const { event, functions, w, live, frame, id, photoAt, start, now } = b
  const photo = photoAt(0)
  const counting = event.showCountdown && !!start && start.getTime() > now

  return (
    <div className={`iv iv-${frame} tpl tpl-card`} style={themeStyle(event)} lang="en">
      <TemplateLoader b={b} style="arch" />

      <section className="cd-stage" id={id('home')}>
        <div className="cd-card">
          <p className="iv-label">{b.kicker}</p>
          {photo && (
            <div className="cd-oval">
              <img src={photo.urls.md} alt="" style={focus(photo)} />
            </div>
          )}
          <h1 className="cd-names">{b.names}</h1>
          <span className="cd-rule" aria-hidden="true" />
          <p className="cd-message">{event.message ?? w.taglineDefault}</p>
          {start && <p className="cd-date">{longDate(start)}</p>}
          {counting && <Countdown ms={start!.getTime() - now} b={b} />}
          <a href="#rsvp" className="tp-btn" onClick={jump('rsvp', live)}>
            {w.confirm}
          </a>
        </div>
      </section>

      <section className="cd-programme" id={id('events')} aria-label={w.programme}>
        <Reveal live={live}>
          <h2 className="tp-heading">{w.programme}</h2>
        </Reveal>
        <div className="cd-list">
          {functions.map((f) => {
            const t = timeRange(f)
            return (
              <Reveal key={f.id} live={live} className="cd-fn">
                <h3 className="cd-fn-name">{f.name}</h3>
                {t && <p className="cd-fn-time">{t}</p>}
                <FunctionFacts f={f} b={b} />
                <FunctionActions f={f} b={b} />
              </Reveal>
            )
          })}
        </div>
        {start && <p className="cd-foot">{shortDate(start)}</p>}
      </section>

      <Tail b={b} />
    </div>
  )
}
