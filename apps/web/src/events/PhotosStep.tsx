import { Link } from 'react-router'
import { useRef, useState, type Dispatch, type KeyboardEvent, type MouseEvent, type SetStateAction } from 'react'
import { ApiError, eventsApi, type EventDetail, type EventPhotos, type Photo } from '../api'
import { LifecycleNote } from './LifecycleNote'
import { useTrackSave } from './autosave'

const ACCEPT = 'image/jpeg,image/png,image/webp'
const MAX_BYTES = 15 * 1024 * 1024
const MAX_GALLERY = 30

type SetEvent = Dispatch<SetStateAction<EventDetail | null>>

const setPhotos = (setEvent: SetEvent, change: (p: EventPhotos) => EventPhotos) =>
  setEvent((e) => (e ? { ...e, photos: change(e.photos) } : e))

/** Checks what the browser can, so a wrong file fails at once instead of after uploading. */
function checkFile(file: File): string | null {
  if (!ACCEPT.split(',').includes(file.type)) return `${file.name}: use a JPG, PNG or WebP photo.`
  if (file.size > MAX_BYTES) return `${file.name}: the photo is larger than 15 MB.`
  return null
}

const errorText = (file: File, e: unknown) =>
  `${file.name}: ${e instanceof ApiError ? e.message : 'could not upload. Check your connection.'}`

/** C7/C8: the main photo with its crop focus, and the gallery. */
export function PhotosStep({ event, setEvent }: { event: EventDetail; setEvent: SetEvent }) {
  return (
    <div className="step-body">
      <h2>Photos</h2>
      <p className="muted">
        Photos are resized for fast loading on mobile data. Location and camera details are removed before guests see
        them.
      </p>
      <LifecycleNote event={event} where="photos" />
      <HeroSection event={event} setEvent={setEvent} />
      <GallerySection event={event} setEvent={setEvent} />
      <div className="step-actions">
        <Link to={`/events/${event.id}/edit/theme`} className="btn btn-primary">
          Next: Theme →
        </Link>
      </div>
    </div>
  )
}

/* ---------- Main photo ---------- */

function HeroSection({ event, setEvent }: { event: EventDetail; setEvent: SetEvent }) {
  const hero = event.photos.hero
  const track = useTrackSave()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const upload = async (file: File | undefined) => {
    if (!file) return
    const problem = checkFile(file)
    if (problem) return setError(problem)
    setError(null)
    setBusy(true)
    try {
      const photo = await track(eventsApi.uploadPhoto(event.id, 'hero', file))
      setPhotos(setEvent, (p) => ({ ...p, hero: photo }))
    } catch (e) {
      setError(errorText(file, e))
    } finally {
      setBusy(false)
    }
  }

  const remove = async () => {
    if (!hero || !window.confirm('Remove the main photo?')) return
    try {
      await track(eventsApi.deletePhoto(event.id, hero.id))
      setPhotos(setEvent, (p) => ({ ...p, hero: null }))
    } catch {
      /* shown in the save indicator */
    }
  }

  return (
    <fieldset className="form-section">
      <legend>Main photo</legend>
      <p className="field-hint">The large photo at the top of your invitation.</p>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}

      {!hero ? (
        <DropZone label="Add the main photo" busy={busy} onFiles={(files) => void upload(files[0])} />
      ) : (
        <>
          <FocusEditor key={hero.id} event={event} hero={hero} setEvent={setEvent} />
          <div className="photo-actions">
            <FilePickButton label={busy ? 'Uploading…' : 'Replace photo'} disabled={busy} onFiles={(f) => void upload(f[0])} />
            <button type="button" className="btn-link danger" onClick={() => void remove()} disabled={busy}>
              Remove
            </button>
          </div>
        </>
      )}
    </fieldset>
  )
}

/**
 * C8: click (or use the arrow keys) on the faces; that point stays in view
 * when the photo is cropped tall for phones and wide for computers.
 */
