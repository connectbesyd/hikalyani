import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { ApiError, partnersApi, type PartnerOwn, type PartnerPackage } from '../api'
import { AppShell } from '../components/AppShell'
import { Field } from '../components/Field'
import { inviteUrl } from '../events/invites/shared'
import { DISTRICTS, MAX_GALLERY, MAX_PACKAGES, MAX_VIDEOS, SERVICES, partnerPath } from '../partners/partners'

const ACCEPT = 'image/jpeg,image/png,image/webp'
const MAX_BYTES = 15 * 1024 * 1024

const emptyPackage = (): PartnerPackage => ({ name: '', price: '', details: '' })

/**
 * I1/I4: the photographer's own page. They fill in the studio, services,
 * packages, videos and photos; the profile stays hidden until the Hello Kalyani
 * team verifies it.
 */
export function PartnerEditor() {
  const [profile, setProfile] = useState<PartnerOwn | null | undefined>(undefined)
  const [loadError, setLoadError] = useState(false)

  useEffect(() => {
    partnersApi
      .mine()
      .then((r) => setProfile(r.profile))
      .catch(() => setLoadError(true))
  }, [])

  return (
    <AppShell>
      <div className="container page">
        <div className="page-head">
          <div>
            <h1>Your photographer page</h1>
            <p className="muted">Show your work to families planning their celebration.</p>
          </div>
        </div>
        {loadError && (
          <p role="alert" className="error">
            Could not load your profile. Check your connection and refresh the page.
          </p>
        )}
        {profile === undefined && !loadError && <p className="loading">Loading…</p>}
        {profile !== undefined && <Editor key={profile?.id ?? 'new'} initial={profile} onSaved={setProfile} />}
      </div>
    </AppShell>
  )
}

