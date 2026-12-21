import type { Tables } from '@/lib/database.types'

export type Task = Tables<'tasks'>
export type TaskFilter = 'all' | 'open' | 'done'

/** Open tasks first (by user-defined position), completed below (most recent first). */
export function sortTasks(tasks: readonly Task[]): Task[] {
  return [...tasks].sort((a, b) => {
    if (a.is_completed !== b.is_completed) return a.is_completed ? 1 : -1
    if (!a.is_completed) return a.position - b.position || a.created_at.localeCompare(b.created_at)
    return (b.completed_at ?? b.updated_at).localeCompare(a.completed_at ?? a.updated_at)
  })
}

export function filterTasks(tasks: readonly Task[], filter: TaskFilter): Task[] {
  if (filter === 'open') return tasks.filter((t) => !t.is_completed)
  if (filter === 'done') return tasks.filter((t) => t.is_completed)
  return [...tasks]
}

export function countTasks(tasks: readonly Task[]) {
  let open = 0
  let done = 0
  for (const t of tasks) {
    if (t.is_completed) done++
    else open++
  }
  return { open, done, total: open + done }
}

export function completionPercent(open: number, done: number) {
  const total = open + done
  return total === 0 ? 0 : Math.round((done / total) * 100)
}

/** Move `activeId` to the slot of `overId` within the open tasks, returning the new id order. */
export function reorderIds(ids: readonly string[], activeId: string, overId: string): string[] {
  const from = ids.indexOf(activeId)
  const to = ids.indexOf(overId)
  if (from === -1 || to === -1 || from === to) return [...ids]
  const next = [...ids]
  next.splice(from, 1)
  next.splice(to, 0, activeId)
  return next
}
