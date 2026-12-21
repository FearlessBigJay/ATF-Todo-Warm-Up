#!/usr/bin/env node
/**
 * End-to-end data-isolation test against a REAL Supabase project, through the
 * public Data API with the publishable key — exactly what a browser (or an
 * attacker with dev tools) can do.
 *
 *   npm run test:rls            (reads .env.local)
 *
 * Users:
 *   - If RLS_USER_A_EMAIL / RLS_USER_A_PASSWORD / RLS_USER_B_EMAIL / RLS_USER_B_PASSWORD
 *     are set, those (confirmed) accounts are used.
 *   - Otherwise two throwaway accounts are registered. This only works when
 *     "Confirm email" is disabled in Supabase Auth settings.
 *
 * All data the test creates is deleted at the end (lists cascade to tasks).
 */
import { createClient } from '@supabase/supabase-js'

const url = process.env.VITE_SUPABASE_URL
const key = process.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? process.env.VITE_SUPABASE_ANON_KEY
if (!url || !key) {
  console.error('Missing VITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEY')
  process.exit(2)
}

const opts = { auth: { persistSession: false, autoRefreshToken: false } }
let passed = 0
const failures = []

function check(name, condition, detail = '') {
  if (condition) {
    passed++
    console.log(`  ✓ ${name}`)
  } else {
    failures.push(name)
    console.log(`  ✗ ${name}${detail ? ` — ${detail}` : ''}`)
  }
}

async function signIn(label, email, password) {
  const client = createClient(url, key, opts)
  if (email && password) {
    const { data, error } = await client.auth.signInWithPassword({ email, password })
    if (error) throw new Error(`${label}: sign-in failed (${error.code ?? error.message})`)
    return { client, user: data.user }
  }
  const rand = Math.random().toString(36).slice(2, 10)
  const throwaway = `taskflow-rls-${label.toLowerCase()}-${rand}@mailinator.com`
  const pw = `Rls-${rand}-Test1`
  const { data, error } = await client.auth.signUp({ email: throwaway, password: pw, options: { data: { full_name: `RLS ${label}` } } })
  if (error) throw new Error(`${label}: sign-up failed (${error.code ?? error.message})`)
  if (!data.session) {
    throw new Error(
      `${label}: sign-up needs email confirmation. Disable "Confirm email" in Supabase → Authentication → Sign In / Providers → Email, ` +
        'or provide RLS_USER_A_* / RLS_USER_B_* credentials of confirmed users.',
    )
  }
  return { client, user: data.user }
}

