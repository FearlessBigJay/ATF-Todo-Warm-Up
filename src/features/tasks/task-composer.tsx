import { CalendarDays, Plus, X } from 'lucide-react'
import * as React from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { formatDueDate, todayISO } from '@/lib/dates'
import { getErrorMessage } from '@/lib/errors'
import { cn } from '@/lib/utils'
import { TASK_TITLE_MAX, taskTitleSchema } from '@/lib/validation'
import { useCreateTask } from './api'

function tomorrowISO() {
  const d = new Date()
  d.setDate(d.getDate() + 1)
  return todayISO(d)
}

export function TaskComposer({ listId, listName }: { listId: string; listName: string }) {
  const createTask = useCreateTask()
  const [title, setTitle] = React.useState('')
  const [dueDate, setDueDate] = React.useState('')
  const [showDate, setShowDate] = React.useState(false)
  const [error, setError] = React.useState<string | null>(null)
  const inputRef = React.useRef<HTMLInputElement>(null)

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const parsed = taskTitleSchema.safeParse(title)
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Task can’t be empty.')
      inputRef.current?.focus()
      return
    }
    // Clear synchronously so a repeated Enter can't submit the same task twice.
    const due = dueDate || null
    setTitle('')
    setDueDate('')
    setShowDate(false)
    setError(null)
    createTask.mutate(
      { listId, title: parsed.data, dueDate: due },
      {
        onError: (err) => {
          toast.error(getErrorMessage(err, 'We couldn’t add that task.'))
          // Give the user their text back so nothing is lost.
          setTitle((current) => current || parsed.data)
          if (due) setDueDate((current) => current || due)
        },
      },
    )
    inputRef.current?.focus()
  }

  return (
    <form onSubmit={submit} noValidate className="grid gap-2" aria-label={`Add a task to ${listName}`}>
      <div
        className={cn(
          'flex items-center gap-1.5 rounded-xl border border-input bg-card py-1.5 pr-1.5 pl-3.5 shadow-xs transition-[border-color,box-shadow]',
          'focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/15',
          error && 'border-destructive focus-within:border-destructive focus-within:ring-destructive/15',
        )}
      >
        <Plus className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        <label htmlFor="new-task" className="sr-only">
          New task description
        </label>
        <input
          ref={inputRef}
          id="new-task"
          value={title}
          onChange={(e) => {
            setTitle(e.target.value)
            if (error) setError(null)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              setTitle('')
              setError(null)
            }
          }}
          placeholder="Add a task…"
          autoComplete="off"
          enterKeyHint="done"
          maxLength={TASK_TITLE_MAX + 50}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? 'new-task-error' : 'new-task-hint'}
          className="h-9 min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-muted-foreground/80 sm:text-sm"
        />

        {dueDate && !showDate && (
          <span className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg bg-accent pr-1 pl-2 text-xs font-medium text-accent-foreground">
            <CalendarDays className="size-3.5" aria-hidden="true" />
            <span>
              <span className="sr-only">Due </span>
              {formatDueDate(dueDate)}
            </span>
            <button
              type="button"
              onClick={() => setDueDate('')}
              className="grid size-6 place-items-center rounded-md hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              aria-label="Remove due date"
            >
              <X className="size-3.5" aria-hidden="true" />
            </button>
          </span>
        )}

        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          className={cn('shrink-0', showDate && 'bg-accent text-accent-foreground')}
          onClick={() => setShowDate((v) => !v)}
          aria-expanded={showDate}
          aria-controls="new-task-date-panel"
          aria-label={showDate ? 'Hide due date options' : 'Set a due date'}
        >
          <CalendarDays className={showDate ? '' : 'text-muted-foreground'} />
        </Button>

        <Button type="submit" size="sm" className="shrink-0" loading={false}>
          Add
        </Button>
      </div>

      {showDate && (
        <div id="new-task-date-panel" className="flex flex-wrap items-center gap-2 px-1 animate-fade-in">
          <label htmlFor="new-task-due" className="text-[13px] text-muted-foreground">
            Due date
          </label>
          <Input
            id="new-task-due"
            type="date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            className="h-9 w-auto"
          />
          <Button type="button" variant="outline" size="sm" onClick={() => setDueDate(todayISO())}>
            Today
          </Button>
          <Button type="button" variant="outline" size="sm" onClick={() => setDueDate(tomorrowISO())}>
            Tomorrow
          </Button>
          {dueDate && (
            <Button type="button" variant="ghost" size="sm" onClick={() => setDueDate('')}>
              Clear
            </Button>
          )}
        </div>
      )}

      {error ? (
        <p id="new-task-error" role="alert" className="px-1 text-[13px] text-destructive">
          {error}
        </p>
      ) : (
        <p id="new-task-hint" className="sr-only">
          Press Enter to add the task.
        </p>
      )}
    </form>
  )
}
