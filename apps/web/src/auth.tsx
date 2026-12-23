import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react'
import { authApi, partnersApi, type User } from './api'

interface AuthState {
  /** undefined while the first check runs, null when signed out. */
  user: User | null | undefined
  /** True once this account has a photographer page; those accounts do not create events. */
  isPhotographer: boolean
  setUser: (user: User | null) => void
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null | undefined>(undefined)
  const [isPhotographer, setIsPhotographer] = useState(false)

  useEffect(() => {
    authApi
      .me()
      .then(({ user }) => setUser(user))
      .catch(() => setUser(null)) // 401 = signed out; on a network error, show sign-in too
  }, [])

  const userId = user?.id
  useEffect(() => {
    if (!userId) {
      setIsPhotographer(false)
      return
    }
    partnersApi
      .mine()
      .then(({ profile }) => setIsPhotographer(profile !== null))
      .catch(() => setIsPhotographer(false))
  }, [userId])

  const signOut = useCallback(async () => {
    await authApi.signOut().catch(() => undefined)
    setUser(null)
  }, [])

  return <AuthContext.Provider value={{ user, isPhotographer, setUser, signOut }}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth outside AuthProvider')
  return ctx
}
