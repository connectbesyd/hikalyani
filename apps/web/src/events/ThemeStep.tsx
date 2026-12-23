import { Link } from 'react-router'
import type { Dispatch, SetStateAction } from 'react'
import { eventsApi, type Design, type EventChanges, type EventDetail, type InvitePage } from '../api'
import { useTrackSave } from './autosave'
import { InviteView } from './invite/InviteView'
import { TEMPLATES, palettesOf, templateInfo } from './templates'
import { themeInfo } from './themes'

type SetEvent = Dispatch<SetStateAction<EventDetail | null>>

/** The guest page for the builder's previews: every function, no guest name. */
export function pageFromEvent(event: EventDetail, design: Partial<Design> = {}): InvitePage {
  const d = { ...event, ...design }
  return {
    preview: true,
    event: {
      type: event.type,
      typeLabel: event.typeLabel,
      title: event.title,
      name1: event.name1,
      name2: event.name2,
      welcomeLine: event.welcomeLine,
      message: event.message,
      replyBy: event.replyBy,
      contactPhone: event.contactPhone,
      hero: event.photos.hero,
      gallery: d.showGallery ? event.photos.gallery : [],
      template: d.template,
      theme: d.theme,
      accentColor: d.accentColor,
      showCountdown: d.showCountdown,
      showGallery: d.showGallery,
      showWishes: d.showWishes,
      showStream: d.showStream,
    },
    wishes: [],
    photographer: null,
    media: { stream: null, albumUrl: null },
    functions: event.functions,
  }
}

const SECTIONS: { key: 'showCountdown' | 'showGallery' | 'showWishes' | 'showStream'; label: string; soon?: string }[] = [
  { key: 'showCountdown', label: 'Countdown to the first function' },
  { key: 'showGallery', label: 'Photo gallery' },
  { key: 'showWishes', label: 'Wishes from guests', soon: 'appears once wishes are added' },
  { key: 'showStream', label: 'Live stream', soon: 'appears once you add a stream link' },
]

/**
 * C9/C10: choose how the invitation looks. Every theme is shown with the
 * host's own names, date and photo; options change the preview at once and
 * are saved straight away.
 */
export function ThemeStep({ event, setEvent }: { event: EventDetail; setEvent: SetEvent }) {
  const track = useTrackSave()
  const theme = themeInfo(event.theme)
  const accent = event.accentColor ?? theme.accents[0].color

  const save = (changes: EventChanges) => {
    const before = event
    // A new theme or template starts from its own accent (the API does the same), and a new template from a colour it has.
    let applied: EventChanges = changes
    if (changes.template && changes.theme === undefined) {
      const palettes = templateInfo(changes.template).palettes
      applied = { ...applied, theme: palettes.includes(event.theme) ? event.theme : palettes[0] }
    }
    if ((applied.theme || applied.template) && applied.accentColor === undefined) applied = { ...applied, accentColor: null }
    setEvent((e) => (e ? { ...e, ...applied } : e))
    track(eventsApi.update(event.id, applied))
      .then((saved) => setEvent((e) => (e ? { ...e, ...pickDesign(saved) } : e)))
      .catch(() => setEvent((e) => (e ? { ...e, ...pickDesign(before) } : e)))
  }

  return (
    <div className="step-body theme-step">
      <h2>Template &amp; theme</h2>
      <p className="muted">Pick a layout, then its colours. Each is shown with your own names, date and photos.</p>

      <h3>Template</h3>
      <div className="theme-grid" role="group" aria-label="Templates">
        {TEMPLATES.map((t) => (
          <button
            key={t.key}
            type="button"
            className={`theme-card${event.template === t.key ? ' selected' : ''}`}
            aria-pressed={event.template === t.key}
            aria-label={`${t.label} template: ${t.description}`}
            onClick={() => event.template !== t.key && save({ template: t.key })}
          >
            <span className="theme-thumb" aria-hidden>
              <span className="theme-thumb-inner">
                <InviteView
                  frame="thumb"
                  page={pageFromEvent(event, {
                    template: t.key,
                    theme: t.palettes.includes(event.theme) ? event.theme : t.palettes[0],
                    accentColor: t.palettes.includes(event.theme) ? event.accentColor : null,
                  })}
                />
              </span>
            </span>
            <span className="theme-name">{t.label}</span>
            <span className="theme-desc">{t.description}</span>
          </button>
        ))}
      </div>
      <p className="field-hint">{templateInfo(event.template).photos}</p>

      <h3>Colours</h3>
      <div className="theme-grid" role="group" aria-label="Themes">
        {palettesOf(event.template).map((t) => (
          <button
            key={t.key}
            type="button"
            className={`theme-card${event.theme === t.key ? ' selected' : ''}`}
            aria-pressed={event.theme === t.key}
            aria-label={`${t.label}: ${t.description}`}
            onClick={() => event.theme !== t.key && save({ theme: t.key })}
          >
            <span className="theme-thumb" aria-hidden>
              <span className="theme-thumb-inner">
                <InviteView frame="thumb" page={pageFromEvent(event, { template: event.template, theme: t.key, accentColor: event.theme === t.key ? event.accentColor : null })} />
              </span>
            </span>
            <span className="theme-name">{t.label}</span>
            <span className="theme-desc">{t.description}</span>
          </button>
        ))}
      </div>

      <div className="theme-layout">
        <div>
          <fieldset className="form-section">
            <legend>Accent colour</legend>
            <p className="field-hint">Colours that read well on {theme.label}.</p>
            <div className="swatches" role="group" aria-label="Accent colour">
              {theme.accents.map((a) => (
                <button
                  key={a.color}
                  type="button"
                  className="swatch"
                  aria-pressed={accent === a.color}
                  aria-label={a.name}
                  title={a.name}
                  style={{ background: a.color }}
                  onClick={() => save({ accentColor: a.color === theme.accents[0].color ? null : a.color })}
                />
              ))}
            </div>
          </fieldset>

          <fieldset className="form-section">
            <legend>Show on the invitation</legend>
            {SECTIONS.map((s) => (
              <label key={s.key} className="radio-line">
                <input type="checkbox" checked={event[s.key]} onChange={(e) => save({ [s.key]: e.target.checked })} />
                <span>
                  {s.label}
                  {s.soon && <span className="muted"> ({s.soon})</span>}
                </span>
              </label>
            ))}
          </fieldset>
        </div>

        <aside className="theme-preview" aria-label="Preview">
          <p className="theme-preview-label">Preview on a phone</p>
          <div className="phone-frame">
            <InviteView frame="phone" page={pageFromEvent(event)} />
          </div>
          <p className="field-hint">The full page is in Preview &amp; publish.</p>
        </aside>
      </div>
      <div className="step-actions">
        <Link to={`/events/${event.id}/edit/publish`} className="btn btn-primary">
          Next: Preview &amp; publish →
        </Link>
      </div>
    </div>
  )
}

function pickDesign(e: EventDetail): Design {
  const { template, theme, accentColor, showCountdown, showGallery, showWishes, showStream } = e
  return { template, theme, accentColor, showCountdown, showGallery, showWishes, showStream }
}
