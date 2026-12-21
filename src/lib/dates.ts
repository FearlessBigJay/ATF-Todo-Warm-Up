/** Date helpers. Due dates are stored as plain `YYYY-MM-DD` (no timezone). */

export function todayISO(now = new Date()) {
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  const d = String(now.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

function parseISODate(iso: string) {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d)
}

function dayDiff(iso: string, now = new Date()) {
  const a = parseISODate(iso)
  const b = parseISODate(todayISO(now))
  return Math.round((a.getTime() - b.getTime()) / 86_400_000)
}

export type DueStatus = 'overdue' | 'today' | 'soon' | 'later'

export function dueStatus(iso: string, now = new Date()): DueStatus {
  const diff = dayDiff(iso, now)
  if (diff < 0) return 'overdue'
  if (diff === 0) return 'today'
  if (diff <= 3) return 'soon'
  return 'later'
}

export function formatDueDate(iso: string, now = new Date()) {
  const diff = dayDiff(iso, now)
  if (diff === 0) return 'Today'
  if (diff === 1) return 'Tomorrow'
  if (diff === -1) return 'Yesterday'
  const date = parseISODate(iso)
  const sameYear = date.getFullYear() === now.getFullYear()
  return date.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    ...(sameYear ? {} : { year: 'numeric' }),
  })
}

export function formatLongDate(now = new Date()) {
  return now.toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })
}

export function greeting(now = new Date()) {
  const h = now.getHours()
  if (h < 12) return 'Good morning'
  if (h < 18) return 'Good afternoon'
  return 'Good evening'
}

export function formatRelative(isoTimestamp: string, now = new Date()) {
  const diffMs = now.getTime() - new Date(isoTimestamp).getTime()
  const mins = Math.round(diffMs / 60_000)
  if (mins < 1) return 'just now'
  if (mins < 60) return `${mins}m ago`
  const hours = Math.round(mins / 60)
  if (hours < 24) return `${hours}h ago`
  const days = Math.round(hours / 24)
  if (days < 7) return `${days}d ago`
  return new Date(isoTimestamp).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}
