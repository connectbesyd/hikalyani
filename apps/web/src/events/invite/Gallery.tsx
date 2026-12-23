import { useCallback, useEffect, useRef, useState } from 'react'
import type { Photo } from '../../api'
import type { Words } from './words'

const pad2 = (n: number) => String(n).padStart(2, '0')

/**
 * D8: a sideways carousel. The photo nearest the centre grows and brightens;
 * clicking it opens the full-screen viewer, clicking a side photo brings it
 * to the centre.
 */
export function Gallery({ photos, words: w, interactive }: { photos: Photo[]; words: Words; interactive: boolean }) {
  const track = useRef<HTMLDivElement>(null)
  const [active, setActive] = useState(0)
  const [open, setOpen] = useState<number | null>(null)

  const update = useCallback(() => {
    const el = track.current
    if (!el) return
    const box = el.getBoundingClientRect()
    const centre = box.left + box.width / 2
    let best = 0
    let bestDist = Infinity
    Array.from(el.children).forEach((child, i) => {
      const item = child as HTMLElement
      const r = item.getBoundingClientRect()
      const dist = Math.abs(r.left + r.width / 2 - centre)
      const t = Math.min(dist / ((item.offsetWidth || 1) * 1.1), 1)
      item.style.setProperty('--s', (1 - 0.2 * t).toFixed(3))
      item.style.setProperty('--o', (1 - 0.5 * t).toFixed(3))
      if (dist < bestDist) {
        bestDist = dist
        best = i
      }
    })
    setActive(best)
  }, [])

  const centreOn = useCallback((i: number, behavior: ScrollBehavior = 'smooth') => {
    const el = track.current
    const item = el?.children[Math.max(0, Math.min(photos.length - 1, i))] as HTMLElement | undefined
    if (!el || !item) return
    el.scrollTo?.({ left: item.offsetLeft - (el.clientWidth - item.offsetWidth) / 2, behavior })
  }, [photos.length])

  useEffect(() => {
    if (!interactive) return
    // Start on the middle photo, so there is something on both sides.
    requestAnimationFrame(() => {
      centreOn(Math.floor((photos.length - 1) / 2), 'auto')
      update()
    })
    window.addEventListener('resize', update)
    return () => window.removeEventListener('resize', update)
  }, [interactive, photos.length, centreOn, update])

  useEffect(() => {
    if (open === null) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(null)
      if (e.key === 'ArrowLeft') setOpen((i) => (i! - 1 + photos.length) % photos.length)
      if (e.key === 'ArrowRight') setOpen((i) => (i! + 1) % photos.length)
    }
    document.addEventListener('keydown', onKey)
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = overflow
    }
  }, [open, photos.length])

  return (
    <div className="iv-carousel">
      <div
        ref={track}
        className="iv-carousel-track"
        onScroll={() => requestAnimationFrame(update)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
            e.preventDefault()
            centreOn(active + (e.key === 'ArrowRight' ? 1 : -1))
          }
        }}
      >
        {photos.map((p, i) => (
          <figure
            key={p.id}
            className={`iv-gallery-item${i === active ? ' is-active' : ''}`}
            tabIndex={interactive ? 0 : -1}
            role="button"
            aria-label={w.photoOf(i + 1, photos.length)}
            onClick={() => (i === active ? interactive && setOpen(i) : centreOn(i))}
            onKeyDown={(e) => {
              if (interactive && (e.key === 'Enter' || e.key === ' ')) {
                e.preventDefault()
                setOpen(i)
              }
            }}
          >
            <img src={p.urls.md} alt="" draggable={false} loading="lazy" />
          </figure>
        ))}
      </div>
      <div className="iv-carousel-controls">
        <button type="button" className="iv-carousel-btn" aria-label={w.previousPhoto} onClick={() => centreOn(active - 1)}>
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
            <path d="M20 12H4M10 6l-6 6 6 6" fill="none" stroke="currentColor" strokeWidth="1.2" />
          </svg>
        </button>
        <span className="iv-carousel-count">
          {pad2(active + 1)}
          <span className="iv-carousel-sep">/</span>
          {pad2(photos.length)}
        </span>
        <button type="button" className="iv-carousel-btn" aria-label={w.nextPhoto} onClick={() => centreOn(active + 1)}>
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
            <path d="M4 12h16M14 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="1.2" />
          </svg>
        </button>
      </div>

      {open !== null && (
        <div
          className="iv-lightbox"
          role="dialog"
          aria-modal="true"
          aria-label={w.photoOf(open + 1, photos.length)}
          onClick={(e) => e.target === e.currentTarget && setOpen(null)}
        >
          <button type="button" className="iv-lightbox-close" aria-label={w.close} autoFocus onClick={() => setOpen(null)}>
            ×
          </button>
          <button
            type="button"
            className="iv-lightbox-nav iv-lightbox-prev"
            aria-label={w.previousPhoto}
            onClick={() => setOpen((open - 1 + photos.length) % photos.length)}
          >
            ‹
          </button>
          <img src={photos[open].urls.lg} alt={w.photoOf(open + 1, photos.length)} />
          <button
            type="button"
            className="iv-lightbox-nav iv-lightbox-next"
            aria-label={w.nextPhoto}
            onClick={() => setOpen((open + 1) % photos.length)}
          >
            ›
          </button>
        </div>
      )}
    </div>
  )
}
