import { zodResolver } from '@hookform/resolvers/zod'
import * as React from 'react'
import { useForm } from 'react-hook-form'
import { Link, useLocation } from 'react-router'
import { Button } from '@/components/ui/button'
import { FormField } from '@/components/ui/form-field'
import { Input } from '@/components/ui/input'
import { PasswordInput } from '@/components/ui/password-input'
import { getAuthErrorMessage } from '@/lib/errors'
import { supabase } from '@/lib/supabase'
import { type LoginValues, loginSchema } from '@/lib/validation'
import { AuthLayout, FormAlert } from './auth-layout'

export function LoginPage() {
  const location = useLocation()
  const notice = (location.state as { notice?: string } | null)?.notice
  const [formError, setFormError] = React.useState<string | null>(null)

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({ resolver: zodResolver(loginSchema), defaultValues: { email: '', password: '' } })

  const onSubmit = handleSubmit(async ({ email, password }) => {
    setFormError(null)
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) {
      setFormError(getAuthErrorMessage(error))
      return
    }
    // PublicOnlyRoute redirects to the dashboard (or the originally requested page).
  })

  return (
    <AuthLayout
      title="Welcome back"
      description="Sign in to pick up where you left off."
      footer={
        <>
          New to TaskFlow?{' '}
          <Link to="/signup" state={location.state} className="font-medium text-primary hover:underline">
            Create an account
          </Link>
        </>
      }
    >
      <form onSubmit={onSubmit} noValidate className="grid gap-5" aria-label="Sign in">
        {notice && <FormAlert tone="success">{notice}</FormAlert>}
        {formError && <FormAlert tone="error">{formError}</FormAlert>}

        <FormField id="email" label="Email" error={errors.email?.message}>
          {(aria) => <Input {...aria} {...register('email')} type="email" autoComplete="email" inputMode="email" placeholder="you@example.com" autoFocus />}
        </FormField>

        <FormField
          id="password"
          label="Password"
          error={errors.password?.message}
          labelAside={
            <Link to="/forgot-password" className="text-[13px] font-medium text-primary hover:underline">
              Forgot password?
            </Link>
          }
        >
          {(aria) => <PasswordInput {...aria} {...register('password')} autoComplete="current-password" placeholder="Your password" />}
        </FormField>

        <Button type="submit" size="lg" loading={isSubmitting} className="mt-1 w-full">
          {isSubmitting ? 'Signing in…' : 'Sign in'}
        </Button>
      </form>
    </AuthLayout>
  )
}
