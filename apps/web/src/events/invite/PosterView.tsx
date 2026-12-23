import { themeStyle } from '../themes'
import { jump } from './EditorialView'
import { Countdown, FunctionActions, FunctionFacts, focus, number2, Tail, TemplateLoader, useBasics, type TemplateProps } from './common'
import { Reveal } from './Reveal'
import { shortDate, startOf } from './time'

/**
 * Template "Poster": bold. Huge names in the accent colour, a wide photo
 * strip, and every function as a large numbered block.
 */
export function PosterView(props: TemplateProps) {
  const b = useBasics(props)
  const { event, functions, w, live, frame, id, photoAt, start, now } = b
  const photo = photoAt(0)
  const counting = event.showCountdown && !!start && start.getTime() > now

  return (
    <div className={`iv iv-${frame} tpl tpl-poster`} style={themeStyle(event)} lang="en">
      <TemplateLoader b={b} style="editorial" />

      <section className="ps-hero" id={id('home')}>
        <p className="iv-label">{b.kicker}</p>
        <h1 className="ps-names">{b.names}</h1>
        {start && <p className="ps-date">{shortDate(start)}</p>}
      </section>

      {photo && (
        <div className="ps-strip">
          <img src={photo.urls.lg} alt="" style={focus(photo)} />
        </div>
      )}

      <section className="ps-intro">
        <Reveal live={live}>
          <p className="ps-message">{event.message ?? w.taglineDefault}</p>
          {counting && <Countdown ms={start!.getTime() - now} b={b} />}
          <a href="#rsvp" className="tp-btn" onClick={jump('rsvp', live)}>
            {w.confirm}
          </a>
        </Reveal>
      </section>

      <section id={id('events')} className="ps-blocks" aria-label={w.programme}>
        {functions.map((f, i) => {
          const d = startOf(f)
          return (
            <article key={f.id} className="ps-block">
              <Reveal live={live}>
                <span className="ps-num" aria-hidden="true">
                  {number2(i)}
                </span>
                <h2 className="ps-fn">{f.name}</h2>
                {d && <p className="ps-when">{shortDate(d)}</p>}
                <FunctionFacts f={f} b={b} />
                <FunctionActions f={f} b={b} />
              </Reveal>
            </article>
          )
        })}
      </section>

      <Tail b={b} />
    </div>
  )
}