function Editor({ initial, onSaved }: { initial: PartnerOwn | null; onSaved: (p: PartnerOwn) => void }) {
  const [studioName, setStudioName] = useState(initial?.studioName ?? '')
  const [ownerName, setOwnerName] = useState(initial?.ownerName ?? '')
  const [phone, setPhone] = useState(initial?.phone ?? '')
  const [district, setDistrict] = useState(initial?.district ?? '')
  const [areas, setAreas] = useState(initial?.areas ?? '')
  const [services, setServices] = useState<string[]>(initial?.services ?? [])
  const [about, setAbout] = useState(initial?.about ?? '')
  const [packages, setPackages] = useState<PartnerPackage[]>(initial?.packages ?? [])
  const [videos, setVideos] = useState<string[]>(initial?.videos ?? [])
  const [instagram, setInstagram] = useState(initial?.instagram ?? '')
  const [website, setWebsite] = useState(initial?.website ?? '')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [saved, setSaved] = useState(false)

  const toggle = (key: string) =>
    setServices((s) => (s.includes(key) ? s.filter((x) => x !== key) : [...s, key]))

  const save = async () => {
    setBusy(true)
    setSaved(false)
    setErrors({})
    try {
      const result = await partnersApi.save({
        studioName,
        ownerName,
        phone,
        district: district || null,
        areas,
        services,
        about,
        // Empty rows and links are left out rather than refused.
        packages: packages.filter((p) => p.name.trim()),
        videos: videos.map((v) => v.trim()).filter(Boolean),
        instagram,
        website,
      })
      onSaved(result)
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

  // Errors on an item of a list ("packages.0.name") are shown under the list.
  const listError = (prefix: string) => Object.entries(errors).find(([k]) => k === prefix || k.startsWith(`${prefix}.`))?.[1]

  return (
    <div className="partner-editor">
      {initial && <StatusNote profile={initial} />}
      {initial && (
        <p>
          <Link to="/photographer/inbox" className="btn btn-outline btn-sm">
            Enquiries and requests →
          </Link>
        </p>
      )}

      <form
        className="form-section"
        aria-label="Studio details"
        onSubmit={(e) => {
          e.preventDefault()
          void save()
        }}
      >
        <h2>Studio</h2>
        <div className="grid-2">
          <Field id="pf-studio" label="Studio name" error={errors.studioName}>
            <input id="pf-studio" value={studioName} maxLength={80} onChange={(e) => setStudioName(e.target.value)} />
          </Field>
          <Field id="pf-owner" label="Your name" error={errors.ownerName}>
            <input id="pf-owner" value={ownerName} maxLength={80} onChange={(e) => setOwnerName(e.target.value)} />
          </Field>
        </div>
        <div className="grid-2">
          <Field id="pf-phone" label="Phone / WhatsApp" hint="Families contact you here." error={errors.phone}>
            <input id="pf-phone" type="tel" value={phone} placeholder="+91 98470 12345" onChange={(e) => setPhone(e.target.value)} />
          </Field>
          <Field id="pf-district" label="District" error={errors.district}>
            <select id="pf-district" value={district} onChange={(e) => setDistrict(e.target.value)}>
              <option value="">Choose a district</option>
              {DISTRICTS.map((d) => (
                <option key={d}>{d}</option>
              ))}
            </select>
          </Field>
        </div>
        <Field id="pf-areas" label="Areas you work in" hint="e.g. Kochi, Aluva, Kakkanad" error={errors.areas}>
          <input id="pf-areas" value={areas} maxLength={200} onChange={(e) => setAreas(e.target.value)} />
        </Field>

        <fieldset className="function-picker">
          <legend>Services</legend>
          <div className="check-row">
            {SERVICES.map((s) => (
              <label key={s.key} className={`check-chip${services.includes(s.key) ? ' checked' : ''}`}>
                <input type="checkbox" checked={services.includes(s.key)} onChange={() => toggle(s.key)} />
                {s.label}
              </label>
            ))}
          </div>
          {errors.services && <p className="field-error">{errors.services}</p>}
        </fieldset>

        <Field id="pf-about" label="About your studio" error={errors.about}>
          <textarea id="pf-about" rows={5} maxLength={1500} value={about} onChange={(e) => setAbout(e.target.value)} />
        </Field>

        <fieldset className="function-picker">
          <legend>Packages (optional)</legend>
          {packages.map((p, i) => (
            <div key={i} className="package-row">
              <input
                aria-label={`Package ${i + 1} name`}
                placeholder="Name, e.g. Wedding day"
                maxLength={60}
                value={p.name}
                onChange={(e) => setPackages((ps) => ps.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))}
              />
              <input
                aria-label={`Package ${i + 1} price`}
                placeholder="Price, e.g. ₹45,000"
                maxLength={40}
                value={p.price}
                onChange={(e) => setPackages((ps) => ps.map((x, j) => (j === i ? { ...x, price: e.target.value } : x)))}
              />
              <input
                aria-label={`Package ${i + 1} details`}
                placeholder="What is included"
                maxLength={300}
                value={p.details}
                onChange={(e) => setPackages((ps) => ps.map((x, j) => (j === i ? { ...x, details: e.target.value } : x)))}
              />
              <button type="button" className="btn-link danger" aria-label={`Remove package ${i + 1}`} onClick={() => setPackages((ps) => ps.filter((_, j) => j !== i))}>
                Remove
              </button>
            </div>
          ))}
          {packages.length < MAX_PACKAGES && (
            <button type="button" className="btn btn-outline btn-sm" onClick={() => setPackages((ps) => [...ps, emptyPackage()])}>
              + Add a package
            </button>
          )}
          {listError('packages') && <p className="field-error">{listError('packages')}</p>}
        </fieldset>

        <fieldset className="function-picker">
          <legend>Videos (YouTube links, optional)</legend>
          {videos.map((v, i) => (
            <div key={i} className="package-row">
              <input
                aria-label={`Video ${i + 1} link`}
                placeholder="https://www.youtube.com/watch?v=…"
                value={v}
                onChange={(e) => setVideos((vs) => vs.map((x, j) => (j === i ? e.target.value : x)))}
              />
              <button type="button" className="btn-link danger" aria-label={`Remove video ${i + 1}`} onClick={() => setVideos((vs) => vs.filter((_, j) => j !== i))}>
                Remove
              </button>
            </div>
          ))}
          {videos.length < MAX_VIDEOS && (
            <button type="button" className="btn btn-outline btn-sm" onClick={() => setVideos((vs) => [...vs, ''])}>
              + Add a video
            </button>
          )}
          {listError('videos') && <p className="field-error">{listError('videos')}</p>}
        </fieldset>

        <div className="grid-2">
          <Field id="pf-instagram" label="Instagram link (optional)" error={errors.instagram}>
            <input id="pf-instagram" value={instagram} placeholder="https://instagram.com/yourstudio" onChange={(e) => setInstagram(e.target.value)} />
          </Field>
          <Field id="pf-website" label="Website (optional)" error={errors.website}>
            <input id="pf-website" value={website} placeholder="https://" onChange={(e) => setWebsite(e.target.value)} />
          </Field>
        </div>

        {errors.form && (
          <p role="alert" className="error">
            {errors.form}
          </p>
        )}
        <div className="form-actions">
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? 'Saving…' : initial ? 'Save changes' : 'Create my page'}
          </button>
          {saved && (
            <span role="status" className="muted">
              Saved ✓
            </span>
          )}
        </div>
      </form>

      {initial ? (
        <Photos profile={initial} onChange={onSaved} />
      ) : (
        <p className="muted">Save your studio details first, then you can add photos.</p>
      )}
    </div>
  )
}

