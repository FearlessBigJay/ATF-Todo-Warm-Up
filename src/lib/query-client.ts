import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { isAuthExpiredError, isNetworkError } from './errors'
import { supabase } from './supabase'

let handlingExpiry = false

/** When the session is no longer valid, sign out locally; routing sends the user to /login. */
async function handleAuthExpiry(error: unknown) {
  if (!isAuthExpiredError(error) || handlingExpiry) return
  handlingExpiry = true
  toast.error('Your session has expired. Please sign in again.', { id: 'session-expired' })
  await supabase.auth.signOut({ scope: 'local' })
  handlingExpiry = false
}

export function createQueryClient() {
  return new QueryClient({
    queryCache: new QueryCache({ onError: handleAuthExpiry }),
    mutationCache: new MutationCache({ onError: handleAuthExpiry }),
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        gcTime: 10 * 60_000,
        refetchOnWindowFocus: true,
        retry: (failureCount, error) => {
          if (isAuthExpiredError(error)) return false
          if (isNetworkError(error)) return failureCount < 3
          return failureCount < 1
        },
      },
      mutations: {
        retry: false,
      },
    },
  })
}