function FocusEditor({ event, hero, setEvent }: { event: EventDetail; hero: Photo; setEvent: SetEvent }) {
  const track = useTrackSave()
  const [focus, setFocus] = useState({ x: hero.focalX, y: hero.focalY })
  const saveTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

  const move = (x: number, y: number) => {
    const next = { x: Math.round(clamp(x) * 1000) / 1000, y: Math.round(clamp(y) * 1000) / 1000 }
    setFocus(next)
    clearTimeout(saveTimer.current)
    saveTimer.current = setTimeout(() => {
      track(eventsApi.setPhotoFocus(event.id, hero.id, next.x, next.y))
        .then((saved) => setPhotos(setEvent, (p) => ({ ...p, hero: saved })))
        .catch(() => undefined) // shown in the save indicator
    }, 300)
  }

  const onClick = (e: MouseEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    move((e.clientX - box.left) / box.width, (e.clientY - box.top) / box.height)
  }

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = 0.05
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    }
    const d = moves[e.key]
    if (!d) return
    e.preventDefault()
    move(focus.x + d[0], focus.y + d[1])
  }

  const position = `${focus.x * 100}% ${focus.y * 100}%`

  return (
    <div className="focus-layout">
      <div>
        <p className="focus-instruction">
          <strong>Click on the faces</strong> to keep them in view when the photo is cropped.
        </p>
        <div
          className="focus-editor"
          role="group"
          tabIndex={0}
          aria-label={`Focus point, ${Math.round(focus.x * 100)}% from the left and ${Math.round(focus.y * 100)}% from the top. Use the arrow keys to move it.`}
          onClick={onClick}
          onKeyDown={onKey}
        >
          <img src={hero.urls.md} alt="Main photo" draggable={false} />
          <span className="focus-marker" style={{ left: `${focus.x * 100}%`, top: `${focus.y * 100}%` }} aria-hidden />
        </div>
      </div>
      <div className="crop-previews" aria-label="How the photo is cropped">
        <figure>
          <div className="crop crop-phone">
            <img src={hero.urls.md} alt="" style={{ objectPosition: position }} />
          </div>
          <figcaption>On phones</figcaption>
        </figure>
        <figure>
          <div className="crop crop-desktop">
            <img src={hero.urls.md} alt="" style={{ objectPosition: position }} />
          </div>
          <figcaption>On computers</figcaption>
        </figure>
      </div>
    </div>
  )
}

const clamp = (v: number) => Math.min(1, Math.max(0, v))

/* ---------- Gallery ---------- */

