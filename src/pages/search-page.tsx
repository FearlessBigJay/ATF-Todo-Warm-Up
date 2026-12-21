import { Search, SearchX } from 'lucide-react'
import * as React from 'react'
import { useSearchParams } from 'react-router'
import { EmptyState } from '@/components/empty-state'
import { QueryError } from '@/components/query-error'
import { useListSummaries } from '@/features/lists/api'
import { useSearchTasks } from '@/features/tasks/api'
import { TaskItem } from '@/features/tasks/task-item'
import { TaskSkeletons } from '@/features/tasks/task-skeletons'
import { sortTasks } from '@/features/tasks/task-utils'
import { useDebouncedValue } from '@/hooks/use-debounced-value'
import { usePageTitle } from '@/hooks/use-page-title'
import { pluralize } from '@/lib/utils'

export function SearchPage() {
  usePageTitle('Search')
  const [params, setParams] = useSearchParams()
  const q = params.get('q') ?? ''
  const debounced = useDebouncedValue(q, 200)
  const search = useSearchTasks(debounced)
  const { data: lists } = useListSummaries()
  const listNames = new Map((lists ?? []).map((l) => [l.id, l.name]))
  const results = React.useMemo(() => sortTasks(search.data ?? []), [search.data])
  const hasQuery = debounced.trim().length > 0

  return (
    <div className="grid gap-6 animate-fade-in">
      <header className="grid gap-4">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-[28px]">Search</h1>
        {/* Mobile search field (desktop uses the one in the top bar). */}
        <form role="search" onSubmit={(e) => e.preventDefault()} className="relative lg:hidden">
          <label htmlFor="mobile-search" className="sr-only">
            Search tasks
          </label>
          <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
          <input
            id="mobile-search"
            type="search"
            value={q}
            autoFocus
            onChange={(e) => setParams(e.target.value ? { q: e.target.value } : {}, { replace: true })}
            placeholder="Search all tasks…"
            autoComplete="off"
            enterKeyHint="search"
            className="h-12 w-full rounded-xl border border-input bg-card pr-4 pl-10 text-base shadow-xs outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/20"
          />
        </form>
        {hasQuery && search.data && (
          <p className="text-sm text-muted-foreground" aria-live="polite">
            {pluralize(results.length, 'result')} for “<span className="font-medium text-foreground">{debounced.trim()}</span>”
            {results.length === 50 && ' (showing the first 50)'}
          </p>
        )}
      </header>

      {!hasQuery ? (
        <EmptyState icon={Search} title="Search your tasks" description="Find any task across all of your lists by its description." />
      ) : search.isPending ? (
        <TaskSkeletons count={4} />
      ) : search.isError ? (
        <QueryError onRetry={() => search.refetch()} />
      ) : results.length === 0 ? (
        <EmptyState icon={SearchX} title="No matching tasks" description="Try a different word or check your spelling." />
      ) : (
        <ul className="grid gap-0.5 rounded-2xl border bg-card/60 p-1.5 shadow-xs" aria-label="Search results">
          {results.map((t) => (
            <TaskItem key={t.id} task={t} listName={listNames.get(t.list_id)} />
          ))}
        </ul>
      )}
    </div>
  )
}
