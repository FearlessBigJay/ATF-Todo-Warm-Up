import { zodResolver } from '@hookform/resolvers/zod'
import { ArrowLeft } from 'lucide-react'
import * as React from 'react'
import { useForm } from 'react-hook-form'
import { Link } from 'react-router'
import { Button } from '@/components/ui/button'
import { FormField } from '@/components/ui/form-field'
import { Input } from '@/components/ui/input'
import { getAuthErrorMessage } from '@/lib/errors'
import { supabase } from '@/lib/supabase'
import { type ForgotPasswordValues, forgotPasswordSchema } from '@/lib/validation'
import { AuthLayout, FormAlert } from './auth-layout'

export function ForgotPasswordPage() {
  const [sentTo, setSentTo] = React.useState<string | null>(null)
  const [formError, setFormError] = React.useState<string | null>(null)
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotPasswordValues>({ resolver: zodResolver(forgotPasswordSchema), defaultValues: { email: '' } })

  const onSubmit = handleSubmit(async ({ email }) => {
    setFormError(null)
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    })
    if (error) {
      setFormError(getAuthErrorMessage(error))
      return
    }
    // Same message whether or not the account exists (prevents account enumeration).
    setSentTo(email)
  })

  return (
    <AuthLayout
      title="Reset your password"
      description="Enter the email you signed up with and we’ll send you a reset link."
      footer={
        <Link to="/login" className="inline-flex items-center gap-1.5 font-medium text-primary hover:underline">
          <ArrowLeft className="size-4" aria-hidden="true" /> Back to sign in
        </Link>
      }
    >
      {sentTo ? (
        <FormAlert tone="success">
          If an account exists for <strong className="font-semibold">{sentTo}</strong>, a password reset link is on its way. The link expires in one hour.
        </FormAlert>
      ) : (
        <form onSubmit={onSubmit} noValidate className="grid gap-5" aria-label="Reset password">
          {formError && <FormAlert tone="error">{formError}</FormAlert>}
          <FormField id="email" label="Email" error={errors.email?.message}>
            {(aria) => <Input {...aria} {...register('email')} type="email" autoComplete="email" inputMode="email" placeholder="you@example.com" autoFocus />}
          </FormField>
          <Button type="submit" size="lg" loading={isSubmitting} className="w-full">
            Send reset link
          </Button>
        </form>
      )}
    </AuthLayout>
  )
}
