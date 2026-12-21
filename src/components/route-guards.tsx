import { Navigate, Outlet, useLocation } from 'react-router'
import { useAuth } from '@/providers/auth-provider'
import { FullPageLoader } from './full-page-loader'

/** Only signed-in users may render children; everyone else goes to /login. */
export function ProtectedRoute() {
  const { session, loading } = useAuth()
  const location = useLocation()
  if (loading) return <FullPageLoader />
  if (!session) {
    return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />
  }
  return <Outlet />
}

/** Auth pages: signed-in users are sent to where they were going (or the dashboard). */
export function PublicOnlyRoute() {
  const { session, loading } = useAuth()
  const location = useLocation()
  if (loading) return <FullPageLoader />
  if (session) {
    const from = (location.state as { from?: string } | null)?.from
    const safe = from && from.startsWith('/') && !from.startsWith('//') ? from : '/'
    return <Navigate to={safe} replace />
  }
  return <Outlet />
}
