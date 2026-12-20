/** Login through Supabase. Stays unused when the backend has no Supabase keys. */
let client = null

/** Sets the client up once; later calls reuse it. */
export async function setUpAuth({ supabase_url, supabase_key }) {
  if (!client) {
    const { createClient } = await import('@supabase/supabase-js')
    client ??= createClient(supabase_url, supabase_key)
  }
  return client.auth
}

/** The current user's token, refreshed if it has expired, or null without login. */
export async function getToken() {
  if (!client) return null
  const { data } = await client.auth.getSession()
  return data.session?.access_token ?? null
}

const MESSAGES = {
  invalid_credentials: 'Email or password is wrong.',
  email_not_confirmed: 'Open the link we emailed you first, then log in.',
  user_already_exists: 'This email already has an account. Log in instead.',
  email_exists: 'This email already has an account. Log in instead.',
  weak_password: 'Choose a stronger password.',
  over_email_send_rate_limit: 'Too many emails were sent. Please try again in an hour.',
  over_request_rate_limit: 'Too many attempts. Please wait a minute and try again.',
  signup_disabled: 'New accounts are turned off.',
}

const explain = (error) =>
  new Error(
    error.name === 'AuthRetryableFetchError'
      ? 'Could not reach the login server. Check your internet and try again.'
      : (MESSAGES[error.code] ?? error.message)
  )

export async function logIn(email, password) {
  const { error } = await client.auth.signInWithPassword({ email, password })
  if (error) throw explain(error)
}

/** Returns true if the user is in, or false if they must confirm their email first. */
export async function signUp(email, password) {
  const { data, error } = await client.auth.signUp({
    email,
    password,
    options: { emailRedirectTo: window.location.origin },
  })
  if (error) throw explain(error)
  // Supabase hides that an email is taken by returning a user with no identities.
  if (data.user?.identities?.length === 0) throw explain({ code: 'user_already_exists' })
  return Boolean(data.session)
}

/** Logs out on this device only, and works even without internet. */
export const logOut = () => client.auth.signOut({ scope: 'local' })
