import { useEffect, useState } from 'react'
import { ApiError, eventMediaApi, type EventDetail, type EventMedia } from '../../api'
import { Field } from '../../components/Field'
import { fromIstInput, toIstInput } from '../media'

/**
 * D9/E7: the live stream and the photo album. Either the host or the
 * photographer (once they accepted) can set the links; the host decides what
 * guests see.
 */
export function EventMediaPage({ event }: { event: EventDetail }) {
  const [media, setMedia] = useState<EventMedia | null>(null)
  const [loadError, setLoadError] = useState(false)

  useEffect(() => {
    eventMediaApi
      .get(event.id)
      .then(setMedia)
      .catch(() => setLoadError(true))
  }, [event.id])

  if (loadError) return <p className="error">Could not load this page. Check your connection and refresh.</p>
  if (!media) return <p className="loading">Loading…</p>
  return <Form event={event} initial={media} onSaved={setMedia} />
}

function Form({ event, initial, onSaved }: { event: EventDetail; initial: EventMedia; onSaved: (m: EventMedia) => void }) {
  const [streamUrl, setStreamUrl] = useState(initial.streamUrl ?? '')
  const [starts, setStarts] = useState(toIstInput(initial.streamStartsAt))
  const [albumUrl, setAlbumUrl] = useState(initial.albumUrl ?? '')
  const [showStream, setShowStream] = useState(initial.showStream)
  const [showAlbum, setShowAlbum] = useState(initial.showAlbum)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState(false)

  const save = async () => {
    setBusy(true)
    setSaved(false)
    setErrors({})
    try {
      onSaved(
        await eventMediaApi.set(event.id, {
          streamUrl,
          streamStartsAt: fromIstInput(starts),
          albumUrl,
          showStream,
          showAlbum,
        }),
      )
      setSaved(true)
    } catch (e) {
      setErrors(
        e instanceof ApiError
          ? Object.keys(e.fieldErrors).length
            ? e.fieldErrors
            : { form: e.message }
          : { form: 'Could not save. Check your connection.' },
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="step-body">
      <h2>Album &amp; live stream</h2>
      <p className="muted">
        Share a live stream and a photo album on the invitation. Your photographer can add these too, from their own page, once
        they have accepted the credit.
      </p>
      <form
        className="form-section"
        aria-label="Album and live stream"
        onSubmit={(e) => {
          e.preventDefault()
          void save()
        }}
      >
        <h3>Live stream</h3>
        <Field id="media-stream" label="Stream link" hint="A YouTube or Facebook link. YouTube plays on the invitation itself." error={errors.streamUrl}>
          <input id="media-stream" value={streamUrl} placeholder="https://www.youtube.com/watch?v=…" onChange={(e) => setStreamUrl(e.target.value)} />
        </Field>
        <Field id="media-starts" label="Starts at (India time)" hint="Before this, guests see when it starts. Leave empty to show it as live straight away." error={errors.streamStartsAt}>
          <input id="media-starts" type="datetime-local" value={starts} onChange={(e) => setStarts(e.target.value)} />
        </Field>
        <label className="radio-line">
          <input type="checkbox" checked={showStream} onChange={(e) => setShowStream(e.target.checked)} /> Show the live stream on the invitation
        </label>

        <h3>Photo album</h3>
        <Field
          id="media-album"
          label="Album link"
          hint="A Google Drive or Google Photos link. Anyone with the invitation can open it, so share it as “anyone with the link”."
          error={errors.albumUrl}
        >
          <input id="media-album" value={albumUrl} placeholder="https://drive.google.com/drive/folders/…" onChange={(e) => setAlbumUrl(e.target.value)} />
        </Field>
        <label className="radio-line">
          <input type="checkbox" checked={showAlbum} onChange={(e) => setShowAlbum(e.target.checked)} /> Show the album button on the invitation
        </label>
        <p className="muted">The album button appears from the day of the first function.</p>

        {errors.form && (
          <p role="alert" className="error">
            {errors.form}
          </p>
        )}
        <div className="form-actions">
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? 'Saving…' : 'Save'}
          </button>
          {saved && (
            <span role="status" className="muted">
              Saved ✓
            </span>
          )}
        </div>
      </form>
    </div>
  )
}
