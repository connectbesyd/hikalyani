import type { PartnerPublic } from '../api'
import { whatsappUrl } from '../events/invites/shared'
import { EnquiryForm } from './EnquiryForm'
import { Stars } from './Stars'
import { serviceLabel, youtubeEmbed } from './partners'

/** A photographer's portfolio page: cover, services, about, packages, gallery, videos and ways to get in touch. */
export function PartnerProfileView({ profile: p, preview = false }: { profile: PartnerPublic; preview?: boolean }) {
  const phoneDigits = p.phone?.replace(/[^\d+]/g, '') ?? ''
  return (
    <article className="pf">
      <header className="pf-hero">
        {p.cover && <img className="pf-cover" src={p.cover.urls.lg} alt="" />}
        <div className="pf-hero-text">
          <h1>{p.studioName}</h1>
          <p className="pf-place">{[p.district, p.areas].filter(Boolean).join(' · ')}</p>
          {p.reviews && p.reviews.count > 0 && <Stars average={p.reviews.average} count={p.reviews.count} />}
          {p.services.length > 0 && (
            <ul className="pf-tags" aria-label="Services">
              {p.services.map((s) => (
                <li key={s}>{serviceLabel(s)}</li>
              ))}
            </ul>
          )}
        </div>
      </header>

      <div className="pf-body">
        {p.about && (
          <section aria-label="About">
            <h2>About</h2>
            <p className="pf-about">{p.about}</p>
            {p.ownerName && <p className="muted">{p.ownerName}</p>}
          </section>
        )}

        {p.packages.length > 0 && (
          <section aria-label="Packages">
            <h2>Packages</h2>
            <ul className="pf-packages">
              {p.packages.map((pkg, i) => (
                <li key={`${pkg.name}-${i}`}>
                  <h3>{pkg.name}</h3>
                  {pkg.price && <p className="pf-price">{pkg.price}</p>}
                  {pkg.details && <p className="muted">{pkg.details}</p>}
                </li>
              ))}
            </ul>
          </section>
        )}

        {p.gallery.length > 0 && (
          <section aria-label="Portfolio">
            <h2>Portfolio</h2>
            <ul className="pf-gallery">
              {p.gallery.map((photo, i) => (
                <li key={photo.id}>
                  <img src={photo.urls.md} alt={`${p.studioName}, photo ${i + 1}`} loading="lazy" width={photo.width} height={photo.height} />
                </li>
              ))}
            </ul>
          </section>
        )}

        {p.videos.length > 0 && (
          <section aria-label="Videos">
            <h2>Videos</h2>
            <ul className="pf-videos">
              {p.videos.map((link) => {
                const embed = youtubeEmbed(link)
                return (
                  <li key={link}>
                    {embed ? (
                      <iframe
                        src={embed}
                        title="Video"
                        loading="lazy"
                        allow="encrypted-media; picture-in-picture"
                        allowFullScreen
                        referrerPolicy="strict-origin-when-cross-origin"
                      />
                    ) : (
                      <a href={link} target="_blank" rel="noopener noreferrer">
                        Watch on YouTube
                      </a>
                    )}
                  </li>
                )
              })}
            </ul>
          </section>
        )}

        <section aria-label="Contact" className="pf-contact">
          <h2>Get in touch</h2>
          <div className="pf-contact-buttons">
            {p.phone && (
              <>
                <a
                  className="btn btn-primary"
                  href={whatsappUrl(`Hello ${p.studioName}, I found you on Hello Kalyani.`, p.phone)}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  WhatsApp
                </a>
                <a className="btn btn-outline" href={`tel:${phoneDigits}`}>
                  Call {p.phone}
                </a>
              </>
            )}
            {p.instagram && (
              <a className="btn btn-outline" href={p.instagram} target="_blank" rel="noopener noreferrer">
                Instagram
              </a>
            )}
            {p.website && (
              <a className="btn btn-outline" href={p.website} target="_blank" rel="noopener noreferrer">
                Website
              </a>
            )}
          </div>
          {!p.phone && !p.instagram && !p.website && <p className="muted">No contact details yet.</p>}
        </section>

        <section aria-label="Enquiry">
          <h2>Send an enquiry</h2>
          <p className="muted">Tell {p.studioName} about your event and they will get back to you.</p>
          <EnquiryForm slug={p.slug} studioName={p.studioName} preview={preview} />
        </section>

        {p.reviews && p.reviews.count > 0 && (
          <section aria-label="Reviews">
            <h2>Reviews</h2>
            <Stars average={p.reviews.average} count={p.reviews.count} />
            <ul className="pf-reviews">
              {p.reviews.items.map((r, i) => (
                <li key={`${r.by}-${i}`}>
                  <Stars rating={r.rating} />
                  {r.comment && <p>{r.comment}</p>}
                  <p className="muted small">{r.by}</p>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </article>
  )
}