/** Says whether the page is hidden or live, and where to look at it. */
function StatusNote({ profile }: { profile: PartnerOwn }) {
  const url = inviteUrl(partnerPath(profile.slug))
  return profile.status === 'live' ? (
    <p className="note" role="status">
      <strong>Your page is live.</strong> Share it: <a href={partnerPath(profile.slug)}>{url}</a>
    </p>
  ) : (
    <p className="note" role="status">
      <strong>Your page is hidden.</strong> It appears in the directory once the Hello Kalyani team has verified it. You can
      look at it now: <Link to={partnerPath(profile.slug)}>{url}</Link>
    </p>
  )
}

/** The cover photo and the portfolio gallery. */
function Photos({ profile, onChange }: { profile: PartnerOwn; onChange: (p: PartnerOwn) => void }) {
  const [message, setMessage] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const coverInput = useRef<HTMLInputElement>(null)
  const galleryInput = useRef<HTMLInputElement>(null)

  const refresh = async () => {
    const r = await partnersApi.mine()
    if (r.profile) onChange(r.profile)
  }

  const upload = async (kind: 'cover' | 'gallery', files: FileList | null) => {
    if (!files?.length) return
    setBusy(true)
    setMessage(null)
    for (const file of Array.from(files)) {
      if (!ACCEPT.split(',').includes(file.type)) {
        setMessage(`${file.name}: use a JPG, PNG or WebP photo.`)
        continue
      }
      if (file.size > MAX_BYTES) {
        setMessage(`${file.name}: the photo is larger than 15 MB.`)
        continue
      }
      try {
        await partnersApi.addPhoto(kind, file)
      } catch (e) {
        setMessage(`${file.name}: ${e instanceof ApiError ? e.message : 'could not upload. Check your connection.'}`)
      }
    }
    await refresh().catch(() => undefined)
    setBusy(false)
    if (coverInput.current) coverInput.current.value = ''
    if (galleryInput.current) galleryInput.current.value = ''
  }

  const remove = async (id: string) => {
    setMessage(null)
    try {
      await partnersApi.deletePhoto(id)
      await refresh()
    } catch {
      setMessage('Could not remove the photo. Check your connection.')
    }
  }

  return (
    <section className="form-section" aria-label="Photos">
      <h2>Photos</h2>

      <h3>Cover photo</h3>
      <div className="partner-photo-row">
        {profile.cover ? (
          <img src={profile.cover.urls.md} alt="Your cover photo" className="partner-thumb partner-thumb-wide" />
        ) : (
          <p className="muted">No cover photo yet.</p>
        )}
        <label className="btn btn-outline btn-sm">
          {profile.cover ? 'Change cover photo' : 'Add a cover photo'}
          <input
            ref={coverInput}
            type="file"
            accept={ACCEPT}
            className="visually-hidden"
            aria-label="Cover photo file"
            disabled={busy}
            onChange={(e) => void upload('cover', e.target.files)}
          />
        </label>
        {profile.cover && (
          <button type="button" className="btn-link danger" onClick={() => void remove(profile.cover!.id)}>
            Remove cover photo
          </button>
        )}
      </div>

      <h3>Portfolio ({profile.gallery.length} of {MAX_GALLERY})</h3>
      <ul className="partner-photo-grid" aria-label="Portfolio photos">
        {profile.gallery.map((p, i) => (
          <li key={p.id}>
            <img src={p.urls.sm} alt={`Portfolio photo ${i + 1}`} className="partner-thumb" />
            <button type="button" className="btn-link danger" aria-label={`Remove portfolio photo ${i + 1}`} onClick={() => void remove(p.id)}>
              Remove
            </button>
          </li>
        ))}
      </ul>
      {profile.gallery.length < MAX_GALLERY && (
        <label className="btn btn-outline btn-sm">
          + Add photos
          <input
            ref={galleryInput}
            type="file"
            accept={ACCEPT}
            multiple
            className="visually-hidden"
            aria-label="Portfolio photo files"
            disabled={busy}
            onChange={(e) => void upload('gallery', e.target.files)}
          />
        </label>
      )}
      {busy && <p className="muted">Uploading…</p>}
      {message && (
        <p role="alert" className="error">
          {message}
        </p>
      )}
    </section>
  )
}
