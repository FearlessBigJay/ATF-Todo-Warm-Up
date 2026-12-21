import { Ellipsis, GripVertical, Pencil, Trash2 } from 'lucide-react'
import * as React from 'react'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { getErrorMessage } from '@/lib/errors'
import { cn } from '@/lib/utils'
import { TASK_TITLE_MAX, taskTitleSchema } from '@/lib/validation'
import { useDeleteTask, useUpdateTask } from './api'
import { DueDateBadge } from './due-date-badge'
import type { Task } from './task-utils'

type DragHandleProps = React.HTMLAttributes<HTMLButtonElement> & { ref?: React.Ref<HTMLButtonElement> }

type TaskItemProps = {
  task: Task
  /** Shown in cross-list views (dashboard, search). */
  listName?: string
  dragHandle?: DragHandleProps
  isDragging?: boolean
  className?: string
  style?: React.CSSProperties
  ref?: React.Ref<HTMLLIElement>
}

export function TaskItem({ task, listName, dragHandle, isDragging, className, style, ref }: TaskItemProps) {
  const updateTask = useUpdateTask()
  const deleteTask = useDeleteTask()
  const [editing, setEditing] = React.useState(false)
  const pendingCreate = task.id.startsWith('temp-')
  const checkboxId = `task-${task.id}`

  const toggle = (checked: boolean) => {
    updateTask.mutate(
      { id: task.id, changes: { is_completed: checked } },
      {
        onError: (e) => toast.error(getErrorMessage(e, 'We couldn’t update that task.')),
      },
    )
  }

  const remove = () => {
    deleteTask.mutate(task.id, {
      onSuccess: () => toast.success('Task deleted'),
      onError: (e) => toast.error(getErrorMessage(e, 'We couldn’t delete that task.')),
    })
  }

  if (editing) {
    return (
      <li ref={ref} style={style} className={cn('rounded-xl border border-ring/50 bg-card p-3 shadow-sm ring-3 ring-ring/10', className)}>
        <TaskEditor task={task} onDone={() => setEditing(false)} />
      </li>
    )
  }

  return (
    <li
      ref={ref}
      style={style}
      className={cn(
        'group relative flex items-start gap-3 rounded-xl border border-transparent px-3 py-3 transition-[background-color,border-color,box-shadow,opacity] sm:py-2.5',
        'hover:border-border hover:bg-card hover:shadow-xs focus-within:border-border focus-within:bg-card',
        isDragging && 'z-10 border-border bg-card shadow-lg',
        pendingCreate && 'opacity-60',
        className,
      )}
    >
      {dragHandle && (
        <button
          type="button"
          {...dragHandle}
          className="absolute top-3 -left-5 hidden h-6 w-5 cursor-grab touch-none place-items-center rounded text-muted-foreground/60 opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:cursor-grabbing sm:grid sm:top-2.5"
          aria-label={`Reorder “${task.title}”. Press space to pick up, arrow keys to move.`}
        >
          <GripVertical className="size-4" aria-hidden="true" />
        </button>
      )}

      <Checkbox
        id={checkboxId}
        checked={task.is_completed}
        onCheckedChange={(c) => toggle(c === true)}
        disabled={pendingCreate}
        className="mt-0.5"
        aria-label={task.is_completed ? `Mark “${task.title}” as not done` : `Mark “${task.title}” as done`}
      />

      <div className="min-w-0 flex-1">
        <label
          htmlFor={checkboxId}
          className={cn(
            'block cursor-pointer text-[15px] leading-snug break-words transition-colors sm:text-sm',
            task.is_completed ? 'text-muted-foreground line-through decoration-muted-foreground/50' : 'text-foreground',
          )}
          onDoubleClick={(e) => {
            e.preventDefault()
            if (!pendingCreate) setEditing(true)
          }}
        >
          {task.title}
        </label>
        {(task.due_date || listName) && (
          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            {task.due_date && <DueDateBadge date={task.due_date} completed={task.is_completed} />}
            {listName && (
              <Link
                to={`/lists/${task.list_id}`}
                className="truncate rounded text-xs text-muted-foreground hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {listName}
              </Link>
            )}
          </div>
        )}
      </div>

      {/* Desktop: inline actions on hover/focus. */}
      <div className="hidden shrink-0 items-center gap-0.5 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100 sm:flex">
        <Button variant="ghost" size="icon-sm" className="size-8" onClick={() => setEditing(true)} disabled={pendingCreate} aria-label={`Edit “${task.title}”`}>
          <Pencil className="text-muted-foreground" />
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          className="size-8 hover:bg-destructive-soft hover:text-destructive"
          onClick={remove}
          disabled={pendingCreate || deleteTask.isPending}
          aria-label={`Delete “${task.title}”`}
        >
          <Trash2 className="text-muted-foreground" />
        </Button>
      </div>

      {/* Touch: a single, always-visible menu button. */}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" className="-mr-1.5 -mt-1 shrink-0 sm:hidden" disabled={pendingCreate} aria-label={`Actions for “${task.title}”`}>
            <Ellipsis className="text-muted-foreground" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={() => setEditing(true)}>
            <Pencil /> Edit task
          </DropdownMenuItem>
          <DropdownMenuItem variant="destructive" onSelect={remove}>
            <Trash2 /> Delete task
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </li>
  )
}

