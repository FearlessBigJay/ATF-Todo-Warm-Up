#!/usr/bin/env node
/**
 * Seeds realistic demo data for the judges' demo account.
 *
 * The account itself must be created through the real sign-up page (or
 * signs up here if it doesn't exist and email confirmation is disabled).
 * Data is inserted through the public API AS THAT USER, so RLS applies —
 * no service-role key is used or needed.
 *
 *   DEMO_EMAIL=... DEMO_PASSWORD=... node --env-file=.env.local scripts/seed-demo.mjs
 *
 * Credentials are read from the environment only; never commit them.
 * Re-running is safe: existing lists with the same names are replaced.
 */
import { createClient } from '@supabase/supabase-js'

const url = process.env.VITE_SUPABASE_URL
const key = process.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? process.env.VITE_SUPABASE_ANON_KEY
const email = process.env.DEMO_EMAIL
const password = process.env.DEMO_PASSWORD
const fullName = process.env.DEMO_NAME ?? 'Demo Judge'

if (!url || !key || !email || !password) {
  console.error('Required: VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY, DEMO_EMAIL, DEMO_PASSWORD')
  process.exit(2)
}

const day = (offset) => {
  const d = new Date()
  d.setDate(d.getDate() + offset)
  return d.toISOString().slice(0, 10)
}

const DEMO = [
  {
    name: 'Work & Projects',
    tasks: [
      { title: 'Prepare the final submission', due: day(2) },
      { title: 'Review the application security', due: day(0) },
      { title: 'Update the project README', due: day(1) },
      { title: 'Record a short product walkthrough video' },
      { title: 'Complete project documentation', done: true },
      { title: 'Test the registration flow', done: true },
      { title: 'Set up continuous integration on GitHub', done: true },
    ],
  },
  {
    name: 'Personal Goals',
    tasks: [
      { title: 'Run 5 km three times this week', due: day(4) },
      { title: 'Read one chapter of “Atomic Habits”' },
      { title: 'Call Mum on Sunday', due: day(-1) },
      { title: 'Plan meals for the week', done: true },
      { title: 'Book a dentist appointment', done: true },
    ],
  },
  {
    name: 'Groceries',
    tasks: [{ title: 'Oat milk' }, { title: 'Fresh spinach' }, { title: 'Coffee beans', done: true }],
  },
]

const supabase = createClient(url, key, { auth: { persistSession: false } })

async function signIn() {
  let { data, error } = await supabase.auth.signInWithPassword({ email, password })
  if (error?.code === 'invalid_credentials') {
    console.log('Demo account not found — signing up…')
    const res = await supabase.auth.signUp({ email, password, options: { data: { full_name: fullName } } })
    if (res.error) throw res.error
    if (!res.data.session) {
      throw new Error('Account created but needs email confirmation. Confirm it (or disable "Confirm email"), then re-run.')
    }
    return res.data.user
  }
  if (error) throw error
  return data.user
}

const user = await signIn()
console.log(`Signed in as ${user.email}`)
await supabase.from('profiles').update({ full_name: fullName }).eq('id', user.id)

for (const list of DEMO) {
  await supabase.from('lists').delete().eq('name', list.name)
  const { data: created, error } = await supabase.from('lists').insert({ name: list.name }).select().single()
  if (error) throw error
  for (const t of list.tasks) {
    const { data: task, error: e } = await supabase
      .from('tasks')
      .insert({ list_id: created.id, title: t.title, due_date: t.due ?? null })
      .select()
      .single()
    if (e) throw e
    if (t.done) {
      const { error: u } = await supabase.from('tasks').update({ is_completed: true }).eq('id', task.id)
      if (u) throw u
    }
  }
  console.log(`  ✓ ${list.name} (${list.tasks.length} tasks)`)
}
await supabase.auth.signOut()
console.log('Demo data ready.')
