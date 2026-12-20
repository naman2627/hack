import { useCallback, useEffect, useState } from 'react'
import App from '../App'
import { getConfig } from '../api'
import { logOut, setUpAuth } from '../auth'
import Login from './Login'

/**
 * Decides between the login page and the app. With no Supabase keys on the backend,
 * or no backend at all, the app opens without login.
 */
export default function Root() {
  const [config, setConfig] = useState(undefined)
  // undefined while the saved login is being read, null when logged out.
  const [user, setUser] = useState(undefined)

  const load = useCallback(() => getConfig().then(setConfig, () => setConfig(null)), [])

  useEffect(() => {
    load()
  }, [load])

  // Started without a backend: look again when the user comes back to the page.
  useEffect(() => {
    if (config !== null) return
    window.addEventListener('focus', load)
    return () => window.removeEventListener('focus', load)
  }, [config, load])

  const needsLogin = Boolean(config?.supabase_url)

  useEffect(() => {
    if (!needsLogin) return
    let subscription
    let cancelled = false
    setUpAuth(config).then((auth) => {
      if (cancelled) return
      const { data } = auth.onAuthStateChange((_, session) => setUser(session?.user ?? null))
      subscription = data.subscription
    })
    return () => {
      cancelled = true
      subscription?.unsubscribe()
    }
  }, [needsLogin, config])

  if (config === undefined || (needsLogin && user === undefined)) {
    return <div role="status" aria-label="Loading" className="min-h-screen" />
  }
  if (!needsLogin) return <App />
  if (user === null) return <Login />
  // The key gives each user a fresh app, so nothing carries over after a switch.
  return <App key={user.id} email={user.email} onLogOut={logOut} />
}
