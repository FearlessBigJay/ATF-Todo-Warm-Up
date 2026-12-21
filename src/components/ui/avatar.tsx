import { cn, initials } from '@/lib/utils'

export function Avatar({ name, className }: { name: string; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'grid size-9 shrink-0 place-items-center rounded-full bg-accent text-[13px] font-semibold text-accent-foreground ring-1 ring-primary/10',
        className,
      )}
    >
      {initials(name)}
    </span>
  )
}