function GallerySection({ event, setEvent }: { event: EventDetail; setEvent: SetEvent }) {
  const gallery = event.photos.gallery
  const track = useTrackSave()
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)
  const [errors, setErrors] = useState<string[]>([])
  const room = MAX_GALLERY - gallery.length

  const upload = async (files: File[]) => {
    const problems: string[] = []
    let accepted = files.filter((f) => {
      const p = checkFile(f)
      if (p) problems.push(p)
      return !p
    })
    if (accepted.length > room) {
      problems.push(`Only ${MAX_GALLERY} gallery photos fit; ${accepted.length - room} were not added.`)
      accepted = accepted.slice(0, room)
    }
    setErrors(problems)
    // One at a time: kinder to a phone's mobile data, and the order is kept.
    for (const [i, file] of accepted.entries()) {
      setProgress({ done: i, total: accepted.length })
      try {
        const photo = await track(eventsApi.uploadPhoto(event.id, 'gallery', file))
        setPhotos(setEvent, (p) => ({ ...p, gallery: [...p.gallery, photo] }))
      } catch (e) {
        problems.push(errorText(file, e))
        setErrors([...problems])
      }
    }
    setProgress(null)
  }

  const reorder = async (from: number, to: number) => {
    const before = gallery
    const next = [...gallery]
    const [moved] = next.splice(from, 1)
    next.splice(to, 0, moved)
    setPhotos(setEvent, (p) => ({ ...p, gallery: next }))
    try {
      await track(eventsApi.reorderGallery(event.id, next.map((p) => p.id)))
    } catch {
      setPhotos(setEvent, (p) => ({ ...p, gallery: before }))
    }
  }

  const remove = async (photo: Photo) => {
    try {
      await track(eventsApi.deletePhoto(event.id, photo.id))
      setPhotos(setEvent, (p) => ({ ...p, gallery: p.gallery.filter((g) => g.id !== photo.id) }))
    } catch {
      /* shown in the save indicator */
    }
  }

  return (
    <fieldset className="form-section">
      <legend>Gallery</legend>
      <p className="field-hint">
        Up to {MAX_GALLERY} photos, shown in this order. {gallery.length > 0 && `${gallery.length} added.`}
      </p>
      {errors.length > 0 && (
        <ul role="alert" className="error upload-errors">
          {errors.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
      )}

      {gallery.length > 0 && (
        <ol className="gallery-grid">
          {gallery.map((photo, i) => (
            <li key={photo.id} className="gallery-item">
              <img src={photo.urls.sm} alt={`Gallery photo ${i + 1}`} loading="lazy" />
              <div className="gallery-tools">
                <button
                  type="button"
                  aria-label={`Move photo ${i + 1} earlier`}
                  disabled={i === 0}
                  onClick={() => void reorder(i, i - 1)}
                >
                  ←
                </button>
                <button
                  type="button"
                  aria-label={`Move photo ${i + 1} later`}
                  disabled={i === gallery.length - 1}
                  onClick={() => void reorder(i, i + 1)}
                >
                  →
                </button>
                <button type="button" aria-label={`Remove photo ${i + 1}`} onClick={() => void remove(photo)}>
                  ✕
                </button>
              </div>
            </li>
          ))}
        </ol>
      )}

      {progress ? (
        <p className="muted" role="status">
          Uploading {progress.done + 1} of {progress.total}…
        </p>
      ) : room > 0 ? (
        <DropZone label="Add photos" multiple onFiles={(files) => void upload(files)} compact={gallery.length > 0} />
      ) : (
        <p className="muted">The gallery is full. Remove a photo to add another.</p>
      )}
    </fieldset>
  )
}

/* ---------- File pickers ---------- */

function DropZone({
  label,
  multiple,
  busy,
  compact,
  onFiles,
}: {
  label: string
  multiple?: boolean
  busy?: boolean
  compact?: boolean
  onFiles: (files: File[]) => void
}) {
  const [over, setOver] = useState(false)
  return (
    <label
      className={`dropzone${over ? ' over' : ''}${compact ? ' compact' : ''}`}
      onDragOver={(e) => {
        e.preventDefault()
        setOver(true)
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault()
        setOver(false)
        const files = Array.from(e.dataTransfer.files)
        if (files.length) onFiles(multiple ? files : files.slice(0, 1))
      }}
    >
      <input
        type="file"
        accept={ACCEPT}
        multiple={multiple}
        disabled={busy}
        className="visually-hidden"
        onChange={(e) => {
          const files = Array.from(e.target.files ?? [])
          e.target.value = '' // choosing the same file again still triggers a change
          if (files.length) onFiles(files)
        }}
      />
      <span className="dropzone-label">{busy ? 'Uploading…' : `+ ${label}`}</span>
      <span className="field-hint">Click to choose, or drop {multiple ? 'photos' : 'a photo'} here. JPG, PNG or WebP, up to 15 MB.</span>
    </label>
  )
}

function FilePickButton({ label, disabled, onFiles }: { label: string; disabled?: boolean; onFiles: (f: File[]) => void }) {
  return (
    <label className={`btn btn-outline btn-sm${disabled ? ' disabled' : ''}`}>
      <input
        type="file"
        accept={ACCEPT}
        className="visually-hidden"
        disabled={disabled}
        onChange={(e) => {
          const files = Array.from(e.target.files ?? [])
          e.target.value = ''
          if (files.length) onFiles(files)
        }}
      />
      {label}
    </label>
  )
}
