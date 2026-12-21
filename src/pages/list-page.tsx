import {
  closestCenter,
  DndContext,
  type DragEndEvent,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
} from '@dnd-kit/core'
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { CircleCheck, Ellipsis, Eraser, ListTodo, Pencil, SearchX, Trash2 } from 'lucide-react'
import * as React from 'react'
import { Link, useParams, useSearchParams } from 'react-router'
import { toast } from 'sonner'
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
import { useListSummaries } from '@/features/lists/api'
import { useListDialogs } from '@/features/lists/list-dialogs'
import { useClearCompleted, useListTasks, useReorderTasks } from '@/features/tasks/api'
import { TaskComposer } from '@/features/tasks/task-composer'
import { TaskItem } from '@/features/tasks/task-item'
import { TaskSkeletons } from '@/features/tasks/task-skeletons'
import {
  completionPercent,
  countTasks,
  filterTasks,
  reorderIds,
  sortTasks,
  type Task,
  type TaskFilter,
} from '@/features/tasks/task-utils'
import { usePageTitle } from '@/hooks/use-page-title'
import { getErrorMessage } from '@/lib/errors'
import { cn, pluralize } from '@/lib/utils'

const FILTERS: { value: TaskFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'open', label: 'Open' },
  { value: 'done', label: 'Done' },
]

function parseFilter(v: string | null): TaskFilter {
  return v === 'open' || v === 'done' ? v : 'all'
}

export function ListPage() {
  const { listId = '' } = useParams()
  const listsQuery = useListSummaries()
  const list = listsQuery.data?.find((l) => l.id === listId)
  usePageTitle(list?.name)

  if (listsQuery.isPending) {
    return (
      <div className="grid gap-6">
        <Skeleton className="h-9 w-56" />
        <Skeleton className="h-12 rounded-xl" />
        <TaskSkeletons count={5} />
      </div>
    )
  }
  if (listsQuery.isError) return <QueryError onRetry={() => listsQuery.refetch()} />
  if (!list) {
    return (
      <EmptyState
        icon={SearchX}
        title="List not found"
        description="This list doesn’t exist or you don’t have access to it."
        action={
          <Button asChild variant="outline">
            <Link to="/lists">Back to My Lists</Link>
          </Button>
        }
      />
    )
  }
  // Keyed so local state (filters, edits) resets when switching lists.
  return <ListView key={list.id} listId={list.id} />
}

