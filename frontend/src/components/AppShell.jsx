import { Link, NavLink, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext.jsx'

const linkClass = ({ isActive }) =>
  `rounded-xl px-4 py-2 text-sm font-semibold ${
    isActive ? 'bg-brand-soft text-brand' : 'text-muted hover:bg-brand-soft'
  }`

export default function AppShell({ children }) {
  const navigate = useNavigate()
  const { session } = useAuth()

  async function logout() {
    await supabase.auth.signOut()
    navigate('/')
  }

  return (
    <div className="min-h-screen bg-page">
      <nav className="border-b border-line bg-card">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-6">
            <Link to="/dashboard" className="text-xl font-extrabold">
              📚 Recall<span className="text-brand">AI</span>
            </Link>
            <div className="hidden gap-1 md:flex">
              <NavLink to="/dashboard" className={linkClass}>Dashboard</NavLink>
              <NavLink to="/library" className={linkClass}>Library</NavLink>
              <NavLink to="/chat" className={linkClass}>Ask AI</NavLink>
              <NavLink to="/quizzes" className={linkClass}>Quizzes</NavLink>
              <NavLink to="/flashcards" className={linkClass}>Flashcards</NavLink>
              <NavLink to="/plans" className={linkClass}>Plans</NavLink>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <span className="hidden text-sm text-muted md:inline">{session?.user.email}</span>
            <button onClick={logout} className="rounded-xl border border-line px-4 py-2 text-sm font-semibold hover:bg-brand-soft">
              Log out
            </button>
          </div>
        </div>
      </nav>
      <main className="mx-auto max-w-6xl px-6 py-10">{children}</main>
    </div>
  )
}
