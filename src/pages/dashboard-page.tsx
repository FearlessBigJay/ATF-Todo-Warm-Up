import { ArrowRight, CircleCheck, CircleDashed, FolderOpen, ListTodo, Plus, Sparkles, TriangleAlert } from 'lucide-react'
import type * as React from 'react'
import { Link } from 'react-router'
import { EmptyState } from '@/components/empty-state'
import { QueryError } from '@/components/query-error'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import { Skeleton } from '@/components/ui/skeleton'
import { type ListSummary, useListSummaries } from '@/features/lists/api'
import { useListDialogs } from '@/features/lists/list-dialogs'
import { useDisplayName } from '@/features/profile/api'
import { useUpNextTasks } from '@/features/tasks/api'
import { TaskItem } from '@/features/tasks/task-item'
import { TaskSkeletons } from '@/features/tasks/task-skeletons'
import { completionPercent } from '@/features/tasks/task-utils'
import { dueStatus, formatLongDate, formatRelative, greeting } from '@/lib/dates'
import { cn, pluralize } from '@/lib/utils'
import { usePageTitle } from '@/hooks/use-page-title'

export function DashboardPage() {
  usePageTitle('Overview')
  const name = useDisplayName()
  const listsQuery = useListSummaries()
  const upNext = useUpNextTasks()
  const { openCreate } = useListDialogs()

  const lists = listsQuery.data ?? []
  const open = lists.reduce((s, l) => s + l.open_count, 0)
  const done = lists.reduce((s, l) => s + l.completed_count, 0)
  const pct = completionPercent(open, done)
  const overdue = (upNext.data ?? []).filter((t) => t.due_date && dueStatus(t.due_date) === 'overdue').length
  const listNames = new Map(lists.map((l) => [l.id, l.name]))
  const recent = [...lists].sort((a, b) => b.updated_at.localeCompare(a.updated_at)).slice(0, 4)
  const firstName = name.split(' ')[0]

  return (
    <div className="grid gap-8 animate-fade-in">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="grid gap-1">
          <p className="text-sm font-medium text-muted-foreground">{formatLongDate()}</p>
          <h1 className="text-2xl font-semibold tracking-tight sm:text-[28px]">
            {greeting()}, {firstName}
          </h1>
          <p className="text-[15px] text-muted-foreground">
            {listsQuery.isPending
              ? 'Getting your day ready…'
              : open === 0
                ? lists.length === 0
                  ? 'Let’s set up your first list.'
                  : 'You’re all caught up. Nice work.'
                : `You have ${pluralize(open, 'open task')}${overdue ? `, ${overdue} overdue` : ''}.`}
          </p>
        </div>
        <Button onClick={openCreate} className="hidden sm:inline-flex">
          <Plus /> New list
        </Button>
      </header>

      {listsQuery.isError ? (
        <QueryError onRetry={() => listsQuery.refetch()} />
      ) : (
        <section aria-label="Overview statistics" className="grid grid-cols-3 gap-2.5 sm:gap-4 lg:grid-cols-4">
          <StatCard label="Lists" value={lists.length} icon={FolderOpen} loading={listsQuery.isPending} />
          <StatCard label="Open tasks" value={open} icon={CircleDashed} loading={listsQuery.isPending} />
          <StatCard label="Completed" value={done} icon={CircleCheck} tone="success" loading={listsQuery.isPending} />
          <div className="col-span-3 grid gap-3 rounded-2xl border bg-card p-4 shadow-xs sm:p-5 lg:col-span-1">
            <div className="flex items-center justify-between">
              <span className="text-[13px] font-medium text-muted-foreground">Progress</span>
              <Sparkles className="size-4 text-primary" aria-hidden="true" />
            </div>
            {listsQuery.isPending ? (
              <Skeleton className="h-8 w-20" />
            ) : (
              <p className="text-2xl font-semibold tabular-nums tracking-tight">{pct}%</p>
            )}
            <Progress value={pct} aria-label={`${pct}% of all tasks completed`} />
          </div>
        </section>
      )}

      {!listsQuery.isPending && !listsQuery.isError && lists.length === 0 ? (
        <div className="rounded-2xl border border-dashed bg-card/50">
          <EmptyState
            icon={ListTodo}
            title="Create your first list"
            description="Lists help you group related tasks — try “Work & Projects” or “Personal Goals”."
            action={
              <Button onClick={openCreate}>
                <Plus /> Create a list
              </Button>
            }
          />
        </div>
      ) : (
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:gap-6">
          <section aria-labelledby="up-next-heading" className="grid content-start gap-3">
            <SectionHeader id="up-next-heading" title="Up next" subtitle="Open tasks, soonest due first" />
            <div className="rounded-2xl border bg-card/60 p-1.5 shadow-xs">
              {upNext.isPending ? (
                <TaskSkeletons count={4} />
              ) : upNext.isError ? (
                <QueryError compact onRetry={() => upNext.refetch()} />
              ) : upNext.data.length === 0 ? (
                <EmptyState compact icon={CircleCheck} title="Nothing open right now" description="New tasks you add will show up here." />
              ) : (
                <ul className="grid gap-0.5">
                  {upNext.data.map((t) => (
                    <TaskItem key={t.id} task={t} listName={listNames.get(t.list_id)} />
                  ))}
                </ul>
              )}
            </div>
            {overdue > 0 && (
              <p className="flex items-center gap-1.5 px-1 text-[13px] text-destructive">
                <TriangleAlert className="size-3.5" aria-hidden="true" />
                {pluralize(overdue, 'task')} past due
              </p>
            )}
          </section>

          <section aria-labelledby="recent-lists-heading" className="grid content-start gap-3">
            <SectionHeader
              id="recent-lists-heading"
              title="Recently updated"
              action={
                <Link to="/lists" className="inline-flex items-center gap-1 rounded text-[13px] font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  All lists <ArrowRight className="size-3.5" aria-hidden="true" />
                </Link>
              }
            />
            {listsQuery.isPending ? (
              <div className="grid gap-2.5">
                {[0, 1, 2].map((i) => (
                  <Skeleton key={i} className="h-[74px] rounded-xl" />
                ))}
              </div>
            ) : (
              <ul className="grid gap-2.5">
                {recent.map((l) => (
                  <li key={l.id}>
                    <RecentListCard list={l} />
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </div>
  )
}

function SectionHeader({ id, title, subtitle, action }: { id: string; title: string; subtitle?: string; action?: React.ReactNode }) {
  return (
    <div className="flex items-end justify-between gap-2 px-1">
      <div>
        <h2 id={id} className="text-[15px] font-semibold tracking-tight">
          {title}
        </h2>
        {subtitle && <p className="text-[13px] text-muted-foreground">{subtitle}</p>}
      </div>
      {action}
    </div>
  )
}

function StatCard({
  label,
  value,
  icon: Icon,
  tone,
  loading,
}: {
  label: string
  value: number
  icon: React.ComponentType<{ className?: string }>
  tone?: 'success'
  loading?: boolean
}) {
  return (
    <div className="grid gap-2 rounded-2xl border bg-card p-3.5 shadow-xs sm:gap-3 sm:p-5">
      <div className="flex items-center justify-between gap-1">
        <span className="truncate text-xs font-medium text-muted-foreground sm:text-[13px]">{label}</span>
        <Icon className={cn('hidden size-4 shrink-0 sm:block', tone === 'success' ? 'text-success' : 'text-muted-foreground')} aria-hidden="true" />
      </div>
      {loading ? <Skeleton className="h-8 w-12" /> : <p className="text-2xl font-semibold tabular-nums tracking-tight">{value}</p>}
    </div>
  )
}

function RecentListCard({ list }: { list: ListSummary }) {
  const total = list.open_count + list.completed_count
  const pct = completionPercent(list.open_count, list.completed_count)
  return (
    <Link
      to={`/lists/${list.id}`}
      className="group grid gap-2.5 rounded-xl border bg-card p-4 shadow-xs transition-[box-shadow,border-color] hover:border-primary/25 hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <div className="flex items-center justify-between gap-3">
        <span className="truncate text-sm font-medium">{list.name}</span>
        <span className="shrink-0 text-xs text-muted-foreground">{formatRelative(list.updated_at)}</span>
      </div>
      <div className="flex items-center gap-3">
        <Progress value={pct} className="h-1.5" aria-label={`${list.name}: ${pct}% complete`} />
        <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
          {total === 0 ? 'Empty' : `${list.completed_count}/${total}`}
        </span>
      </div>
    </Link>
  )
}
