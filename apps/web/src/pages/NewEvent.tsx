import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { ApiError, eventsApi } from '../api'
import { AppShell } from '../components/AppShell'
import { TypePicker } from '../events/TypePicker'

/** C1: the first step of a new invitation. Choosing a type (and, for a wedding, its functions) creates the draft. */
export function NewEvent() {
  const navigate = useNavigate()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const create = async (type: string, functions?: string[]) => {
    setBusy(true)
    setError(null)
    try {
      const event = await eventsApi.create(type, functions)
      navigate(`/events/${event.id}/edit/details`, { replace: true })
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not create the event. Check your connection.')
      setBusy(false)
    }
  }

  return (
    <AppShell>
      <div className="container page">
        <Link to="/" className="back-link">
          ← My events
        </Link>
        <div className="page-head">
          <div>
            <h1>What are you celebrating?</h1>
            <p className="muted">Choose one to start. You can change it later.</p>
          </div>
        </div>
        {error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        <TypePicker disabled={busy} onCreate={(type, functions) => void create(type, functions)} />
      </div>
    </AppShell>
  )
}
