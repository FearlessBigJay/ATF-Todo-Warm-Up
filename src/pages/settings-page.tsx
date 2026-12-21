import { zodResolver } from '@hookform/resolvers/zod'
import { LogOut, Monitor, Moon, Sun } from 'lucide-react'
import * as React from 'react'
import { useForm } from 'react-hook-form'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'
import { Avatar } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { FormField } from '@/components/ui/form-field'
import { Input } from '@/components/ui/input'
import { PasswordInput } from '@/components/ui/password-input'
import { Skeleton } from '@/components/ui/skeleton'
import { useDisplayName, useProfile, useUpdateProfile } from '@/features/profile/api'
import { usePageTitle } from '@/hooks/use-page-title'
import { getAuthErrorMessage, getErrorMessage } from '@/lib/errors'
import { supabase } from '@/lib/supabase'
import { cn } from '@/lib/utils'
import {
  FULL_NAME_MAX,
  type NewPasswordValues,
  newPasswordSchema,
  type ProfileInput,
  type ProfileValues,
  profileSchema,
} from '@/lib/validation'
import { useAuth } from '@/providers/auth-provider'
import { type Theme, useTheme } from '@/providers/theme-provider'

export function SettingsPage() {
  usePageTitle('Settings')
  return (
    <div className="grid gap-8 animate-fade-in">
      <header className="grid gap-1">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-[28px]">Settings</h1>
        <p className="text-[15px] text-muted-foreground">Manage your profile, appearance and account security.</p>
      </header>
      <div className="grid gap-5">
        <ProfileSection />
        <AppearanceSection />
        <PasswordSection />
        <AccountSection />
      </div>
    </div>
  )
}

function SettingsCard({ title, description, children }: { title: string; description: string; children: React.ReactNode }) {
  const id = React.useId()
  return (
    <section aria-labelledby={id} className="grid gap-5 rounded-2xl border bg-card p-5 shadow-xs sm:p-6 md:grid-cols-[minmax(0,14rem)_minmax(0,1fr)] md:gap-8">
      <div className="grid content-start gap-1">
        <h2 id={id} className="text-[15px] font-semibold tracking-tight">
          {title}
        </h2>
        <p className="text-[13px] leading-relaxed text-muted-foreground">{description}</p>
      </div>
      <div className="min-w-0">{children}</div>
    </section>
  )
}

function ProfileSection() {
  const { user } = useAuth()
  const { data: profile, isPending } = useProfile()
  const displayName = useDisplayName()
  const updateProfile = useUpdateProfile()
  const form = useForm<ProfileInput, unknown, ProfileValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: { fullName: '' },
  })

  React.useEffect(() => {
    if (profile !== undefined) form.reset({ fullName: profile?.full_name ?? '' })
  }, [profile, form])

  const onSubmit = form.handleSubmit(async ({ fullName }) => {
    try {
      await updateProfile.mutateAsync(fullName)
      toast.success('Profile updated')
    } catch (e) {
      toast.error(getErrorMessage(e, 'We couldn’t update your profile.'))
    }
  })

  return (
    <SettingsCard title="Profile" description="How you appear in TaskFlow.">
      {isPending ? (
        <div className="grid gap-4">
          <Skeleton className="size-12 rounded-full" />
          <Skeleton className="h-10" />
          <Skeleton className="h-10" />
        </div>
      ) : (
        <form onSubmit={onSubmit} noValidate className="grid gap-5">
          <div className="flex items-center gap-3">
            <Avatar name={displayName} className="size-12 text-base" />
            <div className="min-w-0">
              <p className="truncate font-medium">{displayName}</p>
              <p className="truncate text-sm text-muted-foreground">
                Member since {new Date(profile?.created_at ?? user?.created_at ?? '').toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}
              </p>
            </div>
          </div>
          <FormField id="fullName" label="Full name" error={form.formState.errors.fullName?.message}>
            {(aria) => <Input {...aria} {...form.register('fullName')} autoComplete="name" maxLength={FULL_NAME_MAX + 20} />}
          </FormField>
          <FormField id="email" label="Email address" hint="Your email is used to sign in and can’t be changed here.">
            {(aria) => <Input {...aria} value={user?.email ?? ''} readOnly disabled type="email" />}
          </FormField>
          <div>
            <Button type="submit" loading={updateProfile.isPending} disabled={!form.formState.isDirty}>
              Save changes
            </Button>
          </div>
        </form>
      )}
    </SettingsCard>
  )
}

