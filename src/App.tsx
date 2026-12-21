import { QueryClientProvider } from '@tanstack/react-query'
import * as React from 'react'
import { createBrowserRouter, Navigate, Outlet, RouterProvider, useLocation } from 'react-router'
import { Toaster } from 'sonner'
import { AppShell } from '@/components/layout/app-shell'
import { ProtectedRoute, PublicOnlyRoute } from '@/components/route-guards'
import { createQueryClient } from '@/lib/query-client'
import { FullPageLoader } from '@/components/full-page-loader'
import { AuthProvider, useAuth } from '@/providers/auth-provider'
import { ThemeProvider, useTheme } from '@/providers/theme-provider'

// Route-level code splitting: each page is its own chunk.
const LoginPage = React.lazy(() => import('@/pages/auth/login-page').then((m) => ({ default: m.LoginPage })))
const SignupPage = React.lazy(() => import('@/pages/auth/signup-page').then((m) => ({ default: m.SignupPage })))
const ForgotPasswordPage = React.lazy(() =>
  import('@/pages/auth/forgot-password-page').then((m) => ({ default: m.ForgotPasswordPage })),
)
const ResetPasswordPage = React.lazy(() =>
  import('@/pages/auth/reset-password-page').then((m) => ({ default: m.ResetPasswordPage })),
)
const DashboardPage = React.lazy(() => import('@/pages/dashboard-page').then((m) => ({ default: m.DashboardPage })))
const ListsPage = React.lazy(() => import('@/pages/lists-page').then((m) => ({ default: m.ListsPage })))
const ListPage = React.lazy(() => import('@/pages/list-page').then((m) => ({ default: m.ListPage })))
const SearchPage = React.lazy(() => import('@/pages/search-page').then((m) => ({ default: m.SearchPage })))
const SettingsPage = React.lazy(() => import('@/pages/settings-page').then((m) => ({ default: m.SettingsPage })))
const NotFoundPage = React.lazy(() => import('@/pages/not-found-page').then((m) => ({ default: m.NotFoundPage })))

/** Sends users arriving from a password-recovery link to the reset form. */
function RecoveryRedirect() {
  const { isPasswordRecovery } = useAuth()
  const location = useLocation()
  if (isPasswordRecovery && location.pathname !== '/reset-password') {
    return <Navigate to="/reset-password" replace />
  }
  return (
    <React.Suspense fallback={<FullPageLoader />}>
      <Outlet />
    </React.Suspense>
  )
}

export const routes = [
  {
    element: <RecoveryRedirect />,
    children: [
      {
        element: <PublicOnlyRoute />,
        children: [
          { path: '/login', element: <LoginPage /> },
          { path: '/signup', element: <SignupPage /> },
          { path: '/forgot-password', element: <ForgotPasswordPage /> },
        ],
      },
      { path: '/reset-password', element: <ResetPasswordPage /> },
      {
        element: <ProtectedRoute />,
        children: [
          {
            element: <AppShell />,
            children: [
              { path: '/', element: <DashboardPage /> },
              { path: '/lists', element: <ListsPage /> },
              { path: '/lists/:listId', element: <ListPage /> },
              { path: '/search', element: <SearchPage /> },
              { path: '/settings', element: <SettingsPage /> },
              { path: '*', element: <NotFoundPage /> },
            ],
          },
        ],
      },
    ],
  },
]

function ThemedToaster() {
  const { resolvedTheme } = useTheme()
  return (
    <Toaster
      theme={resolvedTheme}
      position="bottom-right"
      offset={{ bottom: 24 }}
      mobileOffset={{ bottom: 'calc(80px + env(safe-area-inset-bottom))' }}
      toastOptions={{ className: 'font-sans', duration: 3500 }}
      closeButton
    />
  )
}

export default function App() {
  const [queryClient] = React.useState(createQueryClient)
  const [router] = React.useState(() => createBrowserRouter(routes))
  return (
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          <RouterProvider router={router} />
          <ThemedToaster />
        </AuthProvider>
      </QueryClientProvider>
    </ThemeProvider>
  )
}
