import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import AuthShell from '../components/AuthShell.jsx'
import { api } from '../lib/api'
import { supabase } from '../lib/supabase'
import { isValidEmail } from '../security/clientSecurity'

const inputClass =
  'w-full rounded-xl border border-line bg-white px-4 py-3 text-sm outline-none placeholder:text-muted focus:border-brand focus:ring-2 focus:ring-brand/20'
const btnClass =
  'w-full rounded-xl bg-brand py-3 text-sm font-semibold text-white hover:bg-brand-dark disabled:opacity-50'

export default function Login() {
  const navigate = useNavigate()
  const [mode, setMode] = useState('login') // 'login' | 'forgot'
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)

  async function handleLogin(e) {
    e.preventDefault()
    const cleanEmail = email.trim()
    if (!isValidEmail(cleanEmail)) {
      setError('Please enter a valid email address.')
      return
    }
    if (!password) {
      setError('Please enter your password.')
      return
    }
    setError('')
    setNotice('')
    setBusy(true)
    try {
      const data = await api.authLogin(cleanEmail, password)
      const { error: sessErr } = await supabase.auth.setSession({
        access_token: data.access_token,
        refresh_token: data.refresh_token,
      })
      if (sessErr) {
        setError(sessErr.message || 'Could not start session.')
      } else {
        navigate('/dashboard')
      }
    } catch (err) {
      setError(err?.message || 'Invalid email or password.')
    }
    setBusy(false)
  }

  async function handleForgotPassword(e) {
    e.preventDefault()
    const cleanEmail = email.trim()
    if (!isValidEmail(cleanEmail)) {
      setError('Please enter a valid email address first.')
      return
    }
    setError('')
    setNotice('')
    setBusy(true)
    try {
      await api.authResetPassword(cleanEmail, `${window.location.origin}/reset-password`)
      setNotice(
        `If an account exists for ${cleanEmail}, a password reset link has been sent. Check your inbox (and spam folder).`
      )
    } catch (err) {
      setError(err?.message || 'Could not send reset email.')
    }
    setBusy(false)
  }

  function switchMode(nextMode) {
    setMode(nextMode)
    setError('')
    setNotice('')
  }

  if (mode === 'forgot') {
    return (
      <AuthShell
        title="Reset your password"
        subtitle="Enter the email linked to your RecallAI account and we will send you a reset link."
      >
        <form onSubmit={handleForgotPassword} className="space-y-4">
          <input
            className={inputClass}
            type="email"
            placeholder="Your account email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            maxLength={160}
            required
          />
          {error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-600">{error}</p>}
          {notice && <p className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
          <button disabled={busy} className={btnClass}>
            {busy ? 'Sending reset link...' : 'Send reset link'}
          </button>
        </form>
        <div className="mt-6 flex items-center justify-between text-sm text-muted">
          <button
            type="button"
            onClick={() => switchMode('login')}
            className="font-semibold text-brand hover:underline"
          >
            ← Back to log in
          </button>
          <Link to="/register" className="font-semibold text-brand hover:underline">
            Create account
          </Link>
        </div>
      </AuthShell>
    )
  }

  return (
    <AuthShell title="Welcome back" subtitle="Log in to continue studying.">
      <form onSubmit={handleLogin} className="space-y-4">
        <input
          className={inputClass}
          type="email"
          placeholder="Email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          maxLength={160}
          required
        />
        <div>
          <div className="relative">
            <input
              className={`${inputClass} pr-16`}
              type={showPassword ? 'text' : 'password'}
              placeholder="Password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              maxLength={128}
              required
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-muted hover:text-brand"
            >
              {showPassword ? 'Hide' : 'Show'}
            </button>
          </div>
          <div className="mt-2 flex justify-end">
            <button
              type="button"
              onClick={() => switchMode('forgot')}
              className="text-xs font-semibold text-brand hover:underline"
            >
              Forgot password?
            </button>
          </div>
        </div>
        {error && <p className="text-sm text-red-600">{error}</p>}
        <button disabled={busy} className={btnClass}>
          {busy ? 'Logging in...' : 'Log in'}
        </button>
      </form>
      <p className="mt-6 text-center text-sm text-muted">
        New here?{' '}
        <Link to="/register" className="font-semibold text-brand hover:underline">
          Create an account
        </Link>
      </p>
    </AuthShell>
  )
}
