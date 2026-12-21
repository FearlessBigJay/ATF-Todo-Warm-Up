import { screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { installFakeSupabase } from './mock-supabase'
import { renderApp } from './render-app'

vi.mock('@/lib/supabase', async () => (await import('./mock-supabase')).supabaseModuleMock)

let fake: ReturnType<typeof installFakeSupabase>
let ada: { id: string }

beforeEach(() => {
  fake = installFakeSupabase()
  ada = fake.addUser('ada@example.org', 'analytical1', 'Ada Lovelace')
  fake.restoreSession(ada as never)
})

const openTasks = () => screen.getByRole('list', { name: 'Open tasks' })

describe('lists', () => {
  it('shows an empty state when the user has no lists', async () => {
    renderApp('/lists')
    expect(await screen.findByRole('heading', { name: 'No lists yet' })).toBeInTheDocument()
  })

  it('creates a list and navigates to it', async () => {
    const { user, router } = renderApp('/lists')
    await user.click(await screen.findByRole('button', { name: 'Create your first list' }))
    const dialog = await screen.findByRole('dialog')
    await user.type(within(dialog).getByLabelText('List name'), '  Work   & Projects ')
    await user.click(within(dialog).getByRole('button', { name: 'Create list' }))
    await waitFor(() => expect(router.state.location.pathname).toMatch(/^\/lists\/.+/))
    expect(await screen.findByRole('heading', { level: 1, name: 'Work & Projects' })).toBeInTheDocument()
    expect(fake.db.lists).toHaveLength(1)
    expect(fake.db.lists[0].name).toBe('Work & Projects')
    expect(fake.db.lists[0].user_id).toBe(ada.id)
  })

  it('rejects an empty list name', async () => {
    const { user } = renderApp('/lists')
    await user.click(await screen.findByRole('button', { name: 'Create your first list' }))
    const dialog = await screen.findByRole('dialog')
    await user.type(within(dialog).getByLabelText('List name'), '    ')
    await user.click(within(dialog).getByRole('button', { name: 'Create list' }))
    expect(await within(dialog).findByText('List name can’t be empty.')).toBeInTheDocument()
    expect(fake.db.lists).toHaveLength(0)
  })

  it('renames a list', async () => {
    const [list] = fake.seed(ada.id, [{ name: 'Personal' }])
    const { user } = renderApp(`/lists/${list.id}`)
    await user.click(await screen.findByRole('button', { name: 'Rename' }))
    const dialog = await screen.findByRole('dialog')
    const input = within(dialog).getByLabelText('List name')
    await user.clear(input)
    await user.type(input, 'Personal Goals')
    await user.click(within(dialog).getByRole('button', { name: 'Save name' }))
    expect(await screen.findByRole('heading', { level: 1, name: 'Personal Goals' })).toBeInTheDocument()
    expect(fake.db.lists[0].name).toBe('Personal Goals')
  })

  it('deletes a list (and its tasks) only after confirmation', async () => {
    const [list] = fake.seed(ada.id, [{ name: 'Old stuff', tasks: [{ title: 'one' }, { title: 'two', done: true }] }])
    const { user, router } = renderApp(`/lists/${list.id}`)
    await user.click(await screen.findByRole('button', { name: 'List options' }))
    await user.click(await screen.findByRole('menuitem', { name: /Delete list/ }))
    const dialog = await screen.findByRole('alertdialog')
    expect(dialog).toHaveTextContent('2 tasks')

    // Cancelling keeps everything.
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
    expect(fake.db.lists).toHaveLength(1)

    await user.click(screen.getByRole('button', { name: 'List options' }))
    await user.click(await screen.findByRole('menuitem', { name: /Delete list/ }))
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Delete list' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/lists'))
    expect(fake.db.lists).toHaveLength(0)
    expect(fake.db.tasks).toHaveLength(0)
  })

  it('shows per-list open task counts in the sidebar', async () => {
    fake.seed(ada.id, [{ name: 'Work', tasks: [{ title: 'a' }, { title: 'b' }, { title: 'c', done: true }] }])
    renderApp('/')
    const sidebar = await screen.findByRole('complementary')
    expect(await within(sidebar).findByLabelText('2 open')).toBeInTheDocument()
  })

  it('only shows the signed-in user’s lists', async () => {
    const bob = fake.addUser('bob@example.org', 'builder123', 'Bob')
    fake.seed(bob.id, [{ name: 'Bob secret list' }])
    fake.seed(ada.id, [{ name: 'Ada list' }])
    renderApp('/lists')
    expect((await screen.findAllByRole('link', { name: 'Ada list' })).length).toBeGreaterThan(0)
    expect(screen.queryByText('Bob secret list')).not.toBeInTheDocument()
  })

  it('shows “not found” for another user’s list id', async () => {
    const bob = fake.addUser('bob@example.org', 'builder123', 'Bob')
    const [bobList] = fake.seed(bob.id, [{ name: 'Bob secret list', tasks: [{ title: 'secret' }] }])
    renderApp(`/lists/${bobList.id}`)
    expect(await screen.findByRole('heading', { name: 'List not found' })).toBeInTheDocument()
    expect(screen.queryByText('secret')).not.toBeInTheDocument()
  })
})

