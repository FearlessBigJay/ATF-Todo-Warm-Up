import { type QueryClient, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { escapeLike } from '@/lib/utils'
import { patchListCounts } from '../lists/api'
import { queryKeys } from '../query-keys'
import type { Task } from './task-utils'

const TASK_COLUMNS = 'id, list_id, user_id, title, is_completed, completed_at, due_date, position, created_at, updated_at'

// ---------------------------------------------------------------------------
// Queries
// ---------------------------------------------------------------------------

export function useListTasks(listId: string) {
  return useQuery({
    queryKey: queryKeys.listTasks(listId),
    queryFn: async (): Promise<Task[]> => {
      const { data, error } = await supabase
        .from('tasks')
        .select(TASK_COLUMNS)
        .eq('list_id', listId)
        .order('position', { ascending: true })
      if (error) throw error
      return data ?? []
    },
  })
}

/** Open tasks across all lists: dated ones first (soonest due), then most recent. */
export function useUpNextTasks(limit = 6) {
  return useQuery({
    queryKey: queryKeys.upNext,
    queryFn: async (): Promise<Task[]> => {
      const { data, error } = await supabase
        .from('tasks')
        .select(TASK_COLUMNS)
        .eq('is_completed', false)
        .order('due_date', { ascending: true, nullsFirst: false })
        .order('created_at', { ascending: false })
        .limit(limit)
      if (error) throw error
      return data ?? []
    },
  })
}

export function useSearchTasks(query: string) {
  const q = query.trim()
  return useQuery({
    queryKey: queryKeys.search(q),
    enabled: q.length > 0,
    placeholderData: (prev) => prev,
    queryFn: async (): Promise<Task[]> => {
      const { data, error } = await supabase
        .from('tasks')
        .select(TASK_COLUMNS)
        .ilike('title', `%${escapeLike(q)}%`)
        .order('is_completed', { ascending: true })
        .order('updated_at', { ascending: false })
        .limit(50)
      if (error) throw error
      return data ?? []
    },
  })
}

// ---------------------------------------------------------------------------
// Optimistic cache helpers
// ---------------------------------------------------------------------------

type Snapshot = Array<[readonly unknown[], unknown]>

async function snapshotTaskCaches(qc: QueryClient): Promise<{ tasks: Snapshot; lists: unknown }> {
  await qc.cancelQueries({ queryKey: queryKeys.tasks })
  await qc.cancelQueries({ queryKey: queryKeys.lists })
  return {
    tasks: qc.getQueriesData({ queryKey: queryKeys.tasks }),
    lists: qc.getQueryData(queryKeys.lists),
  }
}

function restoreSnapshot(qc: QueryClient, snap?: { tasks: Snapshot; lists: unknown }) {
  if (!snap) return
  for (const [key, data] of snap.tasks) qc.setQueryData(key, data)
  qc.setQueryData(queryKeys.lists, snap.lists)
}

/** Apply `fn` to every cached Task[] (list views, dashboard, search). */
function patchAllTaskCaches(qc: QueryClient, fn: (tasks: Task[]) => Task[]) {
  qc.setQueriesData<Task[]>({ queryKey: queryKeys.tasks }, (tasks) => (tasks ? fn(tasks) : tasks))
}

function findCachedTask(qc: QueryClient, id: string): Task | undefined {
  for (const [, data] of qc.getQueriesData<Task[]>({ queryKey: queryKeys.tasks })) {
    const hit = data?.find((t) => t.id === id)
    if (hit) return hit
  }
  return undefined
}

function invalidateAfterTaskChange(qc: QueryClient) {
  qc.invalidateQueries({ queryKey: queryKeys.tasks })
  qc.invalidateQueries({ queryKey: queryKeys.lists })
}

// ---------------------------------------------------------------------------
// Mutations
// ---------------------------------------------------------------------------

export type CreateTaskInput = { listId: string; title: string; dueDate: string | null }

export function useCreateTask() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ listId, title, dueDate }: CreateTaskInput) => {
      // user_id and position are set by the database; ownership of listId is enforced by RLS + FK.
      const { data, error } = await supabase
        .from('tasks')
        .insert({ list_id: listId, title, due_date: dueDate })
        .select(TASK_COLUMNS)
        .single()
      if (error) throw error
      return data
    },
    onMutate: async ({ listId, title, dueDate }) => {
      const snap = await snapshotTaskCaches(qc)
      const now = new Date().toISOString()
      const tempId = `temp-${crypto.randomUUID()}`
      const existing = qc.getQueryData<Task[]>(queryKeys.listTasks(listId)) ?? []
      const optimistic: Task = {
        id: tempId,
        list_id: listId,
        user_id: '',
        title,
        is_completed: false,
        completed_at: null,
        due_date: dueDate,
        position: existing.reduce((m, t) => Math.max(m, t.position), 0) + 1,
        created_at: now,
        updated_at: now,
      }
      qc.setQueryData<Task[]>(queryKeys.listTasks(listId), [...existing, optimistic])
      patchListCounts(qc, listId, 1, 0)
      return { snap, tempId }
    },
    onSuccess: (task, { listId }, ctx) => {
      qc.setQueryData<Task[]>(queryKeys.listTasks(listId), (tasks) =>
        tasks?.map((t) => (t.id === ctx?.tempId ? task : t)),
      )
    },
    onError: (_e, _v, ctx) => restoreSnapshot(qc, ctx?.snap),
    onSettled: () => invalidateAfterTaskChange(qc),
  })
}

