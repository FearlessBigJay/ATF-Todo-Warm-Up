import { describe, expect, it } from 'vitest'
import { listNameSchema, loginSchema, newPasswordSchema, signupSchema, taskTitleSchema } from './validation'

describe('loginSchema', () => {
  it('requires email and password', () => {
    const r = loginSchema.safeParse({ email: '', password: '' })
    expect(r.success).toBe(false)
    const messages = r.error!.issues.map((i) => i.message)
    expect(messages).toContain('Email is required.')
    expect(messages).toContain('Password is required.')
  })

  it('rejects malformed emails', () => {
    const r = loginSchema.safeParse({ email: 'not-an-email', password: 'x' })
    expect(r.success).toBe(false)
    expect(r.error!.issues[0].message).toBe('Enter a valid email address.')
  })

  it('trims the email', () => {
    const r = loginSchema.safeParse({ email: '  ada@example.org ', password: 'secret' })
    expect(r.success && r.data.email).toBe('ada@example.org')
  })
})

describe('signupSchema', () => {
  const base = { fullName: 'Ada Lovelace', email: 'ada@example.org', password: 'analytical1' }

  it('accepts valid input and normalises the name', () => {
    const r = signupSchema.safeParse({ ...base, fullName: '  Ada   Lovelace ' })
    expect(r.success && r.data.fullName).toBe('Ada Lovelace')
  })

  it.each([
    ['short1', 'at least 8 characters'],
    ['abcdefghij', 'contain a number'],
    ['1234567890', 'contain a letter'],
  ])('rejects weak password %s', (password, msg) => {
    const r = signupSchema.safeParse({ ...base, password })
    expect(r.success).toBe(false)
    expect(r.error!.issues.map((i) => i.message).join(' ')).toContain(msg)
  })

  it('requires a name', () => {
    const r = signupSchema.safeParse({ ...base, fullName: '   ' })
    expect(r.success).toBe(false)
  })
})

describe('newPasswordSchema', () => {
  it('requires matching confirmation', () => {
    const r = newPasswordSchema.safeParse({ password: 'abcdefg1', confirmPassword: 'abcdefg2' })
    expect(r.success).toBe(false)
    expect(r.error!.issues[0].path).toEqual(['confirmPassword'])
  })
})

describe('listNameSchema', () => {
  it('rejects empty and whitespace-only names', () => {
    expect(listNameSchema.safeParse('').success).toBe(false)
    expect(listNameSchema.safeParse('    ').success).toBe(false)
  })
  it('trims and collapses whitespace', () => {
    expect(listNameSchema.parse('  Work   &  Projects ')).toBe('Work & Projects')
  })
  it('enforces a 60 character maximum', () => {
    expect(listNameSchema.safeParse('x'.repeat(60)).success).toBe(true)
    expect(listNameSchema.safeParse('x'.repeat(61)).success).toBe(false)
  })
})

describe('taskTitleSchema', () => {
  it('rejects empty tasks', () => {
    expect(taskTitleSchema.safeParse(' \n\t ').success).toBe(false)
  })
  it('trims surrounding whitespace', () => {
    expect(taskTitleSchema.parse('  Write tests  ')).toBe('Write tests')
  })
  it('enforces a 500 character maximum', () => {
    expect(taskTitleSchema.safeParse('a'.repeat(501)).success).toBe(false)
  })
})
