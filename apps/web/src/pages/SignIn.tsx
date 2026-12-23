import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router'
import { ApiError, authApi } from '../api'
import { useAuth } from '../auth'
import { AppShell } from '../components/AppShell'

type Step = { name: 'email' } | { name: 'code'; email: string; devCode?: string }

function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z"/>
      <path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.6 5.9c4.4-4.1 7-10.1 7-17.6z"/>
      <path fill="#FBBC05" d="M10.5 28.7a14.5 14.5 0 0 1 0-9.4l-7.9-6.1a24 24 0 0 0 0 21.6l7.9-6.1z"/>
      <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.6-5.9c-2.1 1.4-4.9 2.3-8.3 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z"/>
    </svg>
  )
}

export function SignIn() {
  const { user, setUser } = useAuth()
  const navigate = useNavigate()
  const [step, setStep] = useState<Step>({ name: 'email' })
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [resendIn, setResendIn] = useState(0)
  const codeInput = useRef<HTMLInputElement>(null)
  const [params] = useSearchParams()
  // Production: Google only. While developing (no Google keys yet) the email code still works.
  const [providers, setProviders] = useState<{ google: boolean; email: boolean } | null>(null)
  const googleOn = !!providers?.google
  const emailOn = !!providers?.email
  const googleFailed = params.get('error') === 'google'

  useEffect(() => {
    authApi
      .providers()
      .then(setProviders)
      .catch(() => setProviders({ google: false, email: true }))
  }, [])

  useEffect(() => {
    if (resendIn <= 0) return
    const t = setTimeout(() => setResendIn((s) => s - 1), 1000)
    return () => clearTimeout(t)
  }, [resendIn])

  useEffect(() => {
    if (step.name === 'code') codeInput.current?.focus()
  }, [step.name])

  if (user) return <Navigate to="/" replace />

  const sendCode = async () => {
    setError(null)
    setBusy(true)
    try {
      const sent = await authApi.requestOtp(email.trim())
      setStep({ name: 'code', email: sent.email, devCode: sent.devCode })
      setCode('')
      setResendIn(sent.resendInSeconds)
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not send the code. Check your connection.')
      if (e instanceof ApiError && e.retryAfterSeconds) setResendIn(e.retryAfterSeconds)
    } finally {
      setBusy(false)
    }
  }

  const onEmailSubmit = (e: FormEvent) => {
    e.preventDefault()
    void sendCode()
  }

  const onCodeSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (step.name !== 'code') return
    setError(null)
    setBusy(true)
    try {
      const { user } = await authApi.verifyOtp(step.email, code)
      setUser(user)
      navigate('/', { replace: true })
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not check the code. Check your connection.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <AppShell>
      <div className="container auth-layout">
        <section className="auth-intro">
          <h1>Invitations for every celebration</h1>
          <p className="lead">
            Create an event page and a printable card, share them on WhatsApp, and see who is coming, with food
            counts, all in one place.
          </p>
          <ul className="feature-list">
            <li>Weddings, housewarmings, baptisms, choroonu, birthdays and more</li>
            <li>Replies with veg and non-veg counts for the caterer</li>
            <li>Your invitation list, live stream and wishes together</li>
          </ul>
        </section>

        <div className="auth-card">
          {step.name === 'email' ? (
            <div className="auth-step">
              <h2>Sign in</h2>
              <p className="muted">New here? Signing in creates your account. We only use your name and email address.</p>
              {googleOn && (
                <a className="btn btn-google btn-block" href="/api/auth/oidc/google/login">
                  <GoogleIcon /> Continue with Google
                </a>
              )}
              {googleFailed && (
                <p role="alert" className="error">
                  Google sign-in did not finish. Please try again.
                </p>
              )}
              {emailOn && (
                <form onSubmit={onEmailSubmit} noValidate>
                  {googleOn ? (
                    <p className="or-divider">or use an email code</p>
                  ) : (
                    <p className="dev-hint">Google sign-in appears here once its keys are set. Until then, use an email code.</p>
                  )}
                  <label htmlFor="email">Email address</label>
                  <input
                    id="email"
                    className="input-block"
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    placeholder="you@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />
                  {error && (
                    <p role="alert" className="error">
                      {error}
                    </p>
                  )}
                  <button type="submit" className="btn btn-primary btn-block" disabled={busy || !email.includes('@')}>
                    {busy ? 'Sending…' : 'Send code'}
                  </button>
                </form>
              )}
              {providers && !googleOn && !emailOn && (
                <p role="alert" className="error">
                  Sign-in is not available right now. Please try again later.
                </p>
              )}
              <p className="muted small center legal-note">
                By continuing you agree to our <Link to="/terms">Terms</Link> and <Link to="/privacy">Privacy Policy</Link>.
              </p>
            </div>
          ) : (
            <form onSubmit={onCodeSubmit} noValidate>
              <h2>Check your email</h2>
              <p className="muted">
                We sent a code to <strong>{step.email}</strong>. It may take a minute; check your spam folder too.{' '}
                <button
                  type="button"
                  className="btn-link"
                  onClick={() => {
                    setStep({ name: 'email' })
                    setError(null)
                  }}
                >
                  Use a different email
                </button>
              </p>
              {step.devCode && (
                <p className="dev-hint">
                  Development: your code is <strong>{step.devCode}</strong>
                </p>
              )}
              <label htmlFor="code">6-digit code</label>
              <input
                id="code"
                ref={codeInput}
                className="code-input"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              />
              {error && (
                <p role="alert" className="error">
                  {error}
                </p>
              )}
              <button type="submit" className="btn btn-primary btn-block" disabled={busy || code.length !== 6}>
                {busy ? 'Checking…' : 'Sign in'}
              </button>
              <p className="muted center">
                {resendIn > 0 ? (
                  `Resend code in ${resendIn}s`
                ) : (
                  <button type="button" className="btn-link" onClick={() => void sendCode()} disabled={busy}>
                    Resend code
                  </button>
                )}
              </p>
            </form>
          )}
        </div>
      </div>
    </AppShell>
  )
}
