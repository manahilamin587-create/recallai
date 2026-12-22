import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import AuthShell from '../components/AuthShell.jsx'
import { supabase } from '../lib/supabase'
import { validatePasswordStrength } from '../security/clientSecurity'

const inputClass =
  'w-full rounded-xl border border-line bg-white px-4 py-3 text-sm outline-none placeholder:text-muted focus:border-brand focus:ring-2 focus:ring-brand/20'
const btnClass =
  'w-full rounded-xl bg-brand py-3 text-sm font-semibold text-white hover:bg-brand-dark disabled:opacity-50'

export default function ResetPassword() {
  const navigate = useNavigate()
  const [ready, setReady] = useState(false)
  const [hasSession, setHasSession] = useState(false)
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY' || session) {
        setHasSession(true)
        setReady(true)
      }
    })

    supabase.auth.getSession().then(({ data }) => {
      if (data.session) {
        setHasSession(true)
      }
      setReady(true)
    })

    return () => listener.subscription.unsubscribe()
  }, [])

  async function handleUpdate(e) {
    e.preventDefault()
    setError('')
    const pwCheck = validatePasswordStrength(password)
    if (!pwCheck.ok) {
      setError(pwCheck.message)
      return
    }
    if (password !== confirm) {
      setError('Passwords do not match.')
      return
    }
    setBusy(true)
    const { error: err } = await supabase.auth.updateUser({ password })
    setBusy(false)
    if (err) {
      setError(err.message || 'Could not update password. Try requesting a new reset link.')
      return
    }
    setDone(true)
    setTimeout(() => navigate('/dashboard'), 1500)
  }

  return (
    <AuthShell
      title="Set a new password"
      subtitle="Choose a strong password for your RecallAI account."
    >
      {!ready ? (
        <p className="text-sm text-muted">Verifying your reset link...</p>
      ) : done ? (
        <div className="space-y-4">
          <p className="rounded-xl bg-emerald-50 p-4 text-sm font-semibold text-emerald-800">
            Password updated successfully! Redirecting to your dashboard...
          </p>
          <Link to="/dashboard" className="inline-block text-sm font-semibold text-brand hover:underline">
            Go to Dashboard →
          </Link>
        </div>
      ) : !hasSession ? (
        <div className="space-y-4">
          <p className="rounded-xl bg-amber-50 p-4 text-sm text-amber-900">
            This reset link is invalid or has expired. Please request a new password reset link from the login page.
          </p>
          <Link
            to="/login"
            className="inline-block rounded-xl bg-brand px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-dark"
          >
            Back to Log in
          </Link>
        </div>
      ) : (
        <form onSubmit={handleUpdate} className="space-y-4">
          <input
            className={inputClass}
            type="password"
            placeholder="New password (min 8 characters)"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
          <input
            className={inputClass}
            type="password"
            placeholder="Confirm new password"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            required
          />
          {error && <p className="rounded-xl bg-red-50 p-3 text-sm text-red-600">{error}</p>}
          <button disabled={busy} className={btnClass}>
            {busy ? 'Updating password...' : 'Update password'}
          </button>
        </form>
      )}
    </AuthShell>
  )
}
