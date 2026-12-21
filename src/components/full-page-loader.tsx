import { LogoMark } from './brand/logo'

export function FullPageLoader({ label = 'Loading TaskFlow' }: { label?: string }) {
  return (
    <div className="grid min-h-dvh place-items-center bg-background" role="status" aria-live="polite">
      <div className="flex flex-col items-center gap-4">
        <LogoMark className="size-10 animate-pulse" />
        <span className="sr-only">{label}…</span>
      </div>
    </div>
  )
}
