import type { InvitePage } from '../../api'
import { youtubeEmbed } from '../../partners/partners'
import { LIVE_HOURS } from '../media'
import { Reveal } from './Reveal'
import type { Words } from './words'

type Media = InvitePage['media']

/**
 * D9: the live stream, in three states: before it starts (when), live (the
 * video), and afterwards (the recording). Then the photo album, once the host
 * (or photographer) has shared it.
 */
export function MediaSections({ media, words: w, live, now }: { media: Media; words: Words; live: boolean; now: number }) {
  return (
    <>
      {media.stream && <StreamSection stream={media.stream} words={w} live={live} now={now} />}
      {media.albumUrl && (
        <section className="iv-wall-band iv-album" aria-label={w.albumTitle.join(' ')}>
          <Reveal live={live} className="iv-wall-band-inner">
            <p className="iv-label">{w.albumLabel}</p>
            <h2 className="iv-heading">{w.albumTitle.join(' ')}</h2>
            <p className="iv-wishes-count">{w.albumText}</p>
            <a className="iv-btn iv-btn-dark" href={media.albumUrl} target="_blank" rel="noopener noreferrer">
              {w.albumOpen} →
            </a>
          </Reveal>
        </section>
      )}
    </>
  )
}

function StreamSection({ stream, words: w, live, now }: { stream: NonNullable<Media['stream']>; words: Words; live: boolean; now: number }) {
  const starts = stream.startsAt ? new Date(stream.startsAt).getTime() : null
  const state = starts !== null && now < starts ? 'before' : starts !== null && now > starts + LIVE_HOURS * 3_600_000 ? 'after' : 'live'
  const embed = youtubeEmbed(stream.url)
  const when = starts
    ? new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' }).format(starts)
    : ''

  return (
    <section className="iv-wall-band iv-stream" aria-label={w.streamTitle.join(' ')}>
      <Reveal live={live} className="iv-wall-band-inner">
        <p className="iv-label">{w.streamLabel}</p>
        <h2 className="iv-heading">{w.streamTitle.join(' ')}</h2>
        <p className="iv-wishes-count">{state === 'before' ? w.streamBefore(when) : state === 'live' ? w.streamLive : w.streamAfter}</p>
        {state !== 'before' &&
          (embed ? (
            <div className="iv-stream-frame">
              <iframe
                src={embed}
                title={w.streamLabel}
                loading="lazy"
                allow="encrypted-media; picture-in-picture; fullscreen"
                allowFullScreen
                referrerPolicy="strict-origin-when-cross-origin"
              />
            </div>
          ) : null)}
        {/* The link always works, also where the video cannot be shown here. */}
        {state !== 'before' && (
          <a className="iv-btn iv-btn-dark" href={stream.url} target="_blank" rel="noopener noreferrer">
            {w.streamOpen} →
          </a>
        )}
      </Reveal>
    </section>
  )
}
