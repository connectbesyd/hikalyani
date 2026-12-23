import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { ApiError, partnersApi, type PartnerPublic } from '../api'
import { AppShell } from '../components/AppShell'
import { PartnerProfileView } from '../partners/PartnerProfileView'

/** A photographer's public page, at /p/<name>. Only live profiles open; the owner can see their own before that. */
export function PartnerPage() {
  const { slug = '' } = useParams()
  const [profile, setProfile] = useState<PartnerPublic | null>(null)
  const [hidden, setHidden] = useState(false)
  const [error, setError] = useState<'unavailable' | 'failed' | null>(null)

  useEffect(() => {
    let cancelled = false
    partnersApi
      .profile(slug)
      .then((p) => !cancelled && setProfile(p))
      .catch(async (e) => {
        if (cancelled) return
        if (!(e instanceof ApiError) || e.status >= 500) return setError('failed')
        // Not live: the signed-in owner may still look at their own page.
        const mine = await partnersApi.mine().catch(() => null)
        if (cancelled) return
        if (mine?.profile?.slug === slug) {
          setProfile(mine.profile)
          setHidden(true)
        } else setError('unavailable')
      })
    return () => {
      cancelled = true
    }
  }, [slug])

  useEffect(() => {
    if (profile) document.title = `${profile.studioName} · Hello Kalyani`
  }, [profile])

  return (
    <AppShell>
      {error && (
        <div className="container page">
          <h1>{error === 'unavailable' ? 'This photographer page is not available' : 'Could not open the page'}</h1>
          <p className="muted">
            {error === 'unavailable' ? 'Check the link, or look through the directory.' : 'Check your connection and try again.'}
          </p>
          <Link to="/photographers" className="btn btn-outline">
            See all photographers
          </Link>
        </div>
      )}
      {!error && !profile && <p className="loading">Loading…</p>}
      {profile && (
        <>
          {hidden && (
            <p className="preview-banner" role="note">
              <strong>Preview</strong> · only you can see this until the Hello Kalyani team verifies it
            </p>
          )}
          <PartnerProfileView profile={profile} preview={hidden} />
        </>
      )}
    </AppShell>
  )
}