function ListView({ listId }: { listId: string }) {
  const { data: lists } = useListSummaries()
  const list = lists!.find((l) => l.id === listId)!
  const tasksQuery = useListTasks(listId)
  const clearCompleted = useClearCompleted()
  const { openRename, openDelete } = useListDialogs()
  const [params, setParams] = useSearchParams()
  const filter = parseFilter(params.get('filter'))

  const tasks = React.useMemo(() => sortTasks(tasksQuery.data ?? []), [tasksQuery.data])
  // While tasks load, fall back to the server counts from the list summary.
  const counts = tasksQuery.data
    ? countTasks(tasks)
    : { open: list.open_count, done: list.completed_count, total: list.open_count + list.completed_count }
  const visible = filterTasks(tasks, filter)
  const openTasks = visible.filter((t) => !t.is_completed)
  const doneTasks = visible.filter((t) => t.is_completed)
  const pct = completionPercent(counts.open, counts.done)

  const setFilter = (f: TaskFilter) => {
    const next = new URLSearchParams(params)
    if (f === 'all') next.delete('filter')
    else next.set('filter', f)
    setParams(next, { replace: true })
  }

  const onClearCompleted = () => {
    clearCompleted.mutate(listId, {
      onSuccess: (n) => toast.success(`Cleared ${pluralize(n, 'completed task')}`),
      onError: (e) => toast.error(getErrorMessage(e, 'We couldn’t clear completed tasks.')),
    })
  }

  return (
    <div className="grid gap-6 animate-fade-in">
      <header className="grid gap-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="text-2xl font-semibold tracking-tight break-words sm:text-[28px]">{list.name}</h1>
            <p className="mt-1 text-[15px] text-muted-foreground" aria-live="polite">
              <span className="font-medium text-foreground">{counts.open} open</span>
              <span aria-hidden="true"> · </span>
              {counts.done} completed
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <Button variant="outline" size="sm" className="hidden sm:inline-flex" onClick={() => openRename(list)}>
              <Pencil /> Rename
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" aria-label="List options">
                  <Ellipsis />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={() => openRename(list)}>
                  <Pencil /> Rename list
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={onClearCompleted} disabled={counts.done === 0 || clearCompleted.isPending}>
                  <Eraser /> Clear completed
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem variant="destructive" onSelect={() => openDelete(list)}>
                  <Trash2 /> Delete list
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
        {counts.total > 0 && <Progress value={pct} className="h-1.5" aria-label={`${pct}% of tasks in this list completed`} />}
      </header>

      <TaskComposer listId={listId} listName={list.name} />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div role="group" aria-label="Filter tasks" className="inline-flex rounded-lg bg-muted p-1">
          {FILTERS.map((f) => {
            const n = f.value === 'all' ? counts.total : f.value === 'open' ? counts.open : counts.done
            const active = filter === f.value
            return (
              <button
                key={f.value}
                type="button"
                onClick={() => setFilter(f.value)}
                aria-pressed={active}
                className={cn(
                  'inline-flex h-8 items-center gap-1.5 rounded-md px-3 text-[13px] font-medium transition-[background-color,color,box-shadow] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  active ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {f.label}
                <span className={cn('tabular-nums text-xs', active ? 'text-muted-foreground' : 'text-muted-foreground/80')}>{n}</span>
              </button>
            )
          })}
        </div>
        {counts.done > 0 && (
          <Button variant="ghost" size="sm" onClick={onClearCompleted} loading={clearCompleted.isPending} className="text-muted-foreground">
            {!clearCompleted.isPending && <Eraser />} Clear completed
          </Button>
        )}
      </div>

      <section aria-label="Tasks">
        {tasksQuery.isPending ? (
          <TaskSkeletons count={4} />
        ) : tasksQuery.isError ? (
          <QueryError onRetry={() => tasksQuery.refetch()} />
        ) : visible.length === 0 ? (
          <FilterEmptyState filter={filter} hasTasks={counts.total > 0} onShowAll={() => setFilter('all')} />
        ) : (
          <div className="grid gap-6">
            {openTasks.length > 0 && <SortableTaskList listId={listId} tasks={openTasks} allOpenIds={tasks.filter((t) => !t.is_completed).map((t) => t.id)} />}
            {doneTasks.length > 0 && (
              <div className="grid gap-1.5">
                {filter === 'all' && (
                  <h2 className="flex items-center gap-2 px-3 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                    <CircleCheck className="size-3.5 text-success" aria-hidden="true" /> Completed · {doneTasks.length}
                  </h2>
                )}
                <ul className="grid gap-0.5" aria-label="Completed tasks">
                  {doneTasks.map((t) => (
                    <TaskItem key={t.id} task={t} />
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  )
}

function SortableTaskList({ listId, tasks, allOpenIds }: { listId: string; tasks: Task[]; allOpenIds: string[] }) {
  const reorder = useReorderTasks()
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )
  const ids = tasks.map((t) => t.id)
  const canReorder = !ids.some((id) => id.startsWith('temp-'))

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return
    const orderedIds = reorderIds(allOpenIds, String(active.id), String(over.id))
    reorder.mutate(
      { listId, orderedIds },
      { onError: (e) => toast.error(getErrorMessage(e, 'We couldn’t save the new order.')) },
    )
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={onDragEnd}
      accessibility={{
        announcements: {
          onDragStart: ({ active }) => `Picked up task. ${tasks.find((t) => t.id === active.id)?.title ?? ''}`,
          onDragOver: ({ over }) => (over ? `Moved over position ${ids.indexOf(String(over.id)) + 1} of ${ids.length}` : ''),
          onDragEnd: ({ over }) => (over ? `Dropped at position ${ids.indexOf(String(over.id)) + 1}` : 'Dropped'),
          onDragCancel: () => 'Reordering cancelled',
        },
      }}
    >
      <SortableContext items={ids} strategy={verticalListSortingStrategy} disabled={!canReorder}>
        <ul className="grid gap-0.5" aria-label="Open tasks">
          {tasks.map((t) => (
            <SortableTaskItem key={t.id} task={t} disabled={!canReorder} />
          ))}
        </ul>
      </SortableContext>
    </DndContext>
  )
}

function SortableTaskItem({ task, disabled }: { task: Task; disabled: boolean }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: task.id,
    disabled,
  })
  return (
    <TaskItem
      ref={setNodeRef}
      task={task}
      isDragging={isDragging}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      dragHandle={disabled ? undefined : { ref: setActivatorNodeRef, ...attributes, ...listeners }}
    />
  )
}

function FilterEmptyState({ filter, hasTasks, onShowAll }: { filter: TaskFilter; hasTasks: boolean; onShowAll: () => void }) {
  if (!hasTasks) {
    return (
      <EmptyState
        icon={ListTodo}
        title="This list is empty"
        description="Add your first task above — press Enter to save it."
      />
    )
  }
  if (filter === 'open') {
    return (
      <EmptyState
        icon={CircleCheck}
        title="All done here"
        description="Every task in this list is complete."
        action={
          <Button variant="outline" size="sm" onClick={onShowAll}>
            Show all tasks
          </Button>
        }
      />
    )
  }
  return (
    <EmptyState
      icon={ListTodo}
      title="Nothing completed yet"
      description="Tasks you check off will appear here."
      action={
        <Button variant="outline" size="sm" onClick={onShowAll}>
          Show all tasks
        </Button>
      }
    />
  )
}
