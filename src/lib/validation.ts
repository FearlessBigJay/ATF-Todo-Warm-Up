import { z } from 'zod'
import { normalizeText } from './utils'

export const LIST_NAME_MAX = 60
export const TASK_TITLE_MAX = 500
export const FULL_NAME_MAX = 100
export const PASSWORD_MIN = 8

const email = z
  .string()
  .trim()
  .min(1, 'Email is required.')
  .pipe(z.email('Enter a valid email address.'))

export const passwordRules = [
  { id: 'length', label: `At least ${PASSWORD_MIN} characters`, test: (v: string) => v.length >= PASSWORD_MIN },
  { id: 'letter', label: 'Contains a letter', test: (v: string) => /[A-Za-z]/.test(v) },
  { id: 'number', label: 'Contains a number', test: (v: string) => /\d/.test(v) },
] as const

const newPassword = z
  .string()
  .min(1, 'Password is required.')
  .min(PASSWORD_MIN, `Password must be at least ${PASSWORD_MIN} characters.`)
  .max(72, 'Password must be 72 characters or fewer.')
  .regex(/[A-Za-z]/, 'Password must contain a letter.')
  .regex(/\d/, 'Password must contain a number.')

export const loginSchema = z.object({
  email,
  password: z.string().min(1, 'Password is required.'),
})
export type LoginValues = z.infer<typeof loginSchema>

export const signupSchema = z.object({
  fullName: z
    .string()
    .transform(normalizeText)
    .pipe(z.string().min(1, 'Your name is required.').max(FULL_NAME_MAX, `Name must be ${FULL_NAME_MAX} characters or fewer.`)),
  email,
  password: newPassword,
})
export type SignupInput = z.input<typeof signupSchema>
export type SignupValues = z.output<typeof signupSchema>

export const forgotPasswordSchema = z.object({ email })
export type ForgotPasswordValues = z.infer<typeof forgotPasswordSchema>

export const newPasswordSchema = z
  .object({
    password: newPassword,
    confirmPassword: z.string().min(1, 'Please confirm your password.'),
  })
  .refine((v) => v.password === v.confirmPassword, {
    message: 'Passwords don’t match.',
    path: ['confirmPassword'],
  })
export type NewPasswordValues = z.infer<typeof newPasswordSchema>

export const listNameSchema = z
  .string()
  .transform(normalizeText)
  .pipe(
    z
      .string()
      .min(1, 'List name can’t be empty.')
      .max(LIST_NAME_MAX, `List name must be ${LIST_NAME_MAX} characters or fewer.`),
  )

export const listFormSchema = z.object({ name: listNameSchema })
export type ListFormInput = z.input<typeof listFormSchema>
export type ListFormValues = z.output<typeof listFormSchema>

export const taskTitleSchema = z
  .string()
  .transform(normalizeText)
  .pipe(
    z
      .string()
      .min(1, 'Task can’t be empty.')
      .max(TASK_TITLE_MAX, `Task must be ${TASK_TITLE_MAX} characters or fewer.`),
  )

export const dueDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Enter a valid date.')
  .nullable()

export const profileSchema = z.object({
  fullName: z
    .string()
    .transform(normalizeText)
    .pipe(z.string().min(1, 'Your name is required.').max(FULL_NAME_MAX, `Name must be ${FULL_NAME_MAX} characters or fewer.`)),
})
export type ProfileInput = z.input<typeof profileSchema>
export type ProfileValues = z.output<typeof profileSchema>
