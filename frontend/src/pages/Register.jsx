import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import AuthShell from '../components/AuthShell.jsx'
import { isValidEmail, validatePasswordStrength } from '../security/clientSecurity'

const inputClass =
  'w-full rounded-xl border border-line bg-white px-4 py-3 text-sm outline-none placeholder:text-muted focus:border-brand focus:ring-2 focus:ring-brand/20'
const btnClass =
  'w-full rounded-xl bg-brand py-3 text-sm font-semibold text-white hover:bg-brand-dark disabled:opacity-50'

export default function Register() {
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setMessage('')
    if (!isValidEmail(email)) return setError('Please enter a valid email address.')
    const pwCheck = validatePasswordStrength(password)
    if (!pwCheck.ok) return setError(pwCheck.message)
    if (password !== confirm) return setError('Passwords do not match.')
    setBusy(true)
    let result = { data: null, error: null }
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        result = await supabase.auth.signUp({ email, password })
        if (!result.error || !/failed to fetch|network/i.test(result.error.message || '')) break
      } catch (err) {
        result = { data: null, error: err }
      }
      if (attempt === 0) {
        await new Promise((r) => setTimeout(r, 800))
      }
    }
    setBusy(false)
    if (result.error) {
      const msg = result.error.message || ''
      return setError(
        /failed to fetch|network/i.test(msg)
          ? 'Could not reach the authentication server. Check your internet connection and try again.'
          : msg
      )
    }
    if (result.data?.session) navigate('/dashboard')
    else setMessage('Account created. Check your email to confirm it, then log in.')
  }

  return (
    <AuthShell title="Create your account" subtitle="Start studying from your own material.">
      <form onSubmit={handleSubmit} className="space-y-4">
        <input className={inputClass} type="email" placeholder="Email" value={email}
          onChange={(e) => setEmail(e.target.value)} required />
        <input className={inputClass} type="password" placeholder="Password (8+ characters)" value={password}
          onChange={(e) => setPassword(e.target.value)} required />
        <input className={inputClass} type="password" placeholder="Confirm password" value={confirm}
          onChange={(e) => setConfirm(e.target.value)} required />
        {error && <p className="text-sm text-red-600">{error}</p>}
        {message && <p className="text-sm text-success">{message}</p>}
        <button disabled={busy} className={btnClass}>
          {busy ? 'Creating account...' : 'Sign up'}
        </button>
      </form>
      <p className="mt-6 text-center text-sm text-muted">
        Already registered? <Link to="/login" className="font-semibold text-brand hover:underline">Log in</Link>
      </p>
    </AuthShell>
  )
}
