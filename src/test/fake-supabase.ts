/**
 * In-memory stand-in for the Supabase client used by component/integration
 * tests. It implements the subset of the query-builder and auth APIs the app
 * uses, and scopes every row to the signed-in user (mirroring our RLS
 * policies) so UI-level ownership behaviour can be exercised without a network.
 *
 * The *real* RLS guarantees are verified against Postgres by
 * supabase/tests/rls_isolation.sql and scripts/rls-isolation-test.mjs.
 */
type Row = Record<string, unknown>
type Filter = (r: Row) => boolean
type AuthListener = (event: string, session: FakeSession | null) => void

export type FakeSession = {
  access_token: string
  user: { id: string; email: string; user_metadata: Record<string, unknown>; created_at: string }
}

type FakeUser = { id: string; email: string; password: string; fullName: string; confirmed: boolean }

let idCounter = 0
const uuid = () => `00000000-0000-4000-8000-${String(++idCounter).padStart(12, '0')}`
const now = () => new Date(Date.UTC(2026, 11, 21, 12, 0, idCounter)).toISOString()

export function createFakeSupabase() {
  const db: Record<'lists' | 'tasks' | 'profiles', Row[]> = { lists: [], tasks: [], profiles: [] }
  const users: FakeUser[] = []
  let session: FakeSession | null = null
  const listeners = new Set<AuthListener>()
  /** Queue an error for the next matching operation, e.g. simulating a network failure. */
  const failNext: Array<{ table?: string; op?: string; error: unknown }> = []
  let requireEmailConfirmation = false

  const uid = () => session?.user.id ?? null
  const emit = (event: string) => listeners.forEach((l) => l(event, session))

  function makeSession(u: FakeUser): FakeSession {
    return {
      access_token: `token-${u.id}`,
      user: { id: u.id, email: u.email, user_metadata: { full_name: u.fullName }, created_at: now() },
    }
  }

  function summaries(): Row[] {
    return db.lists
      .filter((l) => l.user_id === uid())
      .map((l) => {
        const tasks = db.tasks.filter((t) => t.list_id === l.id)
        return {
          ...l,
          open_count: tasks.filter((t) => !t.is_completed).length,
          completed_count: tasks.filter((t) => t.is_completed).length,
        }
      })
  }

  function touchList(listId: unknown) {
    const l = db.lists.find((x) => x.id === listId)
    if (l) l.updated_at = now()
  }

  class Query implements PromiseLike<{ data: unknown; error: unknown }> {
    private filters: Filter[] = []
    private orders: Array<{ col: string; asc: boolean; nullsFirst?: boolean }> = []
    private limitN?: number
    private op: 'select' | 'insert' | 'update' | 'delete' = 'select'
    private payload: Row | null = null
    private mode: 'many' | 'single' | 'maybeSingle' = 'many'
    private returning = false
    private table: string

    constructor(table: string) {
      this.table = table
    }

    select() {
      if (this.op !== 'select') this.returning = true
      return this
    }
    insert(row: Row) {
      this.op = 'insert'
      this.payload = row
      return this
    }
    update(changes: Row) {
      this.op = 'update'
      this.payload = changes
      return this
    }
    delete() {
      this.op = 'delete'
      return this
    }
    eq(col: string, val: unknown) {
      this.filters.push((r) => r[col] === val)
      return this
    }
    ilike(col: string, pattern: string) {
      const needle = pattern.replace(/^%|%$/g, '').replace(/\\([\\%_])/g, '$1').toLowerCase()
      this.filters.push((r) => String(r[col]).toLowerCase().includes(needle))
      return this
    }
    order(col: string, opts?: { ascending?: boolean; nullsFirst?: boolean }) {
      this.orders.push({ col, asc: opts?.ascending ?? true, nullsFirst: opts?.nullsFirst })
      return this
    }
    limit(n: number) {
      this.limitN = n
      return this
    }
    single() {
      this.mode = 'single'
      return this
    }
    maybeSingle() {
      this.mode = 'maybeSingle'
      return this
    }

    then<A = { data: unknown; error: unknown }, B = never>(
      ok?: ((v: { data: unknown; error: unknown }) => A | PromiseLike<A>) | null,
      fail?: ((e: unknown) => B | PromiseLike<B>) | null,
    ): PromiseLike<A | B> {
      return Promise.resolve()
        .then(() => this.execute())
        .then(ok, fail)
    }

    private ownRows(): Row[] {
      if (!uid()) throw { code: '42501', message: 'permission denied' }
      if (this.table === 'list_summaries') return summaries()
      const rows = db[this.table as keyof typeof db]
      const ownerCol = this.table === 'profiles' ? 'id' : 'user_id'
      return rows.filter((r) => r[ownerCol] === uid())
    }

    private execute(): { data: unknown; error: unknown } {
      const failIdx = failNext.findIndex((f) => (!f.table || f.table === this.table) && (!f.op || f.op === this.op))
      if (failIdx !== -1) return { data: null, error: failNext.splice(failIdx, 1)[0].error }
      try {
        let result: Row[]
        if (this.op === 'insert') result = [this.doInsert()]
        else {
          let rows = this.ownRows().filter((r) => this.filters.every((f) => f(r)))
          if (this.op === 'update') rows = this.doUpdate(rows)
          if (this.op === 'delete') rows = this.doDelete(rows)
          result = rows
        }
        if (this.op !== 'select' && !this.returning) return { data: null, error: null }
        result = this.sorted(result).slice(0, this.limitN ?? Infinity).map((r) => ({ ...r }))
        if (this.mode === 'single') {
          if (result.length !== 1) return { data: null, error: { code: 'PGRST116', message: 'no rows' } }
          return { data: result[0], error: null }
        }
        if (this.mode === 'maybeSingle') return { data: result[0] ?? null, error: null }
        return { data: result, error: null }
      } catch (error) {
        return { data: null, error }
      }
    }

    private sorted(rows: Row[]) {
      return [...rows].sort((a, b) => {
        for (const { col, asc, nullsFirst } of this.orders) {
          const av = a[col]
          const bv = b[col]
          if (av === bv) continue
          if (av == null) return nullsFirst ? -1 : 1
          if (bv == null) return nullsFirst ? 1 : -1
          const cmp = av < bv ? -1 : 1
          return asc ? cmp : -cmp
        }
        return 0
      })
    }

    private doInsert(): Row {
      const me = uid()
      if (!me) throw { code: '42501', message: 'permission denied' }
      const p = this.payload ?? {}
      if ('user_id' in p) throw { code: '42501', message: 'permission denied for column user_id' }
      const ts = now()
      if (this.table === 'lists') {
        const name = String(p.name ?? '')
        if (!name || name !== name.trim() || name.length > 60) throw { code: '23514', message: 'check violation' }
        const row = { id: uuid(), user_id: me, name, created_at: ts, updated_at: ts }
        db.lists.push(row)
        return row
      }
      if (this.table === 'tasks') {
        const list = db.lists.find((l) => l.id === p.list_id && l.user_id === me)
        if (!list) throw { code: '42501', message: 'new row violates row-level security policy' }
        const title = String(p.title ?? '')
        if (!title || title !== title.trim() || title.length > 500) throw { code: '23514', message: 'check violation' }
        const position =
          (p.position as number | undefined) ??
          db.tasks.filter((t) => t.list_id === p.list_id).reduce((m, t) => Math.max(m, t.position as number), 0) + 1
        const row = {
          id: uuid(),
          list_id: p.list_id,
          user_id: me,
          title,
          is_completed: false,
          completed_at: null,
          due_date: p.due_date ?? null,
          position,
          created_at: ts,
          updated_at: ts,
        }
        db.tasks.push(row)
        touchList(p.list_id)
        return row
      }
      throw { code: '42501', message: 'permission denied' }
    }

    private doUpdate(rows: Row[]) {
      const changes = this.payload ?? {}
      if ('user_id' in changes || 'list_id' in changes) throw { code: '42501', message: 'permission denied' }
      for (const r of rows) {
        if (this.table === 'tasks' && 'is_completed' in changes && changes.is_completed !== r.is_completed) {
          r.completed_at = changes.is_completed ? now() : null
        }
        Object.assign(r, changes, { updated_at: now() })
        if (this.table === 'tasks') touchList(r.list_id)
      }
      return rows
    }

    private doDelete(rows: Row[]) {
      const ids = new Set(rows.map((r) => r.id))
      const table = this.table as keyof typeof db
      db[table] = db[table].filter((r) => !ids.has(r.id))
      if (this.table === 'lists') db.tasks = db.tasks.filter((t) => !ids.has(t.list_id))
      return rows
    }
  }

  const client = {
    from: (table: string) => new Query(table),
    rpc: async (fn: string, args: { p_list_id: string; p_task_ids: string[] }) => {
      if (fn !== 'reorder_tasks') return { data: null, error: { message: 'unknown rpc' } }
      const list = db.lists.find((l) => l.id === args.p_list_id && l.user_id === uid())
      if (!list) return { data: null, error: { code: 'P0002', message: 'List not found' } }
      args.p_task_ids.forEach((id, i) => {
        const t = db.tasks.find((x) => x.id === id && x.list_id === args.p_list_id)
        if (t) t.position = i + 1
      })
      return { data: null, error: null }
    },
    auth: {
      getSession: async () => ({ data: { session }, error: null }),
      onAuthStateChange: (cb: AuthListener) => {
        listeners.add(cb)
        queueMicrotask(() => cb('INITIAL_SESSION', session))
        return { data: { subscription: { unsubscribe: () => listeners.delete(cb) } } }
      },
      signInWithPassword: async ({ email, password }: { email: string; password: string }) => {
        const u = users.find((x) => x.email === email.toLowerCase())
        if (!u || u.password !== password) {
          return { data: { session: null, user: null }, error: { code: 'invalid_credentials', message: 'Invalid login credentials', status: 400 } }
        }
        if (!u.confirmed) {
          return { data: { session: null, user: null }, error: { code: 'email_not_confirmed', message: 'Email not confirmed', status: 400 } }
        }
        session = makeSession(u)
        emit('SIGNED_IN')
        return { data: { session, user: session.user }, error: null }
      },
      signUp: async ({ email, password, options }: { email: string; password: string; options?: { data?: { full_name?: string } } }) => {
        const existing = users.find((x) => x.email === email.toLowerCase())
        if (existing) {
          if (requireEmailConfirmation) {
            // Supabase obfuscates existing accounts: user with no identities.
            return { data: { user: { id: existing.id, identities: [] }, session: null }, error: null }
          }
          return { data: { user: null, session: null }, error: { code: 'user_already_exists', message: 'User already registered', status: 422 } }
        }
        const u: FakeUser = {
          id: uuid(),
          email: email.toLowerCase(),
          password,
          fullName: options?.data?.full_name ?? '',
          confirmed: !requireEmailConfirmation,
        }
        users.push(u)
        db.profiles.push({ id: u.id, full_name: u.fullName || null, avatar_url: null, created_at: now(), updated_at: now() })
        if (requireEmailConfirmation) {
          return { data: { user: { id: u.id, identities: [{ id: u.id }] }, session: null }, error: null }
        }
        session = makeSession(u)
        emit('SIGNED_IN')
        return { data: { user: { ...session.user, identities: [{ id: u.id }] }, session }, error: null }
      },
      signOut: async () => {
        session = null
        emit('SIGNED_OUT')
        return { error: null }
      },
      resetPasswordForEmail: async () => ({ data: {}, error: null }),
      updateUser: async ({ password }: { password?: string }) => {
        const u = users.find((x) => x.id === uid())
        if (!u) return { data: { user: null }, error: { code: 'session_not_found', message: 'no session' } }
        if (password) u.password = password
        return { data: { user: session?.user }, error: null }
      },
    },
  }

  return {
    client,
    db,
    /** Create a confirmed user directly (test fixture). */
    addUser(email: string, password: string, fullName = '') {
      const u: FakeUser = { id: uuid(), email: email.toLowerCase(), password, fullName, confirmed: true }
      users.push(u)
      db.profiles.push({ id: u.id, full_name: fullName || null, avatar_url: null, created_at: now(), updated_at: now() })
      return u
    },
    /** Pretend a persisted session exists (as if restored from storage on refresh). */
    restoreSession(user: FakeUser) {
      session = makeSession(user)
    },
    get session() {
      return session
    },
    setRequireEmailConfirmation(v: boolean) {
      requireEmailConfirmation = v
    },
    failNext(spec: { table?: string; op?: string; error: unknown }) {
      failNext.push(spec)
    },
    /** Insert data as a given user, bypassing the UI. */
    seed(userId: string, lists: Array<{ name: string; tasks?: Array<{ title: string; done?: boolean; due?: string }> }>) {
      return lists.map((l) => {
        const ts = now()
        const list = { id: uuid(), user_id: userId, name: l.name, created_at: ts, updated_at: ts }
        db.lists.push(list)
        ;(l.tasks ?? []).forEach((t, i) => {
          db.tasks.push({
            id: uuid(),
            list_id: list.id,
            user_id: userId,
            title: t.title,
            is_completed: Boolean(t.done),
            completed_at: t.done ? now() : null,
            due_date: t.due ?? null,
            position: i + 1,
            created_at: now(),
            updated_at: now(),
          })
        })
        return list
      })
    },
  }
}

export type FakeSupabase = ReturnType<typeof createFakeSupabase>
