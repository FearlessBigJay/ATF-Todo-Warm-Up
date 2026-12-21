import { Skeleton } from '@/components/ui/skeleton'

export function TaskSkeletons({ count = 3 }: { count?: number }) {
  return (
    <div className="grid gap-1 p-2" role="status" aria-label="Loading tasks">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="flex items-center gap-3 py-2">
          <Skeleton className="size-5 rounded-full" />
          <Skeleton className="h-4" style={{ width: `${55 + ((i * 17) % 35)}%` }} />
        </div>
      ))}
    </div>
  )
}
