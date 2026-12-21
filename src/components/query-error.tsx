import { CloudOff, RotateCw } from 'lucide-react'
import { Button } from './ui/button'
import { EmptyState } from './empty-state'

export function QueryError({ onRetry, compact, message }: { onRetry: () => void; compact?: boolean; message?: string }) {
  const offline = typeof navigator !== 'undefined' && !navigator.onLine
  return (
    <EmptyState
      compact={compact}
      icon={CloudOff}
      title={offline ? 'You’re offline' : 'Couldn’t load this'}
      description={message ?? (offline ? 'Reconnect to the internet to see your latest data.' : 'Something went wrong on our side. Please try again.')}
      action={
        <Button variant="outline" size="sm" onClick={onRetry}>
          <RotateCw /> Try again
        </Button>
      }
    />
  )
}
