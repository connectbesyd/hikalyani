import { useState } from 'react'
import { EVENT_TYPES, WEDDING_FUNCTIONS, type WeddingFunction } from './eventTypes'

/**
 * C1/C2: what are you celebrating? Three choices. Wedding opens its
 * functions (Engagement, Haldi, Wedding, Reception); the ones ticked all go
 * on the same invitation.
 */
export function TypePicker({
  disabled,
  onCreate,
}: {
  disabled?: boolean
  onCreate: (type: string, functions?: WeddingFunction[]) => void
}) {
  const [weddingOpen, setWeddingOpen] = useState(false)
  const [chosen, setChosen] = useState<WeddingFunction[]>(['wedding'])

  const toggle = (key: WeddingFunction) =>
    setChosen((c) => (c.includes(key) ? c.filter((k) => k !== key) : [...c, key]))

  return (
    <div className="type-picker">
      <div className="type-grid type-grid-3">
        {EVENT_TYPES.map((t) => {
          const isWedding = t.key === 'wedding'
          return (
            <button
              key={t.key}
              type="button"
              className={`type-option type-featured${isWedding && weddingOpen ? ' selected' : ''}`}
              aria-expanded={isWedding ? weddingOpen : undefined}
              aria-labelledby={`type-label-${t.key}`}
              aria-describedby={`type-desc-${t.key}`}
              disabled={disabled}
              onClick={() => (isWedding ? setWeddingOpen((o) => !o) : onCreate(t.key))}
            >
              <span id={`type-label-${t.key}`} className="type-label">
                {t.label}
              </span>
              <span id={`type-desc-${t.key}`} className="type-desc">
                {t.description}
              </span>
            </button>
          )
        })}
      </div>

      {weddingOpen && (
        <form
          className="form-section wedding-functions"
          onSubmit={(e) => {
            e.preventDefault()
            if (chosen.length) onCreate('wedding', chosen)
          }}
        >
          <fieldset>
            <legend>Which functions are you inviting guests to?</legend>
            <p className="field-hint">
              Tick all that apply. Each gets its own date, time and venue, on one invitation. You can add more later.
            </p>
            <div className="check-row">
              {WEDDING_FUNCTIONS.map((f) => (
                <label key={f.key} className={`check-chip${chosen.includes(f.key) ? ' checked' : ''}`}>
                  <input type="checkbox" checked={chosen.includes(f.key)} onChange={() => toggle(f.key)} />
                  {f.label}
                </label>
              ))}
            </div>
          </fieldset>
          {chosen.length === 0 && <p className="error">Choose at least one function.</p>}
          <button type="submit" className="btn btn-primary" disabled={disabled || chosen.length === 0}>
            Create wedding invitation →
          </button>
        </form>
      )}
    </div>
  )
}
