import { Link } from 'react-router'
import type { PartnerCard } from '../api'
import { Stars } from './Stars'
import { partnerPath, serviceLabel } from './partners'

/** The directory's cards: a cover photo, the studio, its district and what it offers. */
export function PartnerCards({ partners }: { partners: PartnerCard[] }) {
  return (
    <ul className="partner-grid">
      {partners.map((p) => (
        <li key={p.slug}>
          <Link to={partnerPath(p.slug)} className="partner-card">
            <span className="partner-card-photo">
              {p.cover ? <img src={p.cover.urls.md} alt="" loading="lazy" /> : <span aria-hidden>No photo yet</span>}
            </span>
            <span className="partner-card-name">{p.studioName}</span>
            <span className="muted small">{p.district ?? 'Kerala'}</span>
            {p.rating && <Stars average={p.rating.average} count={p.rating.count} />}
            {p.services.length > 0 && <span className="muted small">{p.services.slice(0, 3).map(serviceLabel).join(' · ')}</span>}
          </Link>
        </li>
      ))}
    </ul>
  )
}
