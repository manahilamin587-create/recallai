import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import AuthShell from '../components/AuthShell.jsx'

const inputClass =
  'w-full rounded-xl border border-line bg-white px-4 py-3 text-sm outline-none placeholder:text-muted focus:border-brand focus:ring-2 focus:ring-brand/20'
const btnClass =
  'w-full rounded-xl bg-brand py-3 text-sm font-semibold text-white hover:bg-brand-dark disabled:opacity-50'

export default function Login() {
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setBusy(true)
    let authError = null
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const { error: err } = await supabase.auth.signInWithPassword({ email, password })
        authError = err
        if (!err || !/failed to fetch|network/i.test(err.message || '')) break
      } catch (err) {
        authError = err
      }
      if (attempt === 0) {
        await new Promise((r) => setTimeout(r, 800))
      }
    }
    setBusy(false)
    if (authError) {
      const msg = authError.message || ''
      setError(
        /failed to fetch|network/i.test(msg)
          ? 'Could not reach the authentication server. Check your internet connection and try again.'
          : msg
      )
    } else {
      navigate('/dashboard')
    }
  }

  return (
    <AuthShell title="Welcome back" subtitle="Log in to continue studying.">
      <form onSubmit={handleSubmit} className="space-y-4">
        <input className={inputClass} type="email" placeholder="Email" value={email}
          onChange={(e) => setEmail(e.target.value)} required />
        <input className={inputClass} type="password" placeholder="Password" value={password}
          onChange={(e) => setPassword(e.target.value)} required />
        {error && <p className="text-sm text-red-600">{error}</p>}
        <button disabled={busy} className={btnClass}>
          {busy ? 'Logging in...' : 'Log in'}
        </button>
      </form>
      <p className="mt-6 text-center text-sm text-muted">
        New here? <Link to="/register" className="font-semibold text-brand hover:underline">Create an account</Link>
      </p>
    </AuthShell>
  )
}