describe('tasks', () => {
  it('creates a task with Enter, trims it and updates counts', async () => {
    const [list] = fake.seed(ada.id, [{ name: 'Work' }])
    const { user } = renderApp(`/lists/${list.id}`)
    const input = await screen.findByLabelText('New task description')
    await user.type(input, '   Write the README   {Enter}')
    expect(await screen.findByText('Write the README')).toBeInTheDocument()
    expect(input).toHaveValue('')
    await waitFor(() => expect(fake.db.tasks).toHaveLength(1))
    expect(fake.db.tasks[0].title).toBe('Write the README')
    expect(screen.getByText('1 open')).toBeInTheDocument()
  })

  it('prevents empty tasks', async () => {
    const [list] = fake.seed(ada.id, [{ name: 'Work' }])
    const { user } = renderApp(`/lists/${list.id}`)
    await user.type(await screen.findByLabelText('New task description'), '   {Enter}')
    expect(await screen.findByText('Task can’t be empty.')).toBeInTheDocument()
    expect(fake.db.tasks).toHaveLength(0)
  })

  it('does not submit duplicates on rapid repeated Enter', async () => {
    const [list] = fake.seed(ada.id, [{ name: 'Work' }])
    const { user } = renderApp(`/lists/${list.id}`)
    await user.type(await screen.findByLabelText('New task description'), 'Only once{Enter}{Enter}{Enter}')
    await waitFor(() => expect(fake.db.tasks).toHaveLength(1))
  })

  it('completes and reopens a task, moving it between sections', async () => {
    const [list] = fake.seed(ada.id, [{ name: 'Work', tasks: [{ title: 'Review security' }, { title: 'Ship it' }] }])
    const { user } = renderApp(`/lists/${list.id}`)
    await user.click(await screen.findByRole('checkbox', { name: 'Mark “Review security” as done' }))
    const completed = await screen.findByRole('list', { name: 'Completed tasks' })
    expect(within(completed).getByText('Review security')).toBeInTheDocument()
    expect(screen.getByText('1 open')).toBeInTheDocument()
    await waitFor(() => expect(fake.db.tasks.find((t) => t.title === 'Review security')?.is_completed).toBe(true))

    await user.click(screen.getByRole('checkbox', { name: 'Mark “Review security” as not done' }))
    await waitFor(() => expect(within(openTasks()).getByText('Review security')).toBeInTheDocument())
    await waitFor(() => expect(fake.db.tasks.find((t) => t.title === 'Review security')?.is_completed).toBe(false))
    expect(screen.getByText('2 open')).toBeInTheDocument()
  })

  it('edits a task description; Escape cancels editing', async () => {
    const [list] = fake.seed(ada.id, [{ name: 'Work', tasks: [{ title: 'Draft docs' }] }])
    const { user } = renderApp(`/lists/${list.id}`)
    await user.click(await screen.findByRole('button', { name: 'Edit “Draft docs”' }))
    let input = screen.getByLabelText('Task description')
    await user.clear(input)
    await user.type(input, 'Abandoned edit{Escape}')
    expect(screen.queryByLabelText('Task description')).not.toBeInTheDocument()
    expect(screen.getByText('Draft docs')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Edit “Draft docs”' }))
    input = screen.getByLabelText('Task description')
    await user.clear(input)
    await user.type(input, 'Complete project documentation{Enter}')
    expect(await screen.findByText('Complete project documentation')).toBeInTheDocument()
    await waitFor(() => expect(fake.db.tasks[0].title).toBe('Complete project documentation'))
  })

  it('deletes a task', async () => {
    const [list] = fake.seed(ada.id, [{ name: 'Work', tasks: [{ title: 'Remove me' }, { title: 'Keep me' }] }])
    const { user } = renderApp(`/lists/${list.id}`)
    await user.click(await screen.findByRole('button', { name: 'Delete “Remove me”' }))
    await waitFor(() => expect(screen.queryByText('Remove me')).not.toBeInTheDocument())
    await waitFor(() => expect(fake.db.tasks.map((t) => t.title)).toEqual(['Keep me']))
  })

  it('filters All / Open / Done', async () => {
    const [list] = fake.seed(ada.id, [
      { name: 'Work', tasks: [{ title: 'Open one' }, { title: 'Done one', done: true }, { title: 'Open two' }] },
    ])
    const { user } = renderApp(`/lists/${list.id}`)
    await screen.findByText('Open one')
    const filters = screen.getByRole('group', { name: 'Filter tasks' })

    await user.click(within(filters).getByRole('button', { name: /Open/ }))
    expect(screen.queryByText('Done one')).not.toBeInTheDocument()
    expect(screen.getByText('Open two')).toBeInTheDocument()

    await user.click(within(filters).getByRole('button', { name: /Done/ }))
    expect(screen.getByText('Done one')).toBeInTheDocument()
    expect(screen.queryByText('Open one')).not.toBeInTheDocument()

    await user.click(within(filters).getByRole('button', { name: /All/ }))
    expect(screen.getByText('Open one')).toBeInTheDocument()
    expect(screen.getByText('Done one')).toBeInTheDocument()
  })

  it('clears completed tasks', async () => {
    const [list] = fake.seed(ada.id, [{ name: 'Work', tasks: [{ title: 'Keep' }, { title: 'Gone', done: true }] }])
    const { user } = renderApp(`/lists/${list.id}`)
    await user.click(await screen.findByRole('button', { name: /Clear completed/ }))
    await waitFor(() => expect(screen.queryByText('Gone')).not.toBeInTheDocument())
    await waitFor(() => expect(fake.db.tasks.map((t) => t.title)).toEqual(['Keep']))
  })

  it('rolls back and reports an error when saving fails', async () => {
    const [list] = fake.seed(ada.id, [{ name: 'Work', tasks: [{ title: 'Flaky' }] }])
    const { user } = renderApp(`/lists/${list.id}`)
    await screen.findByText('Flaky')
    fake.failNext({ table: 'tasks', op: 'update', error: { message: 'Failed to fetch' } })
    await user.click(screen.getByRole('checkbox', { name: 'Mark “Flaky” as done' }))
    expect(await screen.findByText(/offline|wasn’t saved|couldn’t/i)).toBeInTheDocument()
    await waitFor(() => expect(within(openTasks()).getByText('Flaky')).toBeInTheDocument())
    expect(fake.db.tasks[0].is_completed).toBe(false)
  })
})

describe('dashboard', () => {
  it('shows real statistics computed from the database', async () => {
    fake.seed(ada.id, [
      { name: 'Work', tasks: [{ title: 'a' }, { title: 'b', done: true }] },
      { name: 'Home', tasks: [{ title: 'c' }, { title: 'd', done: true }, { title: 'e', done: true }] },
    ])
    renderApp('/')
    const stats = await screen.findByRole('region', { name: 'Overview statistics' })
    await waitFor(() => expect(within(stats).getByText('60%')).toBeInTheDocument())
    expect(within(stats).getByText('Lists').parentElement?.parentElement).toHaveTextContent('2')
    expect(within(stats).getByText('Open tasks').parentElement?.parentElement).toHaveTextContent('2')
    expect(within(stats).getByText('Completed').parentElement?.parentElement).toHaveTextContent('3')
  })
})

describe('search', () => {
  it('finds tasks across lists by description', async () => {
    fake.seed(ada.id, [
      { name: 'Work', tasks: [{ title: 'Review the application security' }, { title: 'Prepare slides' }] },
      { name: 'Home', tasks: [{ title: 'Security deposit for flat' }] },
    ])
    renderApp('/search?q=security')
    const results = await screen.findByRole('list', { name: 'Search results' })
    await waitFor(() => expect(within(results).getAllByRole('listitem')).toHaveLength(2))
    expect(within(results).queryByText('Prepare slides')).not.toBeInTheDocument()
  })
})
