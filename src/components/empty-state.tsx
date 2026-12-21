import type { LucideIcon } from 'lucide-react'
import type * as React from 'react'
import { cn } from '@/lib/utils'

type EmptyStateProps = {
  icon: LucideIcon
  title: string
  description?: React.ReactNode
  action?: React.ReactNode
  className?: string
  compact?: boolean
}

export function EmptyState({ icon: Icon, title, description, action, className, compact }: EmptyStateProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center text-center animate-fade-in',
        compact ? 'gap-2 px-4 py-8' : 'gap-3 px-6 py-14',
        className,
      )}
    >
      <div className={cn('relative grid place-items-center rounded-2xl bg-accent text-accent-foreground', compact ? 'size-11' : 'size-14')}>
        <Icon className={compact ? 'size-5' : 'size-6'} aria-hidden="true" />
        <span className="absolute inset-0 rounded-2xl ring-1 ring-primary/10 ring-inset" />
      </div>
      <div className="grid max-w-sm gap-1">
        <h3 className={cn('font-semibold tracking-tight', compact ? 'text-[15px]' : 'text-base')}>{title}</h3>
        {description && <p className="text-sm leading-relaxed text-muted-foreground">{description}</p>}
      </div>
      {action && <div className="mt-2">{action}</div>}
    </div>
  )
}