function TaskEditor({ task, onDone }: { task: Task; onDone: () => void }) {
  const updateTask = useUpdateTask()
  const [title, setTitle] = React.useState(task.title)
  const [dueDate, setDueDate] = React.useState(task.due_date ?? '')
  const [error, setError] = React.useState<string | null>(null)
  const errorId = `edit-${task.id}-error`
  const cancelOnEscape = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      onDone()
    }
  }

  const save = () => {
    const parsed = taskTitleSchema.safeParse(title)
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Invalid task')
      return
    }
    const nextDue = dueDate || null
    const changes: { title?: string; due_date?: string | null } = {}
    if (parsed.data !== task.title) changes.title = parsed.data
    if (nextDue !== task.due_date) changes.due_date = nextDue
    if (Object.keys(changes).length === 0) return onDone()

    updateTask.mutate(
      { id: task.id, changes },
      {
        onSuccess: () => toast.success('Task updated'),
        onError: (e) => toast.error(getErrorMessage(e, 'We couldn’t save your changes.')),
      },
    )
    onDone()
  }

  return (
    <form
      className="grid gap-3"
      onSubmit={(e) => {
        e.preventDefault()
        save()
      }}
    >
      <div className="grid gap-1.5">
        <label htmlFor={`edit-${task.id}`} className="sr-only">
          Task description
        </label>
        <Input
          id={`edit-${task.id}`}
          value={title}
          onChange={(e) => {
            setTitle(e.target.value)
            if (error) setError(null)
          }}
          autoFocus
          onKeyDown={cancelOnEscape}
          onFocus={(e) => e.currentTarget.select()}
          maxLength={TASK_TITLE_MAX + 50}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
        />
        {error && (
          <p id={errorId} role="alert" className="text-[13px] text-destructive">
            {error}
          </p>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <label htmlFor={`edit-${task.id}-due`} className="text-[13px] text-muted-foreground">
            Due
          </label>
          <Input
            id={`edit-${task.id}-due`}
            type="date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            onKeyDown={cancelOnEscape}
            className="h-9 w-auto"
          />
          {dueDate && (
            <Button type="button" variant="ghost" size="sm" onClick={() => setDueDate('')}>
              Clear
            </Button>
          )}
        </div>
        <div className="ml-auto flex items-center gap-2">
          <span className="hidden text-xs text-muted-foreground sm:inline">Esc to cancel</span>
          <Button type="button" variant="outline" size="sm" onClick={onDone}>
            Cancel
          </Button>
          <Button type="submit" size="sm">
            Save
          </Button>
        </div>
      </div>
    </form>
  )
}
