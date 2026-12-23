import { useState } from 'react'

const SIZES = [
  { key: 'a5', label: 'A5 · 148 × 210 mm (most common)' },
  { key: '5x7', label: '5 × 7 in' },
  { key: 'a6', label: 'A6 · 105 × 148 mm' },
  { key: '4x6', label: '4 × 6 in' },
  { key: 'a4', label: 'A4 · 210 × 297 mm' },
]

/**
 * The invitation as a print-ready card: names, functions, venues and the main
 * photo on one page, at a standard card size. A draft can be printed too.
 */
export function CardDownload({ eventId }: { eventId: string }) {
  const [size, setSize] = useState('a5')
  const [bleed, setBleed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const download = async () => {
    setBusy(true)
    setError(null)
    try {
      const res = await fetch(`/api/events/${eventId}/card.pdf?size=${size}&bleed=${bleed ? 1 : 0}`)
      if (!res.ok) throw new Error(String(res.status))
      const name = /filename="([^"]+)"/.exec(res.headers.get('content-disposition') ?? '')?.[1] ?? 'invitation-card.pdf'
      const url = URL.createObjectURL(await res.blob())
      const a = document.createElement('a')
      a.href = url
      a.download = name
      a.click()
      setTimeout(() => URL.revokeObjectURL(url), 10_000)
    } catch {
      setError('Could not make the card. Check your connection and try again.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="card-download" aria-label="Printable invitation card">
      <h3>Printable invitation card</h3>
      <p className="muted">
        A high-quality PDF with the names, functions, venues and photo, ready to print or send to your printer. It uses your
        chosen colours and updates with every change.
      </p>
      <div className="card-download-row">
        <label>
          <span className="small muted">Card size</span>
          <select value={size} onChange={(e) => setSize(e.target.value)}>
            {SIZES.map((s) => (
              <option key={s.key} value={s.key}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
        <label className="check-row">
          <input type="checkbox" checked={bleed} onChange={(e) => setBleed(e.target.checked)} />
          <span>Print shop file: add 3 mm bleed</span>
        </label>
        <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void download()}>
          {busy ? 'Making your card…' : 'Download PDF'}
        </button>
      </div>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
    </section>
  )
}
