import type { Session, User } from '@supabase/supabase-js'
import { useQueryClient } from '@tanstack/react-query'
import * as React from 'react'
import { supabase } from '@/lib/supabase'

type AuthContextValue = {
  session: Session | null
  user: User | null
  /** True until the persisted session has been restored on first load. */
  loading: boolean
  /** True after the user arrives through a password-recovery email link. */
  isPasswordRecovery: boolean
  clearPasswordRecovery: () => void
  signOut: () => Promise<void>
}

const AuthContext = React.createContext<AuthContextValue | undefined>(undefined)

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient()
  const [session, setSession] = React.useState<Session | null>(null)
  const [loading, setLoading] = React.useState(true)
  const [isPasswordRecovery, setIsPasswordRecovery] = React.useState(false)
  const userIdRef = React.useRef<string | null>(null)

  React.useEffect(() => {
    let active = true

    // Restore the persisted session (validated/refreshed by supabase-js).
    supabase.auth.getSession().then(({ data }) => {
      if (!active) return
      userIdRef.current = data.session?.user.id ?? null
      setSession(data.session)
      setLoading(false)
    })

    const { data: sub } = supabase.auth.onAuthStateChange((event, next) => {
      if (!active) return
      const nextUserId = next?.user.id ?? null
      // Never let one user's cached data leak into another user's session.
      if (event === 'SIGNED_OUT' || nextUserId !== userIdRef.current) {
        queryClient.clear()
      }
      userIdRef.current = nextUserId
      if (event === 'PASSWORD_RECOVERY') setIsPasswordRecovery(true)
      setSession(next)
      setLoading(false)
    })

    return () => {
      active = false
      sub.subscription.unsubscribe()
    }
  }, [queryClient])

  const signOut = React.useCallback(async () => {
    const { error } = await supabase.auth.signOut()
    if (error) {
      // Fall back to clearing the local session so the user is never stuck.
      await supabase.auth.signOut({ scope: 'local' })
    }
    queryClient.clear()
  }, [queryClient])

  const value = React.useMemo<AuthContextValue>(
    () => ({
      session,
      user: session?.user ?? null,
      loading,
      isPasswordRecovery,
      clearPasswordRecovery: () => setIsPasswordRecovery(false),
      signOut,
    }),
    [session, loading, isPasswordRecovery, signOut],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const ctx = React.useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}

/** For components that only render inside protected routes. */
export function useRequiredUser() {
  const { user } = useAuth()
  if (!user) throw new Error('useRequiredUser called without an authenticated user')
  return user
}
