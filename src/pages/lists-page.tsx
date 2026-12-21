import { Ellipsis, FolderOpen, Pencil, Plus, Trash2 } from 'lucide-react'
import { Link } from 'react-router'
import { EmptyState } from '@/components/empty-state'
import { QueryError } from '@/components/query-error'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Progress } from '@/components/ui/progress'
import { Skeleton } from '@/components/ui/skeleton'
import { type ListSummary, useListSummaries } from '@/features/lists/api'
import { useListDialogs } from '@/features/lists/list-dialogs'
import { completionPercent } from '@/features/tasks/task-utils'
import { usePageTitle } from '@/hooks/use-page-title'
import { formatRelative } from '@/lib/dates'
import { pluralize } from '@/lib/utils'

export function ListsPage() {
  usePageTitle('My Lists')
  const { data: lists, isPending, isError, refetch } = useListSummaries()
  const { openCreate } = useListDialogs()

  return (
    <div className="grid gap-6 animate-fade-in">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="grid gap-1">
          <h1 className="text-2xl font-semibold tracking-tight sm:text-[28px]">My Lists</h1>
          <p className="text-[15px] text-muted-foreground">
            {isPending ? 'Loading your lists…' : lists ? `${pluralize(lists.length, 'list')} in your workspace` : ''}
          </p>
        </div>
        <Button onClick={openCreate}>
          <Plus /> New list
        </Button>
      </header>

      {isPending ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-[132px] rounded-2xl" />
          ))}
        </div>
      ) : isError ? (
        <QueryError onRetry={() => refetch()} />
      ) : lists.length === 0 ? (
        <div className="rounded-2xl border border-dashed bg-card/50">
          <EmptyState
            icon={FolderOpen}
            title="No lists yet"
            description="Create a list to start adding tasks. You can rename or delete it any time."
            action={
              <Button onClick={openCreate}>
                <Plus /> Create your first list
              </Button>
            }
          />
        </div>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {lists.map((list) => (
            <li key={list.id}>
              <ListCard list={list} />
            </li>
          ))}
          <li>
            <button
              type="button"
              onClick={openCreate}
              className="flex h-full min-h-[132px] w-full flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-input text-sm font-medium text-muted-foreground transition-colors hover:border-primary/40 hover:bg-accent/40 hover:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Plus className="size-5" aria-hidden="true" />
              New list
            </button>
          </li>
        </ul>
      )}
    </div>
  )
}

function ListCard({ list }: { list: ListSummary }) {
  const { openRename, openDelete } = useListDialogs()
  const total = list.open_count + list.completed_count
  const pct = completionPercent(list.open_count, list.completed_count)

  return (
    <div className="group relative grid h-full gap-4 rounded-2xl border bg-card p-5 shadow-xs transition-[box-shadow,border-color] focus-within:border-primary/25 hover:border-primary/25 hover:shadow-sm">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="truncate text-[15px] font-semibold tracking-tight">
            <Link to={`/lists/${list.id}`} className="rounded after:absolute after:inset-0 after:rounded-2xl focus-visible:outline-none">
              {list.name}
            </Link>
          </h2>
          <p className="mt-0.5 text-xs text-muted-foreground">Updated {formatRelative(list.updated_at)}</p>
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-sm" className="relative z-10 -mt-1.5 -mr-2" aria-label={`Options for ${list.name}`}>
              <Ellipsis className="text-muted-foreground" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => openRename(list)}>
              <Pencil /> Rename
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onSelect={() => openDelete(list)}>
              <Trash2 /> Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <div className="grid gap-2">
        <div className="flex items-center justify-between text-[13px]">
          <span className="font-medium text-foreground">{list.open_count} open</span>
          <span className="text-muted-foreground">{list.completed_count} done</span>
        </div>
        <Progress value={pct} className="h-1.5" aria-label={total ? `${pct}% complete` : 'No tasks yet'} />
      </div>
    </div>
  )
}