const THEMES: { value: Theme; label: string; icon: typeof Sun }[] = [
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
  { value: 'system', label: 'System', icon: Monitor },
]

function AppearanceSection() {
  const { theme, setTheme } = useTheme()
  return (
    <SettingsCard title="Appearance" description="Choose a theme. “System” follows your device setting.">
      <div role="radiogroup" aria-label="Theme" className="grid grid-cols-3 gap-2 sm:max-w-sm">
        {THEMES.map(({ value, label, icon: Icon }) => {
          const active = theme === value
          return (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => setTheme(value)}
              className={cn(
                'flex flex-col items-center gap-2 rounded-xl border px-3 py-3.5 text-[13px] font-medium transition-[border-color,background-color,box-shadow] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                active ? 'border-primary bg-accent text-accent-foreground ring-1 ring-primary' : 'text-muted-foreground hover:bg-muted hover:text-foreground',
              )}
            >
              <Icon className="size-5" aria-hidden="true" />
              {label}
            </button>
          )
        })}
      </div>
    </SettingsCard>
  )
}

function PasswordSection() {
  const { user } = useAuth()
  const [sending, setSending] = React.useState(false)
  const form = useForm<NewPasswordValues>({
    resolver: zodResolver(newPasswordSchema),
    defaultValues: { password: '', confirmPassword: '' },
  })

  const onSubmit = form.handleSubmit(async ({ password }) => {
    const { error } = await supabase.auth.updateUser({ password })
    if (error) {
      toast.error(getAuthErrorMessage(error))
      return
    }
    form.reset()
    toast.success('Password changed')
  })

  const sendResetEmail = async () => {
    if (!user?.email) return
    setSending(true)
    const { error } = await supabase.auth.resetPasswordForEmail(user.email, {
      redirectTo: `${window.location.origin}/reset-password`,
    })
    setSending(false)
    if (error) toast.error(getAuthErrorMessage(error))
    else toast.success(`Reset link sent to ${user.email}`)
  }

  return (
    <SettingsCard title="Password" description="Change your password. You’ll stay signed in on this device.">
      <form onSubmit={onSubmit} noValidate className="grid gap-5">
        <FormField id="new-password" label="New password" error={form.formState.errors.password?.message} hint="At least 8 characters, with a letter and a number.">
          {(aria) => <PasswordInput {...aria} {...form.register('password')} autoComplete="new-password" />}
        </FormField>
        <FormField id="confirm-password" label="Confirm new password" error={form.formState.errors.confirmPassword?.message}>
          {(aria) => <PasswordInput {...aria} {...form.register('confirmPassword')} autoComplete="new-password" />}
        </FormField>
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" loading={form.formState.isSubmitting}>
            Update password
          </Button>
          <Button type="button" variant="link" className="h-auto px-0" onClick={sendResetEmail} disabled={sending}>
            {sending ? 'Sending…' : 'Email me a reset link instead'}
          </Button>
        </div>
      </form>
    </SettingsCard>
  )
}

function AccountSection() {
  const { signOut } = useAuth()
  const navigate = useNavigate()
  const [pending, setPending] = React.useState(false)
  return (
    <SettingsCard title="Session" description="Sign out of TaskFlow on this device.">
      <Button
        variant="outline"
        loading={pending}
        onClick={async () => {
          setPending(true)
          await signOut()
          toast.success('You’ve been signed out')
          navigate('/login', { replace: true })
        }}
      >
        {!pending && <LogOut />} Sign out
      </Button>
    </SettingsCard>
  )
}
