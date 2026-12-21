import { FolderOpen, House, Plus, Search, Settings } from 'lucide-react'
import { NavLink } from 'react-router'
import { useListDialogs } from '@/features/lists/list-dialogs'
import { cn } from '@/lib/utils'

const itemClass = ({ isActive }: { isActive: boolean }) =>
  cn(
    'flex min-h-14 flex-1 flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset',
    isActive ? 'text-primary' : 'text-muted-foreground hover:text-foreground',
  )

/** Bottom tab bar for phones and small tablets, with a central "new list" action. */
export function MobileNav() {
  const { openCreate } = useListDialogs()
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden"
    >
      <ul className="mx-auto flex max-w-lg items-stretch px-2">
        <li className="flex flex-1">
          <NavLink to="/" end className={itemClass}>
            <House className="size-5" aria-hidden="true" /> Home
          </NavLink>
        </li>
        <li className="flex flex-1">
          <NavLink to="/lists" className={itemClass}>
            <FolderOpen className="size-5" aria-hidden="true" /> Lists
          </NavLink>
        </li>
        <li className="flex flex-1 items-center justify-center">
          <button
            type="button"
            onClick={openCreate}
            className="grid size-12 place-items-center rounded-2xl bg-primary text-primary-foreground shadow-md transition-transform active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            aria-label="Create a new list"
          >
            <Plus className="size-6" aria-hidden="true" />
          </button>
        </li>
        <li className="flex flex-1">
          <NavLink to="/search" className={itemClass}>
            <Search className="size-5" aria-hidden="true" /> Search
          </NavLink>
        </li>
        <li className="flex flex-1">
          <NavLink to="/settings" className={itemClass}>
            <Settings className="size-5" aria-hidden="true" /> Settings
          </NavLink>
        </li>
      </ul>
    </nav>
  )
}
