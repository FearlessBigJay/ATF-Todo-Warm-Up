import { type QueryClient, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { Database } from '@/lib/database.types'
import { supabase } from '@/lib/supabase'
import { queryKeys } from '../query-keys'

export type ListSummary = {
  id: string
  name: string
  created_at: string
  updated_at: string
  open_count: number
  completed_count: number
}

type ListSummaryRow = Omit<Database['public']['Views']['list_summaries']['Row'], 'user_id'>

function toSummary(row: ListSummaryRow): ListSummary {
  return {
    id: row.id ?? '',
    name: row.name ?? '',
    created_at: row.created_at ?? '',
    updated_at: row.updated_at ?? '',
    open_count: row.open_count ?? 0,
    completed_count: row.completed_count ?? 0,
  }
}

export async function fetchListSummaries(): Promise<ListSummary[]> {
  // RLS restricts rows to the signed-in user; no client-side user filter is trusted.
  const { data, error } = await supabase
    .from('list_summaries')
    .select('id, name, created_at, updated_at, open_count, completed_count')
    .order('created_at', { ascending: true })
  if (error) throw error
  return (data ?? []).map(toSummary)
}

export function useListSummaries() {
  return useQuery({ queryKey: queryKeys.lists, queryFn: fetchListSummaries })
}

/** Optimistically adjust a list's counters in the sidebar/dashboard cache. */
export function patchListCounts(qc: QueryClient, listId: string, deltaOpen: number, deltaDone: number) {
  qc.setQueryData<ListSummary[]>(queryKeys.lists, (lists) =>
    lists?.map((l) =>
      l.id === listId
        ? {
            ...l,
            open_count: Math.max(0, l.open_count + deltaOpen),
            completed_count: Math.max(0, l.completed_count + deltaDone),
            updated_at: new Date().toISOString(),
          }
        : l,
    ),
  )
}

export function useCreateList() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (name: string) => {
      // user_id is assigned by the database (default auth.uid()); never sent from the client.
      const { data, error } = await supabase.from('lists').insert({ name }).select('id, name, created_at, updated_at').single()
      if (error) throw error
      return data
    },
    onSuccess: (list) => {
      qc.setQueryData<ListSummary[]>(queryKeys.lists, (lists) => [
        ...(lists ?? []),
        { ...list, open_count: 0, completed_count: 0 },
      ])
    },
    onSettled: () => qc.invalidateQueries({ queryKey: queryKeys.lists }),
  })
}

export function useRenameList() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, name }: { id: string; name: string }) => {
      const { data, error } = await supabase.from('lists').update({ name }).eq('id', id).select('id').single()
      if (error) throw error
      return data
    },
    onMutate: async ({ id, name }) => {
      await qc.cancelQueries({ queryKey: queryKeys.lists })
      const previous = qc.getQueryData<ListSummary[]>(queryKeys.lists)
      qc.setQueryData<ListSummary[]>(queryKeys.lists, (lists) => lists?.map((l) => (l.id === id ? { ...l, name } : l)))
      return { previous }
    },
    onError: (_err, _vars, ctx) => {
      if (ctx?.previous) qc.setQueryData(queryKeys.lists, ctx.previous)
    },
    onSettled: () => qc.invalidateQueries({ queryKey: queryKeys.lists }),
  })
}

export function useDeleteList() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) => {
      // Tasks are removed by ON DELETE CASCADE in the database.
      const { data, error } = await supabase.from('lists').delete().eq('id', id).select('id')
      if (error) throw error
      if (!data || data.length === 0) throw Object.assign(new Error('List not found'), { code: 'PGRST116' })
      return id
    },
    onSuccess: (id) => {
      qc.setQueryData<ListSummary[]>(queryKeys.lists, (lists) => lists?.filter((l) => l.id !== id))
      qc.removeQueries({ queryKey: queryKeys.listTasks(id) })
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: queryKeys.lists })
      qc.invalidateQueries({ queryKey: queryKeys.tasks })
    },
  })
}
