/**
 * Maps Supabase/Auth/PostgREST/network errors to short, human-friendly
 * messages. Raw database errors are never shown to users.
 */

type MaybeError = {
  message?: string
  code?: string
  status?: number
  name?: string
}

export function isNetworkError(error: unknown) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true
  const e = error as MaybeError | undefined
  const msg = e?.message?.toLowerCase() ?? ''
  return (
    e?.name === 'AuthRetryableFetchError' ||
    msg.includes('failed to fetch') ||
    msg.includes('networkerror') ||
    msg.includes('network request failed') ||
    msg.includes('load failed')
  )
}

export function isAuthExpiredError(error: unknown) {
  const e = error as MaybeError | undefined
  if (!e) return false
  const msg = e.message?.toLowerCase() ?? ''
  return (
    e.code === 'PGRST301' ||
    e.code === 'PGRST303' ||
    e.status === 401 ||
    msg.includes('jwt expired') ||
    msg.includes('invalid jwt') ||
    msg.includes('refresh token not found') ||
    msg.includes('invalid refresh token')
  )
}

const AUTH_MESSAGES: Record<string, string> = {
  invalid_credentials: 'That email and password combination doesn’t match our records.',
  user_already_exists: 'An account with this email already exists. Try signing in instead.',
  email_exists: 'An account with this email already exists. Try signing in instead.',
  email_not_confirmed: 'Please confirm your email address first — check your inbox for the link.',
  weak_password: 'That password is too weak. Use at least 8 characters with letters and numbers.',
  over_email_send_rate_limit: 'Too many emails sent recently. Please wait a few minutes and try again.',
  over_request_rate_limit: 'Too many attempts. Please wait a moment and try again.',
  same_password: 'Your new password must be different from your current password.',
  signup_disabled: 'New sign-ups are currently disabled.',
  email_address_invalid: 'Please enter a valid email address.',
  session_not_found: 'Your session has expired. Please sign in again.',
  user_not_found: 'We couldn’t find an account with that email.',
}

export function getAuthErrorMessage(error: unknown): string {
  if (isNetworkError(error)) return 'You appear to be offline. Check your connection and try again.'
  const e = error as MaybeError | undefined
  if (e?.code && AUTH_MESSAGES[e.code]) return AUTH_MESSAGES[e.code]
  const msg = e?.message?.toLowerCase() ?? ''
  if (msg.includes('invalid login credentials')) return AUTH_MESSAGES.invalid_credentials
  if (msg.includes('already registered')) return AUTH_MESSAGES.user_already_exists
  if (msg.includes('email not confirmed')) return AUTH_MESSAGES.email_not_confirmed
  if (msg.includes('rate limit')) return AUTH_MESSAGES.over_request_rate_limit
  if (msg.includes('password')) return 'That password doesn’t meet the requirements.'
  return 'Something went wrong. Please try again.'
}

export function getErrorMessage(error: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (isNetworkError(error)) return 'You appear to be offline. Your change wasn’t saved.'
  if (isAuthExpiredError(error)) return 'Your session has expired. Please sign in again.'
  const e = error as MaybeError | undefined
  switch (e?.code) {
    case '42501': // insufficient_privilege / RLS violation
      return 'You don’t have permission to do that.'
    case '23514': // check_violation
      return 'That value isn’t valid. Please check your input.'
    case '23503': // foreign_key_violation
      return 'That item no longer exists. Refresh and try again.'
    case 'PGRST116': // no rows
    case 'P0002':
      return 'We couldn’t find that item. It may have been deleted.'
  }
  return fallback
}
