import { Search } from 'lucide-react'
import * as React from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router'
import { LogoMark } from '@/components/brand/logo'
import { UserMenu } from './user-menu'

/** Desktop: search field + avatar. Mobile: compact brand bar + avatar. */
export function Topbar() {
  const navigate = useNavigate()
  const location = useLocation()
  const [params] = useSearchParams()
  const inputRef = React.useRef<HTMLInputElement>(null)
  const onSearchPage = location.pathname === '/search'
  // The URL is the single source of truth for the query.
  const value = onSearchPage ? (params.get('q') ?? '') : ''

  // Press "/" anywhere to jump to search.
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement
      const typing = el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName)
      if (e.key === '/' && !typing && !e.metaKey && !e.ctrlKey) {
        e.preventDefault()
        inputRef.current?.focus()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const onChange = (q: string) => {
    navigate(q.trim() ? `/search?q=${encodeURIComponent(q)}` : '/search', { replace: onSearchPage })
  }

  return (
    <header className="sticky top-0 z-20 border-b border-border/70 bg-background/85 backdrop-blur-md supports-[backdrop-filter]:bg-background/70">
      <div className="mx-auto flex h-14 max-w-5xl items-center gap-3 px-4 sm:px-6 lg:h-16 lg:px-10">
        <Link to="/" className="flex items-center gap-2 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:hidden" aria-label="TaskFlow home">
          <LogoMark className="size-7" />
          <span className="text-base font-semibold tracking-tight">TaskFlow</span>
        </Link>

        <form role="search" className="relative hidden max-w-md flex-1 lg:block" onSubmit={(e) => e.preventDefault()}>
          <label htmlFor="global-search" className="sr-only">
            Search tasks
          </label>
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <input
            ref={inputRef}
            id="global-search"
            type="search"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder="Search tasks…"
            autoComplete="off"
            className="h-10 w-full rounded-lg border border-input bg-card pr-10 pl-9 text-sm shadow-xs outline-none transition-[border-color,box-shadow] placeholder:text-muted-foreground/80 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/20"
          />
          <kbd className="pointer-events-none absolute top-1/2 right-2.5 hidden -translate-y-1/2 rounded border bg-muted px-1.5 text-[11px] font-medium text-muted-foreground sm:block" aria-hidden="true">
            /
          </kbd>
        </form>

        <div className="ml-auto flex items-center gap-2">
          <UserMenu />
        </div>
      </div>
    </header>
  )
}