async function main() {
  console.log(`\nTaskFlow RLS isolation test → ${new URL(url).host}\n`)

  // ---------------------------------------------------------------- anon ----
  console.log('Signed-out (anon) access')
  const anon = createClient(url, key, opts)
  for (const table of ['lists', 'tasks', 'profiles', 'list_summaries']) {
    const { data, error } = await anon.from(table).select('*').limit(1)
    check(`anon cannot read ${table}`, Boolean(error) || (data ?? []).length === 0, error ? '' : `got ${data?.length} rows`)
  }
  {
    const { error } = await anon.from('lists').insert({ name: 'anon list' })
    check('anon cannot create lists', Boolean(error))
  }

  const A = await signIn('A', process.env.RLS_USER_A_EMAIL, process.env.RLS_USER_A_PASSWORD)
  const B = await signIn('B', process.env.RLS_USER_B_EMAIL, process.env.RLS_USER_B_PASSWORD)
  if (A.user.id === B.user.id) throw new Error('User A and B must be different accounts')

  // --------------------------------------------------------- user A data ----
  console.log('\nUser A creates data')
  const { data: listA, error: listErr } = await A.client.from('lists').insert({ name: 'RLS test — A' }).select().single()
  check('A can create a list', !listErr && listA?.user_id === A.user.id, listErr?.message)
  const { data: taskA, error: taskErr } = await A.client
    .from('tasks')
    .insert({ list_id: listA.id, title: 'A private task' })
    .select()
    .single()
  check('A can create a task in own list', !taskErr && taskA?.user_id === A.user.id, taskErr?.message)
  {
    const { error } = await A.client.from('lists').insert({ name: 'forged', user_id: B.user.id })
    check('A cannot create a list owned by B (forged user_id)', Boolean(error))
  }
  {
    const { error } = await A.client.from('lists').update({ user_id: B.user.id }).eq('id', listA.id)
    check('A cannot transfer list ownership to B', Boolean(error))
  }

  // ------------------------------------------------- B attacks A's data ----
  console.log('\nUser B tries to access User A’s data')
  {
    const { data } = await B.client.from('lists').select('*')
    check('B sees none of A’s lists', !(data ?? []).some((l) => l.id === listA.id))
  }
  {
    const { data } = await B.client.from('lists').select('*').eq('id', listA.id)
    check('B cannot read A’s list by manipulated id', (data ?? []).length === 0)
  }
  {
    const { data } = await B.client.from('tasks').select('*').eq('id', taskA.id)
    check('B cannot read A’s task by manipulated id', (data ?? []).length === 0)
  }
  {
    const { data } = await B.client.from('tasks').select('*').eq('list_id', listA.id)
    check('B cannot list tasks of A’s list', (data ?? []).length === 0)
  }
  {
    const { data } = await B.client.from('list_summaries').select('*').eq('id', listA.id)
    check('B cannot read A’s list summary (view respects RLS)', (data ?? []).length === 0)
  }
  {
    const { data } = await B.client.from('profiles').select('*').eq('id', A.user.id)
    check('B cannot read A’s profile', (data ?? []).length === 0)
  }
  {
    const { data } = await B.client.from('lists').update({ name: 'pwned' }).eq('id', listA.id).select()
    check('B cannot rename A’s list', (data ?? []).length === 0)
  }
  {
    const { data } = await B.client.from('tasks').update({ title: 'pwned', is_completed: true }).eq('id', taskA.id).select()
    check('B cannot edit/complete A’s task', (data ?? []).length === 0)
  }
  {
    const { data } = await B.client.from('tasks').delete().eq('id', taskA.id).select()
    check('B cannot delete A’s task', (data ?? []).length === 0)
  }
  {
    const { data } = await B.client.from('lists').delete().eq('id', listA.id).select()
    check('B cannot delete A’s list', (data ?? []).length === 0)
  }
  {
    const { error } = await B.client.from('tasks').insert({ list_id: listA.id, title: 'injected' })
    check('B cannot insert a task into A’s list', Boolean(error))
  }
  {
    const { error } = await B.client.rpc('reorder_tasks', { p_list_id: listA.id, p_task_ids: [taskA.id] })
    check('B cannot reorder A’s tasks via RPC', Boolean(error))
  }
  {
    const { data } = await B.client.from('profiles').update({ full_name: 'pwned' }).eq('id', A.user.id).select()
    check('B cannot update A’s profile', (data ?? []).length === 0)
  }
  {
    const { data: listB } = await B.client.from('lists').insert({ name: 'RLS test — B' }).select().single()
    const { data: taskB } = await B.client.from('tasks').insert({ list_id: listB.id, title: 'B task' }).select().single()
    const { error } = await B.client.from('tasks').update({ list_id: listA.id }).eq('id', taskB.id)
    check('B cannot move own task into A’s list', Boolean(error))
    await B.client.from('lists').delete().eq('id', listB.id)
  }

  // --------------------------------------------- A's data is untouched ----
  console.log('\nUser A’s data is intact')
  {
    const { data: l } = await A.client.from('lists').select('*').eq('id', listA.id).single()
    const { data: t } = await A.client.from('tasks').select('*').eq('id', taskA.id).single()
    check('A’s list unchanged', l?.name === 'RLS test — A')
    check('A’s task unchanged', t?.title === 'A private task' && t?.is_completed === false)
  }

  // ------------------------------------------------------------ cleanup ----
  {
    const { error } = await A.client.from('lists').delete().eq('id', listA.id)
    const { data } = await A.client.from('tasks').select('id').eq('list_id', listA.id)
    check('A can delete own list; tasks cascade', !error && (data ?? []).length === 0)
  }
  await A.client.auth.signOut()
  await B.client.auth.signOut()

  console.log(`\n${passed} passed, ${failures.length} failed\n`)
  process.exit(failures.length ? 1 : 0)
}

main().catch((e) => {
  console.error(`\nERROR: ${e.message}\n`)
  process.exit(2)
})
