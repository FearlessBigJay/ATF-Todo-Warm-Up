import { CalendarDays, TriangleAlert } from 'lucide-react'
import { dueStatus, formatDueDate } from '@/lib/dates'
import { cn } from '@/lib/utils'

export function DueDateBadge({ date, completed, className }: { date: string; completed?: boolean; className?: string }) {
  const status = dueStatus(date)
  const overdue = status === 'overdue' && !completed
  const label = formatDueDate(date)
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-medium',
        completed
          ? 'text-muted-foreground'
          : overdue
            ? 'bg-destructive-soft text-destructive'
            : status === 'today'
              ? 'bg-warning-soft text-warning'
              : 'bg-muted text-muted-foreground',
        className,
      )}
    >
      {overdue ? <TriangleAlert className="size-3" aria-hidden="true" /> : <CalendarDays className="size-3" aria-hidden="true" />}
      <span>
        <span className="sr-only">{overdue ? 'Overdue, was due ' : 'Due '}</span>
        {label}
      </span>
    </span>
  )
}
