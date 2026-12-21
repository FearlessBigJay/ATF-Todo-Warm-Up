import { screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { installFakeSupabase } from './mock-supabase'
import { renderApp } from './render-app'

vi.mock('@/lib/supabase', async () => (await import('./mock-supabase')).supabaseModuleMock)

let fake: ReturnType<typeof installFakeSupabase>
beforeEach(() => {
  fake = installFakeSupabase()
})

describe('protected routes', () => {
  it('redirects signed-out users to /login', async () => {
    const { router } = renderApp('/lists')
    expect(await screen.findByRole('heading', { name: 'Welcome back' })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/login')
  })

  it.each(['/', '/settings', '/search', '/lists/some-id'])('protects %s', async (path) => {
    const { router } = renderApp(path)
    await screen.findByRole('heading', { name: 'Welcome back' })
    expect(router.state.location.pathname).toBe('/login')
  })

  it('sends users back to the page they originally requested after login', async () => {
    fake.addUser('ada@example.org', 'analytical1', 'Ada Lovelace')
    const { user, router } = renderApp('/settings')
    await user.type(await screen.findByLabelText('Email'), 'ada@example.org')
    await user.type(screen.getByLabelText('Password'), 'analytical1')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/settings'))
  })
})

describe('session persistence', () => {
  it('restores an existing session on load (page refresh)', async () => {
    const ada = fake.addUser('ada@example.org', 'analytical1', 'Ada Lovelace')
    fake.restoreSession(ada)
    const { router } = renderApp('/')
    expect(await screen.findByRole('heading', { name: /Ada/ })).toBeInTheDocument()
    expect(router.state.location.pathname).toBe('/')
  })

  it('keeps signed-in users away from the login page', async () => {
    const ada = fake.addUser('ada@example.org', 'analytical1', 'Ada')
    fake.restoreSession(ada)
    const { router } = renderApp('/login')
    await waitFor(() => expect(router.state.location.pathname).toBe('/'))
  })
})

describe('login', () => {
  it('validates empty fields without calling the API', async () => {
    const spy = vi.spyOn(fake.client.auth, 'signInWithPassword')
    const { user } = renderApp('/login')
    await user.click(await screen.findByRole('button', { name: 'Sign in' }))
    expect(await screen.findByText('Email is required.')).toBeInTheDocument()
    expect(screen.getByText('Password is required.')).toBeInTheDocument()
    expect(spy).not.toHaveBeenCalled()
  })

  it('shows an understandable error for invalid credentials', async () => {
    fake.addUser('ada@example.org', 'analytical1')
    const { user } = renderApp('/login')
    await user.type(await screen.findByLabelText('Email'), 'ada@example.org')
    await user.type(screen.getByLabelText('Password'), 'wrong-password1')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('doesn’t match our records')
  })

  it('signs in and lands on the dashboard', async () => {
    fake.addUser('ada@example.org', 'analytical1', 'Ada Lovelace')
    const { user, router } = renderApp('/login')
    await user.type(await screen.findByLabelText('Email'), 'ada@example.org')
    await user.type(screen.getByLabelText('Password'), 'analytical1')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/'))
    expect(await screen.findByRole('heading', { name: /Ada/ })).toBeInTheDocument()
  })

  it('toggles password visibility', async () => {
    const { user } = renderApp('/login')
    const input = await screen.findByLabelText('Password')
    expect(input).toHaveAttribute('type', 'password')
    await user.click(screen.getByRole('button', { name: 'Show password' }))
    expect(input).toHaveAttribute('type', 'text')
  })
})

describe('registration', () => {
  it('validates required fields and password rules', async () => {
    const spy = vi.spyOn(fake.client.auth, 'signUp')
    const { user } = renderApp('/signup')
    await user.type(await screen.findByLabelText('Email'), 'bad-email')
    await user.type(screen.getByLabelText('Password'), 'short')
    await user.click(screen.getByRole('button', { name: 'Create account' }))
    expect(await screen.findByText('Your name is required.')).toBeInTheDocument()
    expect(screen.getByText('Enter a valid email address.')).toBeInTheDocument()
    expect(screen.getByText(/at least 8 characters/i, { selector: '[role=alert]' })).toBeInTheDocument()
    expect(spy).not.toHaveBeenCalled()
  })

  it('creates an account and signs the user in', async () => {
    const { user, router } = renderApp('/signup')
    await user.type(await screen.findByLabelText('Full name'), 'Grace Hopper')
    await user.type(screen.getByLabelText('Email'), 'grace@example.org')
    await user.type(screen.getByLabelText('Password'), 'compiler42')
    await user.click(screen.getByRole('button', { name: 'Create account' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/'))
    expect(await screen.findByRole('heading', { name: /Grace/ })).toBeInTheDocument()
    expect(fake.db.profiles.some((p) => p.full_name === 'Grace Hopper')).toBe(true)
  })

  it('explains duplicate accounts clearly', async () => {
    fake.addUser('grace@example.org', 'compiler42')
    const { user } = renderApp('/signup')
    await user.type(await screen.findByLabelText('Full name'), 'Grace')
    await user.type(screen.getByLabelText('Email'), 'grace@example.org')
    await user.type(screen.getByLabelText('Password'), 'compiler42')
    await user.click(screen.getByRole('button', { name: 'Create account' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('already exists')
  })

  it('detects duplicates when email confirmation obfuscates them', async () => {
    fake.setRequireEmailConfirmation(true)
    fake.addUser('grace@example.org', 'compiler42')
    const { user } = renderApp('/signup')
    await user.type(await screen.findByLabelText('Full name'), 'Grace')
    await user.type(screen.getByLabelText('Email'), 'grace@example.org')
    await user.type(screen.getByLabelText('Password'), 'compiler42')
    await user.click(screen.getByRole('button', { name: 'Create account' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('already exists')
  })

  it('asks the user to confirm their email when required', async () => {
    fake.setRequireEmailConfirmation(true)
    const { user } = renderApp('/signup')
    await user.type(await screen.findByLabelText('Full name'), 'Grace')
    await user.type(screen.getByLabelText('Email'), 'new@example.org')
    await user.type(screen.getByLabelText('Password'), 'compiler42')
    await user.click(screen.getByRole('button', { name: 'Create account' }))
    expect(await screen.findByRole('heading', { name: 'Check your inbox' })).toBeInTheDocument()
  })
})

describe('logout', () => {
  it('signs out from the account menu and returns to login', async () => {
    const ada = fake.addUser('ada@example.org', 'analytical1', 'Ada Lovelace')
    fake.restoreSession(ada)
    const { user, router } = renderApp('/')
    await user.click(await screen.findByRole('button', { name: 'Open account menu' }))
    await user.click(await screen.findByRole('menuitem', { name: /Sign out/ }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/login'))
    expect(fake.session).toBeNull()
  })

  it('signs out from the sidebar', async () => {
    const ada = fake.addUser('ada@example.org', 'analytical1', 'Ada Lovelace')
    fake.restoreSession(ada)
    const { user, router } = renderApp('/')
    const sidebar = await screen.findByRole('complementary')
    await user.click(within(sidebar).getByRole('button', { name: 'Sign out' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/login'))
    expect(fake.session).toBeNull()
  })
})
