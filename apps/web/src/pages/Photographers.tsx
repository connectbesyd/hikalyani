import { useEffect, useState } from 'react'
import { partnersApi, type PartnerCard } from '../api'
import { AppShell } from '../components/AppShell'
import { PartnerCards } from '../partners/PartnerCards'
import { DISTRICTS, SERVICES } from '../partners/partners'

/** I9: the directory. Everyone can look; only verified photographers are listed. */
export function Photographers() {
  const [district, setDistrict] = useState('')
  const [service, setService] = useState('')
  const [q, setQ] = useState('')
  const [partners, setPartners] = useState<PartnerCard[] | null>(null)
  const [error, setError] = useState(false)

  useEffect(() => {
    let cancelled = false
    setError(false)
    // A short wait while typing, so each key is not a request.
    const t = setTimeout(() => {
      partnersApi
        .directory({ district, service, q: q.trim() })
        .then((r) => !cancelled && setPartners(r.partners))
        .catch(() => !cancelled && setError(true))
    }, q ? 250 : 0)
    return () => {
      cancelled = true
      clearTimeout(t)
    }
  }, [district, service, q])

  return (
    <AppShell>
      <div className="container page">
        <div className="page-head">
          <div>
            <h1>Photographers</h1>
            <p className="muted">Verified photographers and videographers for your celebration, across Kerala.</p>
          </div>
        </div>

        <div className="register-filters">
          <select aria-label="District" value={district} onChange={(e) => setDistrict(e.target.value)}>
            <option value="">All districts</option>
            {DISTRICTS.map((d) => (
              <option key={d}>{d}</option>
            ))}
          </select>
          <select aria-label="Service" value={service} onChange={(e) => setService(e.target.value)}>
            <option value="">All services</option>
            {SERVICES.map((s) => (
              <option key={s.key} value={s.key}>
                {s.label}
              </option>
            ))}
          </select>
          <input type="search" placeholder="Search by name or place" aria-label="Search" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>

        {error && (
          <p role="alert" className="error">
            Could not load the photographers. Check your connection and try again.
          </p>
        )}
        {partners === null && !error && <p className="muted">Loading…</p>}
        {partners?.length === 0 && (
          <section className="empty-state">
            <h2>No photographers found</h2>
            <p className="muted">Try another district or service, or clear the search.</p>
          </section>
        )}
        {partners && partners.length > 0 && <PartnerCards partners={partners} />}
      </div>
    </AppShell>
  )
}
