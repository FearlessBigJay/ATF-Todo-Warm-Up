import { CircleAlert } from 'lucide-react'
import * as React from 'react'
import { cn } from '@/lib/utils'
import { Label } from './label'

type FormFieldProps = {
  id: string
  label: string
  error?: string
  hint?: React.ReactNode
  labelAside?: React.ReactNode
  className?: string
  children: (aria: { id: string; 'aria-invalid'?: true; 'aria-describedby'?: string }) => React.ReactNode
}

/** Label + control + hint + accessible error message, wired via aria attributes. */
export function FormField({ id, label, error, hint, labelAside, className, children }: FormFieldProps) {
  const hintId = hint ? `${id}-hint` : undefined
  const errorId = error ? `${id}-error` : undefined
  const describedBy = [errorId, hintId].filter(Boolean).join(' ') || undefined
  return (
    <div className={cn('grid gap-2', className)}>
      <div className="flex items-center justify-between gap-2">
        <Label htmlFor={id}>{label}</Label>
        {labelAside}
      </div>
      {children({ id, 'aria-invalid': error ? true : undefined, 'aria-describedby': describedBy })}
      {error && (
        <p id={errorId} role="alert" className="flex items-center gap-1.5 text-[13px] text-destructive">
          <CircleAlert className="size-3.5 shrink-0" aria-hidden="true" />
          {error}
        </p>
      )}
      {hint && !error && (
        <div id={hintId} className="text-[13px] text-muted-foreground">
          {hint}
        </div>
      )}
    </div>
  )
}
