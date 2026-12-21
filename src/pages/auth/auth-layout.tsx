import { CircleCheck } from 'lucide-react'
import type * as React from 'react'
import { Link } from 'react-router'
import { Logo } from '@/components/brand/logo'

const highlights = [
  'Organise work and life into focused lists',
  'See what’s open, done and due at a glance',
  'Your data is private to your account — always',
]

export function AuthLayout({
  title,
  description,
  children,
  footer,
}: {
  title: string
  description?: React.ReactNode
  children: React.ReactNode
  footer?: React.ReactNode
}) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
      {/* Brand panel (desktop) */}
      <aside className="relative hidden overflow-hidden border-r bg-sidebar lg:flex lg:flex-col lg:justify-between lg:p-12">
        <Link to="/" className="w-fit rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-label="TaskFlow home">
          <Logo />
        </Link>

        <div className="relative max-w-md">
          <p className="text-[32px] leading-[1.15] font-semibold tracking-tight text-balance">
            A clearer space for everything you need to get done.
          </p>
          <ul className="mt-8 grid gap-3.5">
            {highlights.map((h) => (
              <li key={h} className="flex items-start gap-3 text-[15px] text-muted-foreground">
                <CircleCheck className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden="true" />
                {h}
              </li>
            ))}
          </ul>

          {/* Decorative product preview */}
          <div aria-hidden="true" className="mt-12 rounded-2xl border bg-card p-4 shadow-md">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-sm font-semibold">Work &amp; Projects</span>
              <span className="text-xs text-muted-foreground">3 open · 2 done</span>
            </div>
            {[
              ['Prepare the final submission', false],
              ['Review the application security', false],
              ['Test the registration flow', true],
            ].map(([t, done]) => (
              <div key={t as string} className="flex items-center gap-3 border-t py-2.5 first:border-t-0">
                <span className={`grid size-4.5 place-items-center rounded-full border-[1.5px] ${done ? 'border-success bg-success' : 'border-input'}`}>
                  {done && <CircleCheck className="size-4 text-white" />}
                </span>
                <span className={`text-sm ${done ? 'text-muted-foreground line-through' : ''}`}>{t as string}</span>
              </div>
            ))}
          </div>
        </div>

        <p className="text-xs text-muted-foreground">© {new Date().getFullYear()} TaskFlow</p>
        <div aria-hidden="true" className="pointer-events-none absolute -top-32 -right-32 size-96 rounded-full bg-primary/[0.06] blur-3xl" />
      </aside>

      {/* Form panel */}
      <main className="flex flex-col px-5 py-8 sm:px-8">
        <Link to="/" className="mb-10 w-fit rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:hidden" aria-label="TaskFlow home">
          <Logo />
        </Link>
        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center">
          <div className="mb-8 grid gap-2">
            <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
            {description && <p className="text-[15px] text-muted-foreground">{description}</p>}
          </div>
          {children}
          {footer && <div className="mt-8 text-center text-sm text-muted-foreground">{footer}</div>}
        </div>
      </main>
    </div>
  )
}

export function FormAlert({ tone, children }: { tone: 'error' | 'success' | 'info'; children: React.ReactNode }) {
  const styles = {
    error: 'border-destructive/25 bg-destructive-soft text-destructive',
    success: 'border-success/25 bg-success-soft text-success',
    info: 'border-primary/20 bg-accent text-accent-foreground',
  }[tone]
  return (
    <div role={tone === 'error' ? 'alert' : 'status'} className={`rounded-lg border px-3.5 py-3 text-sm leading-relaxed ${styles}`}>
      {children}
    </div>
  )
}
