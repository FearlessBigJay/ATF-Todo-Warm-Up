import { describe, expect, it } from 'vitest'
import { completionPercent, countTasks, filterTasks, reorderIds, sortTasks, type Task } from './task-utils'

const t = (id: string, position: number, done = false, completedAt: string | null = null): Task => ({
  id,
  list_id: 'l1',
  user_id: 'u1',
  title: id,
  is_completed: done,
  completed_at: completedAt,
  due_date: null,
  position,
  created_at: '2026-12-01T00:00:00Z',
  updated_at: '2026-12-01T00:00:00Z',
})

describe('sortTasks', () => {
  it('puts open tasks first by position and completed tasks below', () => {
    const tasks = [
      t('done-old', 1, true, '2026-12-01T00:00:00Z'),
      t('open-2', 3),
      t('done-new', 2, true, '2026-12-05T00:00:00Z'),
      t('open-1', 0),
    ]
    expect(sortTasks(tasks).map((x) => x.id)).toEqual(['open-1', 'open-2', 'done-new', 'done-old'])
  })

  it('does not mutate the input', () => {
    const tasks = [t('b', 2), t('a', 1)]
    sortTasks(tasks)
    expect(tasks.map((x) => x.id)).toEqual(['b', 'a'])
  })
})

describe('filterTasks', () => {
  const tasks = [t('a', 1), t('b', 2, true), t('c', 3)]
  it('returns all tasks', () => expect(filterTasks(tasks, 'all')).toHaveLength(3))
  it('returns only open tasks', () => expect(filterTasks(tasks, 'open').map((x) => x.id)).toEqual(['a', 'c']))
  it('returns only done tasks', () => expect(filterTasks(tasks, 'done').map((x) => x.id)).toEqual(['b']))
})

describe('countTasks / completionPercent', () => {
  it('counts open and completed tasks', () => {
    expect(countTasks([t('a', 1), t('b', 2, true), t('c', 3, true)])).toEqual({ open: 1, done: 2, total: 3 })
  })
  it('computes a rounded completion percentage', () => {
    expect(completionPercent(1, 2)).toBe(67)
    expect(completionPercent(0, 0)).toBe(0)
    expect(completionPercent(0, 4)).toBe(100)
  })
})

describe('reorderIds', () => {
  it('moves an item down', () => expect(reorderIds(['a', 'b', 'c', 'd'], 'a', 'c')).toEqual(['b', 'c', 'a', 'd']))
  it('moves an item up', () => expect(reorderIds(['a', 'b', 'c', 'd'], 'd', 'b')).toEqual(['a', 'd', 'b', 'c']))
  it('ignores unknown ids', () => expect(reorderIds(['a', 'b'], 'x', 'a')).toEqual(['a', 'b']))
})
