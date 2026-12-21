import { describe, expect, it } from 'vitest'
import { dueStatus, formatDueDate, greeting, todayISO } from './dates'
import { getAuthErrorMessage, getErrorMessage, isAuthExpiredError } from './errors'
import { escapeLike, initials, normalizeText, pluralize } from './utils'

const NOW = new Date(2026, 11, 21, 10, 0, 0) // 21 Dec 2026, 10:00 local

describe('dates', () => {
  it('formats todayISO in local time', () => expect(todayISO(NOW)).toBe('2026-12-21'))
  it('classifies due dates', () => {
    expect(dueStatus('2026-12-20', NOW)).toBe('overdue')
    expect(dueStatus('2026-12-21', NOW)).toBe('today')
    expect(dueStatus('2026-12-23', NOW)).toBe('soon')
    expect(dueStatus('2027-01-15', NOW)).toBe('later')
  })
  it('uses friendly relative labels', () => {
    expect(formatDueDate('2026-12-21', NOW)).toBe('Today')
    expect(formatDueDate('2026-12-22', NOW)).toBe('Tomorrow')
    expect(formatDueDate('2026-12-20', NOW)).toBe('Yesterday')
  })
  it('greets by time of day', () => {
    expect(greeting(NOW)).toBe('Good morning')
    expect(greeting(new Date(2026, 11, 21, 15))).toBe('Good afternoon')
    expect(greeting(new Date(2026, 11, 21, 21))).toBe('Good evening')
  })
})

describe('errors', () => {
  it('maps auth error codes to friendly messages', () => {
    expect(getAuthErrorMessage({ code: 'invalid_credentials' })).toMatch(/doesn’t match/)
    expect(getAuthErrorMessage({ code: 'user_already_exists' })).toMatch(/already exists/)
    expect(getAuthErrorMessage({ message: 'Invalid login credentials' })).toMatch(/doesn’t match/)
  })
  it('never leaks raw database messages', () => {
    const raw = { code: 'XX000', message: 'relation "public.tasks" internal failure at line 42' }
    expect(getErrorMessage(raw)).not.toContain('public.tasks')
    expect(getErrorMessage({ code: '42501', message: 'new row violates row-level security policy' })).toBe(
      'You don’t have permission to do that.',
    )
  })
  it('detects expired sessions', () => {
    expect(isAuthExpiredError({ code: 'PGRST301' })).toBe(true)
    expect(isAuthExpiredError({ message: 'JWT expired' })).toBe(true)
    expect(isAuthExpiredError({ code: '23514' })).toBe(false)
  })
})

describe('utils', () => {
  it('escapes LIKE wildcards', () => expect(escapeLike('50%_off\\')).toBe('50\\%\\_off\\\\'))
  it('normalises whitespace', () => expect(normalizeText('  a \n  b ')).toBe('a b'))
  it('pluralises', () => {
    expect(pluralize(1, 'task')).toBe('1 task')
    expect(pluralize(3, 'task')).toBe('3 tasks')
  })
  it('builds initials', () => {
    expect(initials('Ada Lovelace')).toBe('AL')
    expect(initials('grace.hopper@example.org')).toBe('GH')
  })
})
