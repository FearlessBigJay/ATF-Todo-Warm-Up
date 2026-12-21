import { FolderOpen, House, ListTodo, LogOut, Plus, Settings } from 'lucide-react'
import { NavLink, useNavigate } from 'react-router'
import { toast } from 'sonner'
import { Logo } from '@/components/brand/logo'
import { Avatar } from '@/components/ui/avatar'
import { Skeleton } from '@/components/ui/skeleton'
import { useListSummaries } from '@/features/lists/api'
import { useListDialogs } from '@/features/lists/list-dialogs'
import { useDisplayName } from '@/features/profile/api'
import { cn } from '@/lib/utils'
import { useAuth } from '@/providers/auth-provider'

const navItemClass = ({ isActive }: { isActive: boolean }) =>
  cn(
    'group flex h-9 items-center gap-3 rounded-lg px-2.5 text-sm font-medium transition-colors',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
    isActive ? 'bg-card text-foreground shadow-sm ring-1 ring-border' : 'text-muted-foreground hover:bg-muted hover:text-foreground',
  )

export function Sidebar() {
  const { data: lists, isPending, isError } = useListSummaries()
  const { openCreate } = useListDialogs()
  const { user, signOut } = useAuth()
  const name = useDisplayName()
  const navigate = useNavigate()

  const handleSignOut = async () => {
    await signOut()
    toast.success('You’ve been signed out')
    navigate('/login', { replace: true })
  }

  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-sidebar-border bg-sidebar lg:flex">
      <div className="flex h-16 items-center px-5">
        <NavLink to="/" className="rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-label="TaskFlow home">
          <Logo />
        </NavLink>
      </div>

      <nav aria-label="Main" className="flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-3 pt-2 pb-4">
        <ul className="grid gap-0.5">
          <li>
            <NavLink to="/" end className={navItemClass}>
              <House className="size-4" aria-hidden="true" /> Overview
            </NavLink>
          </li>
          <li>
            <NavLink to="/lists" end className={navItemClass}>
              <FolderOpen className="size-4" aria-hidden="true" /> My Lists
            </NavLink>
          </li>
        </ul>

        <section aria-labelledby="sidebar-lists-heading" className="grid gap-1">
          <div className="flex items-center justify-between px-2.5">
            <h2 id="sidebar-lists-heading" className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
              Lists
            </h2>
            <button
              type="button"
              onClick={openCreate}
              className="grid size-7 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              aria-label="Create a new list"
            >
              <Plus className="size-4" aria-hidden="true" />
            </button>
          </div>

          {isPending ? (
            <div className="grid gap-1.5 px-2.5 py-1" aria-hidden="true">
              {[70, 55, 80].map((w) => (
                <Skeleton key={w} className="h-6" style={{ width: `${w}%` }} />
              ))}
            </div>
          ) : isError ? (
            <p className="px-2.5 text-xs text-muted-foreground">Couldn’t load lists.</p>
          ) : lists.length === 0 ? (
            <button
              type="button"
              onClick={openCreate}
              className="mx-1 rounded-lg border border-dashed border-input px-3 py-3 text-left text-[13px] text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              No lists yet. <span className="font-medium text-primary">Create one</span>
            </button>
          ) : (
            <ul className="grid gap-0.5">
              {lists.map((list) => (
                <li key={list.id}>
                  <NavLink to={`/lists/${list.id}`} className={navItemClass}>
                    <ListTodo className="size-4 shrink-0" aria-hidden="true" />
                    <span className="min-w-0 flex-1 truncate">{list.name}</span>
                    {list.open_count > 0 && (
                      <span className="rounded-md px-1.5 text-xs tabular-nums text-muted-foreground" aria-label={`${list.open_count} open`}>
                        {list.open_count}
                      </span>
                    )}
                  </NavLink>
                </li>
              ))}
            </ul>
          )}

          <button
            type="button"
            onClick={openCreate}
            className="flex h-9 items-center gap-3 rounded-lg px-2.5 text-sm font-medium text-primary transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <Plus className="size-4" aria-hidden="true" /> New list
          </button>
        </section>
      </nav>

      <div className="grid gap-1 border-t border-sidebar-border p-3">
        <NavLink to="/settings" className={navItemClass}>
          <Settings className="size-4" aria-hidden="true" /> Settings
        </NavLink>
        <div className="mt-1 flex items-center gap-3 rounded-lg px-2 py-2">
          <Avatar name={name} className="size-8 text-xs" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{name}</p>
            <p className="truncate text-xs text-muted-foreground">{user?.email}</p>
          </div>
          <button
            type="button"
            onClick={handleSignOut}
            className="grid size-8 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            aria-label="Sign out"
            title="Sign out"
          >
            <LogOut className="size-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </aside>
  )
}
