import { zodResolver } from '@hookform/resolvers/zod'
import { Check, MailCheck } from 'lucide-react'
import * as React from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { Link, useLocation } from 'react-router'
import { Button } from '@/components/ui/button'
import { FormField } from '@/components/ui/form-field'
import { Input } from '@/components/ui/input'
import { PasswordInput } from '@/components/ui/password-input'
import { getAuthErrorMessage } from '@/lib/errors'
import { supabase } from '@/lib/supabase'
import { cn } from '@/lib/utils'
import { passwordRules, type SignupInput, type SignupValues, signupSchema } from '@/lib/validation'
import { AuthLayout, FormAlert } from './auth-layout'

export function SignupPage() {
  const location = useLocation()
  const [formError, setFormError] = React.useState<string | null>(null)
  const [confirmEmail, setConfirmEmail] = React.useState<string | null>(null)

  const {
    register,
    handleSubmit,
    control,
    formState: { errors, isSubmitting },
  } = useForm<SignupInput, unknown, SignupValues>({
    resolver: zodResolver(signupSchema),
    defaultValues: { fullName: '', email: '', password: '' },
  })
  const password = useWatch({ control, name: 'password' }) ?? ''

  const onSubmit = handleSubmit(async ({ fullName, email, password }) => {
    setFormError(null)
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: { full_name: fullName },
        emailRedirectTo: `${window.location.origin}/`,
      },
    })
    if (error) {
      setFormError(getAuthErrorMessage(error))
      return
    }
    // When email confirmation is enabled and the address is already registered,
    // Supabase returns a user with no identities (to avoid account enumeration).
    if (data.user && data.user.identities?.length === 0) {
      setFormError(getAuthErrorMessage({ code: 'user_already_exists' }))
      return
    }
    if (!data.session) {
      // Email confirmation required by the project's auth settings.
      setConfirmEmail(email)
    }
    // With a session, PublicOnlyRoute redirects to the dashboard automatically.
  })

  if (confirmEmail) {
    return (
      <AuthLayout title="Check your inbox" description={<>We sent a confirmation link to <strong className="font-medium text-foreground">{confirmEmail}</strong>.</>}>
        <div className="grid gap-5">
          <div className="grid size-12 place-items-center rounded-2xl bg-accent text-accent-foreground">
            <MailCheck className="size-6" aria-hidden="true" />
          </div>
          <p className="text-[15px] leading-relaxed text-muted-foreground">
            Click the link in that email to activate your account, then sign in. If you don’t see it within a few minutes, check your spam folder.
          </p>
          <Button asChild size="lg" className="w-full">
            <Link to="/login">Go to sign in</Link>
          </Button>
        </div>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout
      title="Create your account"
      description="Start organising your day in under a minute."
      footer={
        <>
          Already have an account?{' '}
          <Link to="/login" state={location.state} className="font-medium text-primary hover:underline">
            Sign in
          </Link>
        </>
      }
    >
      <form onSubmit={onSubmit} noValidate className="grid gap-5" aria-label="Create account">
        {formError && (
          <FormAlert tone="error">
            {formError}
            {formError.includes('already exists') && (
              <>
                {' '}
                <Link to="/login" className="font-medium underline">
                  Sign in
                </Link>
              </>
            )}
          </FormAlert>
        )}

        <FormField id="fullName" label="Full name" error={errors.fullName?.message}>
          {(aria) => <Input {...aria} {...register('fullName')} autoComplete="name" placeholder="Ada Lovelace" autoFocus />}
        </FormField>

        <FormField id="email" label="Email" error={errors.email?.message}>
          {(aria) => <Input {...aria} {...register('email')} type="email" autoComplete="email" inputMode="email" placeholder="you@example.com" />}
        </FormField>

        <FormField
          id="password"
          label="Password"
          error={errors.password?.message}
          hint={
            <ul className="mt-0.5 grid gap-1" aria-label="Password requirements">
              {passwordRules.map((rule) => {
                const ok = rule.test(password)
                return (
                  <li key={rule.id} className={cn('flex items-center gap-1.5 transition-colors', ok && 'text-success')}>
                    <Check className={cn('size-3.5', ok ? 'opacity-100' : 'opacity-30')} aria-hidden="true" />
                    {rule.label}
                    <span className="sr-only">{ok ? '(met)' : '(not met)'}</span>
                  </li>
                )
              })}
            </ul>
          }
        >
          {(aria) => <PasswordInput {...aria} {...register('password')} autoComplete="new-password" placeholder="Create a password" />}
        </FormField>

        <Button type="submit" size="lg" loading={isSubmitting} className="mt-1 w-full">
          {isSubmitting ? 'Creating account…' : 'Create account'}
        </Button>
      </form>
    </AuthLayout>
  )
}
