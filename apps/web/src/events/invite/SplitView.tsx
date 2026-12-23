import { themeStyle } from '../themes'
import { jump } from './EditorialView'
import { Countdown, FunctionActions, FunctionFacts, focus, Tail, TemplateLoader, useBasics, type TemplateProps } from './common'
import { Reveal } from './Reveal'
import { shortDate, startOf, timeRange } from './time'

/**
 * Template "Split": the page in two halves. A tall photo on one side, the
 * names and the programme as a list of rows on the other. On a phone the
 * photo goes on top.
 */
export function SplitView(props: TemplateProps) {
  const b = useBasics(props)
  const { event, functions, w, live, frame, id, photoAt, start, now } = b
  const photo = photoAt(0)
  const counting = event.showCountdown && !!start && start.getTime() > now

  return (
    <div className={`iv iv-${frame} tpl tpl-split`} style={themeStyle(event)} lang="en">
      <TemplateLoader b={b} style="editorial" />

      <section className="sp-wrap" id={id('home')}>
        <div className="sp-photo">{photo && <img src={photo.urls.lg} alt="" style={focus(photo)} />}</div>
        <div className="sp-text">
          <p className="iv-label">{b.kicker}</p>
          <h1 className="sp-names">{b.names}</h1>
          {start && <p className="sp-date">{shortDate(start)}</p>}
          <p className="sp-message">{event.message ?? w.taglineDefault}</p>
          {counting && <Countdown ms={start!.getTime() - now} b={b} />}
          <a href="#rsvp" className="tp-btn" onClick={jump('rsvp', live)}>
            {w.confirm}
          </a>

          <ol className="sp-rows" id={id('events')} aria-label={w.programme}>
            {functions.map((f) => {
              const d = startOf(f)
              return (
                <li key={f.id}>
                  <Reveal live={live} className="sp-row">
                    <span className="sp-row-when">{d ? shortDate(d) : w.tba}</span>
                    <div>
                      <h2 className="sp-row-name">{f.name}</h2>
                      {timeRange(f) && <p className="tp-sub">{timeRange(f)}</p>}
                      <FunctionFacts f={f} b={b} />
                      <FunctionActions f={f} b={b} />
                    </div>
                  </Reveal>
                </li>
              )
            })}
          </ol>
        </div>
      </section>

      <Tail b={b} />
    </div>
  )
}
