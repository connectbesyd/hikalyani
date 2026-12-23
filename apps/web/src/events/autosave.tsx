import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { ApiError } from '../api'

/** C16: one "Saving… / Saved / Couldn't save" indicator for every autosaving form on the page. */
interface SaveStatusState {
  state: 'idle' | 'saving' | 'saved' | 'error'
  error: string | null
}

interface SaveStatusApi {
  begin: () => void
  end: (error: unknown) => void
}

const StatusContext = createContext<SaveStatusState>({ state: 'idle', error: null })
const ApiContext = createContext<SaveStatusApi>({ begin: () => {}, end: () => {} })

export function SaveStatusProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<SaveStatusState>({ state: 'idle', error: null })
  const inFlight = useRef(0)

  const api = useMemo<SaveStatusApi>(
    () => ({
      begin: () => {
        inFlight.current++
        setStatus({ state: 'saving', error: null })
      },
      end: (error) => {
        inFlight.current--
        if (error) {
          setStatus({ state: 'error', error: error instanceof ApiError ? error.message : 'Check your connection.' })
        } else if (inFlight.current === 0) {
          setStatus((s) => (s.state === 'error' ? s : { state: 'saved', error: null }))
        }
      },
    }),
    [],
  )

  return (
    <ApiContext.Provider value={api}>
      <StatusContext.Provider value={status}>{children}</StatusContext.Provider>
    </ApiContext.Provider>
  )
}

export const useSaveStatus = () => useContext(StatusContext)

/** Shows a one-off save (an upload, a reorder) in the same indicator. */
export function useTrackSave() {
  const status = useContext(ApiContext)
  return useCallback(
    async <T,>(work: Promise<T>): Promise<T> => {
      status.begin()
      try {
        const result = await work
        status.end(null)
        return result
      } catch (e) {
        status.end(e)
        throw e
      }
    },
    [status],
  )
}

/**
 * Collects changes and saves them together after a pause in typing (or at
 * once with flush(), e.g. on blur). Returns field errors from the last save.
 */
export function useAutosave<T extends object>(save: (changes: Partial<T>) => Promise<unknown>, delayMs = 700) {
  const status = useContext(ApiContext)
  const pending = useRef<Partial<T>>({})
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const saveRef = useRef(save)
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})

  useEffect(() => {
    saveRef.current = save
  }, [save])

  const flush = useCallback(async () => {
    clearTimeout(timer.current)
    const changes = pending.current
    if (Object.keys(changes).length === 0) return
    pending.current = {}
    status.begin()
    try {
      await saveRef.current(changes)
      setFieldErrors((errors) => {
        const next = { ...errors }
        for (const key of Object.keys(changes)) delete next[key]
        return next
      })
      status.end(null)
    } catch (e) {
      if (e instanceof ApiError) setFieldErrors((errors) => ({ ...errors, ...e.fieldErrors }))
      status.end(e)
    }
  }, [status])

  const queue = useCallback(
    (changes: Partial<T>) => {
      Object.assign(pending.current, changes)
      clearTimeout(timer.current)
      timer.current = setTimeout(() => void flush(), delayMs)
    },
    [flush, delayMs],
  )

  // Leaving the step saves what was typed.
  useEffect(() => () => void flush(), [flush])

  return { queue, flush, fieldErrors }
}

export function SaveIndicator() {
  const { state, error } = useSaveStatus()
  if (state === 'idle') return <span className="save-status">All changes are saved automatically</span>
  if (state === 'saving') return <span className="save-status">Saving…</span>
  if (state === 'saved') return <span className="save-status saved">✓ Saved</span>
  return (
    <span className="save-status failed" role="alert">
      Couldn't save: {error}
    </span>
  )
}
