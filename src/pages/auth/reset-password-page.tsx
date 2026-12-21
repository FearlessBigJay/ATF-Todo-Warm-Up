import { zodResolver } from '@hookform/resolvers/zod'
import * as React from 'react'
import { useForm } from 'react-hook-form'
import { Link, useNavigate } from 'react-router'
import { toast } from 'sonner'
import { FullPageLoader } from '@/components/full-page-loader'
import { Button } from '@/components/ui/button'
import { FormField } from '@/components/ui/form-field'
import { PasswordInput } from '@/components/ui/password-input'
import { getAuthErrorMessage } from '@/lib/errors'
import { supabase } from '@/lib/supabase'
import { type NewPasswordValues, newPasswordSchema } from '@/lib/validation'
import { useAuth } from '@/providers/auth-provider'
import { AuthLayout, FormAlert } from './auth-layout'

/** Landing page for the password-recovery email link (Supabase establishes a recovery session). */
export function ResetPasswordPage() {
  const { session, loading, clearPasswordRecovery } = useAuth()
  const navigate = useNavigate()
  const [formError, setFormError] = React.useState<string | null>(null)
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<NewPasswordValues>({ resolver: zodResolver(newPasswordSchema), defaultValues: { password: '', confirmPassword: '' } })

  if (loading) return <FullPageLoader />

  if (!session) {
    return (
      <AuthLayout title="Link expired" description="This password reset link is invalid or has expired.">
        <Button asChild size="lg" className="w-full">
          <Link to="/forgot-password">Request a new link</Link>
        </Button>
      </AuthLayout>
    )
  }

  const onSubmit = handleSubmit(async ({ password }) => {
    setFormError(null)
    const { error } = await supabase.auth.updateUser({ password })
    if (error) {
      setFormError(getAuthErrorMessage(error))
      return
    }
    clearPasswordRecovery()
    toast.success('Password updated')
    navigate('/', { replace: true })
  })

  return (
    <AuthLayout title="Choose a new password" description={`For ${session.user.email}`}>
      <form onSubmit={onSubmit} noValidate className="grid gap-5" aria-label="Set new password">
        {formError && <FormAlert tone="error">{formError}</FormAlert>}
        <FormField id="password" label="New password" error={errors.password?.message} hint="At least 8 characters, with a letter and a number.">
          {(aria) => <PasswordInput {...aria} {...register('password')} autoComplete="new-password" autoFocus />}
        </FormField>
        <FormField id="confirmPassword" label="Confirm new password" error={errors.confirmPassword?.message}>
          {(aria) => <PasswordInput {...aria} {...register('confirmPassword')} autoComplete="new-password" />}
        </FormField>
        <Button type="submit" size="lg" loading={isSubmitting} className="w-full">
          Update password
        </Button>
      </form>
    </AuthLayout>
  )
}
