import { useEffect, useState } from 'react'
import { Navigate } from 'react-router'
import { adminApi, type AdminOverview, type AdminPhotographer, type AdminReview } from '../api'
import { useAuth } from '../auth'
import { AppShell } from '../components/AppShell'

/** A6/M1/M8: what the platform team sees: totals, and the photographers to verify. */
export function Admin() {
  const { user } = useAuth()
  const [overview, setOverview] = useState<AdminOverview | null>(null)
  const [people, setPeople] = useState<AdminPhotographer[] | null>(null)
  const [reviews, setReviews] = useState<AdminReview[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!user?.isAdmin) return
    Promise.all([adminApi.overview(), adminApi.photographers(), adminApi.reviews()])
      .then(([o, p, r]) => {
        setOverview(o)
        setPeople(p.photographers)
        setReviews(r.reviews)
      })
      .catch(() => setError('Could not load the admin area. Check your connection and refresh the page.'))
  }, [user?.isAdmin])

  if (user && !user.isAdmin) return <Navigate to="/" replace />

  const change = async (p: AdminPhotographer, action: 'approve' | 'hide') => {
    setError(null)
    try {
      await (action === 'approve' ? adminApi.approve(p.id) : adminApi.hide(p.id))
      const [o, list] = await Promise.all([adminApi.overview(), adminApi.photographers()])
      setOverview(o)
      setPeople(list.photographers)
    } catch {
      setError('Could not save. Check your connection.')
    }
  }

  const moderate = async (r: AdminReview, action: 'hide' | 'show') => {
    setError(null)
    try {
      await (action === 'hide' ? adminApi.hideReview(r.id) : adminApi.showReview(r.id))
      setReviews((await adminApi.reviews()).reviews)
    } catch {
      setError('Could not save. Check your connection.')
    }
  }

  return (
    <AppShell>
      <div className="container page">
        <h1>Admin</h1>
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        {overview && (
          <dl className="register-counts" aria-label="Totals">
            <div>
              <dt>People</dt>
              <dd>{overview.users}</dd>
            </div>
            <div>
              <dt>Events</dt>
              <dd>
                {overview.events.total} <span className="muted">({overview.events.published} published)</span>
              </dd>
            </div>
            <div>
              <dt>Photographers</dt>
              <dd>
                {overview.photographers.total} <span className="muted">({overview.photographers.live} live)</span>
              </dd>
            </div>
          </dl>
        )}

        <h2>Photographers</h2>
        <p className="muted">Check a profile, then make it live to list it in the directory. Hide it to take it out again.</p>
        {people && people.length === 0 && <p className="empty-inline">No photographer has signed up yet.</p>}
        {people && people.length > 0 && (
          <table className="replies-table">
            <thead>
              <tr>
                <th scope="col">Studio</th>
                <th scope="col">Account</th>
                <th scope="col">District</th>
                <th scope="col">Status</th>
                <th scope="col">
                  <span className="visually-hidden">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {people.map((p) => (
                <tr key={p.id}>
                  <th scope="row">
                    <a href={`/p/${p.slug}`} target="_blank" rel="noreferrer">
                      {p.studioName}
                    </a>
                  </th>
                  <td className="muted">{p.email}</td>
                  <td className="muted">{p.district ?? '—'}</td>
                  <td>
                    <span className={`pill${p.status === 'live' ? ' pill-yes' : ' pill-warn'}`}>{p.status === 'live' ? 'Live' : 'Hidden'}</span>
                  </td>
                  <td>
                    {p.status === 'live' ? (
                      <button type="button" className="btn btn-outline btn-sm" aria-label={`Hide ${p.studioName}`} onClick={() => void change(p, 'hide')}>
                        Hide
                      </button>
                    ) : (
                      <button type="button" className="btn btn-primary btn-sm" aria-label={`Approve ${p.studioName}`} onClick={() => void change(p, 'approve')}>
                        Approve
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        <h2>Reviews</h2>
        <p className="muted">Hosts review the photographer who worked on their event. Hide one that breaks the rules.</p>
        {reviews && reviews.length === 0 && <p className="empty-inline">No reviews yet.</p>}
        {reviews && reviews.length > 0 && (
          <table className="replies-table" aria-label="Reviews">
            <thead>
              <tr>
                <th scope="col">Studio</th>
                <th scope="col">Stars</th>
                <th scope="col">Review</th>
                <th scope="col">From</th>
                <th scope="col">
                  <span className="visually-hidden">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {reviews.map((r) => (
                <tr key={r.id}>
                  <th scope="row">{r.studioName}</th>
                  <td>{r.rating}</td>
                  <td>{r.comment ?? <span className="muted">No comment</span>}</td>
                  <td className="muted">{r.by}</td>
                  <td>
                    {r.status === 'shown' ? (
                      <button type="button" className="btn btn-outline btn-sm" aria-label={`Hide review of ${r.studioName} from ${r.by}`} onClick={() => void moderate(r, 'hide')}>
                        Hide
                      </button>
                    ) : (
                      <button type="button" className="btn btn-primary btn-sm" aria-label={`Show review of ${r.studioName} from ${r.by}`} onClick={() => void moderate(r, 'show')}>
                        Show
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </AppShell>
  )
}
