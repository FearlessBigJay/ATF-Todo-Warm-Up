import { WifiOff } from 'lucide-react'
import { Suspense } from 'react'
import { Outlet } from 'react-router'
import { ListDialogsProvider } from '@/features/lists/list-dialogs'
import { useOnlineStatus } from '@/hooks/use-online-status'
import { MobileNav } from './mobile-nav'
import { Sidebar } from './sidebar'
import { Topbar } from './topbar'

export function AppShell() {
  const online = useOnlineStatus()
  return (
    <ListDialogsProvider>
      <a
        href="#main"
        className="sr-only z-50 rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Skip to content
      </a>
      <Sidebar />
      <div className="flex min-h-dvh flex-col lg:pl-64">
        <Topbar />
        {!online && (
          <div role="status" className="border-b border-warning/30 bg-warning-soft">
            <p className="mx-auto flex max-w-5xl items-center gap-2 px-4 py-2 text-[13px] font-medium text-foreground sm:px-6 lg:px-10">
              <WifiOff className="size-4 shrink-0 text-warning" aria-hidden="true" />
              You’re offline. Changes can’t be saved until your connection returns.
            </p>
          </div>
        )}
        <main id="main" tabIndex={-1} className="mx-auto w-full max-w-5xl flex-1 px-4 pt-6 pb-28 outline-none sm:px-6 lg:px-10 lg:pt-10 lg:pb-16">
          <Suspense fallback={<div className="min-h-[50dvh]" role="status" aria-label="Loading" />}>
            <Outlet />
          </Suspense>
        </main>
      </div>
      <MobileNav />
    </ListDialogsProvider>
  )
}
