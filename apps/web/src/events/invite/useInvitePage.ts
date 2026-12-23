import { useEffect, useState } from 'react'
import { ApiError, invitesApi, type EndedInvite, type InvitePage } from '../../api'
import { useAuth } from '../../auth'

/**
 * Loads the page behind an address: for everyone once it is published; before
 * that only the signed-in host gets a preview.
 */
export function useInvitePage(slug: string) {
  const { user } = useAuth()
  const [page, setPage] = useState<InvitePage | null>(null)
  const [error, setError] = useState<'unavailable' | 'failed' | 'ended' | null>(null)
  const [ended, setEnded] = useState<EndedInvite | null>(null)

  useEffect(() => {
    if (user === undefined) return // wait to know whether the host is signed in
    let cancelled = false
    const load = async () => {
      try {
        return await invitesApi.open(slug)
      } catch (e) {
        if (!(e instanceof ApiError) || (e.status !== 404 && e.status !== 400)) throw e // 410: ended, for everyone
        // Not published yet: the signed-in host may preview it.
        if (user) return await invitesApi.preview(slug)
        throw e
      }
    }
    load()
      .then((p) => !cancelled && setPage(p))
      .catch((e) => {
        if (cancelled) return
        // The celebration is over: the page thanks the guest and invites them to make their own.
        if (e instanceof ApiError && e.status === 410) {
          setEnded((e.body.ended as EndedInvite | undefined) ?? null)
          setError('ended')
          return
        }
        setError(e instanceof ApiError && e.status < 500 ? 'unavailable' : 'failed')
      })
    return () => {
      cancelled = true
    }
  }, [slug, user])

  return { page, error, ended }
}
