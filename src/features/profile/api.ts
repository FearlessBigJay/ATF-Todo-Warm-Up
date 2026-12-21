import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { Tables } from '@/lib/database.types'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/providers/auth-provider'
import { queryKeys } from '../query-keys'

export type Profile = Tables<'profiles'>

export function useProfile() {
  const { user } = useAuth()
  const userId = user?.id ?? ''
  return useQuery({
    queryKey: queryKeys.profile(userId),
    enabled: Boolean(userId),
    queryFn: async (): Promise<Profile | null> => {
      const { data, error } = await supabase
        .from('profiles')
        .select('id, full_name, avatar_url, created_at, updated_at')
        .eq('id', userId)
        .maybeSingle()
      if (error) throw error
      return data
    },
  })
}

/** Display name: profile name → signup metadata → email local-part. */
export function useDisplayName() {
  const { user } = useAuth()
  const { data: profile } = useProfile()
  const meta = user?.user_metadata?.full_name
  return (
    profile?.full_name?.trim() ||
    (typeof meta === 'string' && meta.trim()) ||
    user?.email?.split('@')[0] ||
    'there'
  )
}

export function useUpdateProfile() {
  const qc = useQueryClient()
  const { user } = useAuth()
  return useMutation({
    mutationFn: async (fullName: string) => {
      if (!user) throw new Error('Not signed in')
      const { data, error } = await supabase
        .from('profiles')
        .update({ full_name: fullName })
        .eq('id', user.id)
        .select('id, full_name, avatar_url, created_at, updated_at')
        .single()
      if (error) throw error
      return data
    },
    onSuccess: (profile) => {
      if (user) qc.setQueryData(queryKeys.profile(user.id), profile)
    },
  })
}