export type UpdateTaskInput = {
  id: string
  changes: Partial<Pick<Task, 'title' | 'is_completed' | 'due_date'>>
}

export function useUpdateTask() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, changes }: UpdateTaskInput) => {
      const { data, error } = await supabase.from('tasks').update(changes).eq('id', id).select(TASK_COLUMNS).single()
      if (error) throw error
      return data
    },
    onMutate: async ({ id, changes }) => {
      const snap = await snapshotTaskCaches(qc)
      const before = findCachedTask(qc, id)
      const now = new Date().toISOString()
      patchAllTaskCaches(qc, (tasks) =>
        tasks.map((t) =>
          t.id === id
            ? {
                ...t,
                ...changes,
                completed_at:
                  changes.is_completed === undefined ? t.completed_at : changes.is_completed ? now : null,
                updated_at: now,
              }
            : t,
        ),
      )
      if (before && changes.is_completed !== undefined && changes.is_completed !== before.is_completed) {
        const d = changes.is_completed ? 1 : -1
        patchListCounts(qc, before.list_id, -d, d)
      }
      return { snap }
    },
    onSuccess: (task) => patchAllTaskCaches(qc, (tasks) => tasks.map((t) => (t.id === task.id ? task : t))),
    onError: (_e, _v, ctx) => restoreSnapshot(qc, ctx?.snap),
    onSettled: () => invalidateAfterTaskChange(qc),
  })
}

export function useDeleteTask() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await supabase.from('tasks').delete().eq('id', id).select('id')
      if (error) throw error
      if (!data || data.length === 0) throw Object.assign(new Error('Task not found'), { code: 'PGRST116' })
      return id
    },
    onMutate: async (id) => {
      const snap = await snapshotTaskCaches(qc)
      const before = findCachedTask(qc, id)
      patchAllTaskCaches(qc, (tasks) => tasks.filter((t) => t.id !== id))
      if (before) patchListCounts(qc, before.list_id, before.is_completed ? 0 : -1, before.is_completed ? -1 : 0)
      return { snap }
    },
    onError: (_e, _v, ctx) => restoreSnapshot(qc, ctx?.snap),
    onSettled: () => invalidateAfterTaskChange(qc),
  })
}

export function useClearCompleted() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (listId: string) => {
      const { data, error } = await supabase
        .from('tasks')
        .delete()
        .eq('list_id', listId)
        .eq('is_completed', true)
        .select('id')
      if (error) throw error
      return data?.length ?? 0
    },
    onMutate: async (listId) => {
      const snap = await snapshotTaskCaches(qc)
      const tasks = qc.getQueryData<Task[]>(queryKeys.listTasks(listId)) ?? []
      const done = tasks.filter((t) => t.is_completed).length
      patchAllTaskCaches(qc, (all) => all.filter((t) => !(t.list_id === listId && t.is_completed)))
      patchListCounts(qc, listId, 0, -done)
      return { snap }
    },
    onError: (_e, _v, ctx) => restoreSnapshot(qc, ctx?.snap),
    onSettled: () => invalidateAfterTaskChange(qc),
  })
}

export function useReorderTasks() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ listId, orderedIds }: { listId: string; orderedIds: string[] }) => {
      const { error } = await supabase.rpc('reorder_tasks', { p_list_id: listId, p_task_ids: orderedIds })
      if (error) throw error
    },
    onMutate: async ({ listId, orderedIds }) => {
      const snap = await snapshotTaskCaches(qc)
      const rank = new Map(orderedIds.map((id, i) => [id, i + 1]))
      qc.setQueryData<Task[]>(queryKeys.listTasks(listId), (tasks) =>
        tasks?.map((t) => (rank.has(t.id) ? { ...t, position: rank.get(t.id)! } : t)),
      )
      return { snap }
    },
    onError: (_e, _v, ctx) => restoreSnapshot(qc, ctx?.snap),
    onSettled: (_d, _e, { listId }) => qc.invalidateQueries({ queryKey: queryKeys.listTasks(listId) }),
  })
}
