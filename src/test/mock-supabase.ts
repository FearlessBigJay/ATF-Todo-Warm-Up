import { vi } from 'vitest'
import { createFakeSupabase, type FakeSupabase } from './fake-supabase'

/**
 * Shared holder so each test can install a fresh fake client.
 * Use with: vi.mock('@/lib/supabase', () => supabaseModuleMock)
 */
export const fakeHolder: { current: FakeSupabase } = { current: createFakeSupabase() }

export const supabaseModuleMock = {
  supabase: new Proxy(
    {},
    {
      get: (_t, key) => (fakeHolder.current.client as Record<string | symbol, unknown>)[key],
    },
  ),
}

export function installFakeSupabase() {
  fakeHolder.current = createFakeSupabase()
  return fakeHolder.current
}

export { vi }
