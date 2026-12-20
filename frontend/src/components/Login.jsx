import { useState } from 'react'
import { AlertCircle, Eye, EyeOff, LoaderCircle, MailCheck } from 'lucide-react'
import { logIn, signUp } from '../auth'
import Waves from './Waves'

const FIELD =
  'h-12 w-full rounded-2xl border border-line bg-canvas px-4 text-base placeholder:text-muted'

export default function Login() {
  const [isNew, setIsNew] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [visible, setVisible] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [sentTo, setSentTo] = useState('')

  async function submit(event) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      if (!isNew) await logIn(email.trim(), password)
      else if (!(await signUp(email.trim(), password))) setSentTo(email.trim())
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  function switchTo(next) {
    setIsNew(next)
    setError('')
    setSentTo('')
  }

  return (
    <main className="relative flex min-h-dvh flex-col items-center justify-center overflow-hidden px-4 py-10">
      <Waves className="absolute inset-x-0 top-1/2 h-72 w-full -translate-y-1/2 opacity-50" />

      <div className="relative mb-8 flex animate-rise items-center gap-3">
        <img src="/favicon.svg" alt="" className="h-10 w-10" />
        <p className="font-display text-2xl font-bold leading-none tracking-tight">VoiceCRM</p>
      </div>

      <section className="card relative w-full max-w-sm animate-rise p-6 shadow-2xl [animation-delay:80ms] sm:p-8">
        {sentTo ? (
          <div role="status" className="text-center">
            <MailCheck size={40} strokeWidth={1.5} className="mx-auto animate-pop text-accent" />
            <h1 className="mt-4 text-2xl font-bold tracking-tight">Check your email</h1>
            <p className="mt-2 text-muted">
              Open the link we sent to <span className="break-words text-ink">{sentTo}</span>, then log in.
            </p>
            <button type="button" onClick={() => switchTo(false)} className="btn-quiet mt-6 w-full">
              Back to Log In
            </button>
          </div>
        ) : (
          <>
            <h1 className="text-2xl font-bold tracking-tight">
              {isNew ? 'Create your account' : 'Welcome back'}
            </h1>
            <p className="mt-1 text-muted">
              {isNew ? 'Your visits stay saved to your account.' : 'Log in to see your saved visits.'}
            </p>

            <form onSubmit={submit} className="mt-6 space-y-4">
              <div>
                <label htmlFor="email" className="section-title mb-1.5 block">
                  Email
                </label>
                <input
                  id="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className={FIELD}
                />
              </div>
              <div>
                <label htmlFor="password" className="section-title mb-1.5 block">
                  Password
                </label>
                <div className="relative">
                  <input
                    id="password"
                    type={visible ? 'text' : 'password'}
                    autoComplete={isNew ? 'new-password' : 'current-password'}
                    required
                    minLength={isNew ? 6 : undefined}
                    placeholder={isNew ? 'At least 6 characters' : undefined}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className={`${FIELD} pr-12`}
                  />
                  <button
                    type="button"
                    onClick={() => setVisible(!visible)}
                    aria-label={visible ? 'Hide password' : 'Show password'}
                    className="absolute right-0.5 top-0.5 flex h-11 w-11 items-center justify-center rounded-full text-muted transition-colors hover:text-ink"
                  >
                    {visible ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
              </div>

              {error && (
                <p
                  role="alert"
                  className="flex animate-rise gap-2 rounded-2xl border border-danger/30 bg-danger/10 px-3.5 py-2.5 text-sm"
                >
                  <AlertCircle size={17} className="mt-0.5 shrink-0 animate-shake text-danger" />
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={busy}
                className="btn min-h-12 w-full bg-accent text-base font-semibold text-canvas hover:bg-accent-dark"
              >
                {busy && <LoaderCircle size={18} className="animate-spin" />}
                {isNew ? 'Sign Up' : 'Log In'}
              </button>
            </form>

            <p className="mt-3 text-center text-sm text-muted">
              {isNew ? 'Already have an account?' : 'New to VoiceCRM?'}{' '}
              <button
                type="button"
                onClick={() => switchTo(!isNew)}
                className="min-h-11 rounded px-1 font-semibold text-accent hover:text-accent-dark"
              >
                {isNew ? 'Log in' : 'Create an account'}
              </button>
            </p>
          </>
        )}
      </section>
    </main>
  )
}
