import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext.jsx'

const tiles = [
  ['📄', 'Upload a document', 'Add a PDF to start studying'],
  ['📚', 'My library', 'Your documents, notes and summaries'],
  ['📝', 'Quizzes and flashcards', 'Practice from your own material'],
]

export default function Dashboard() {
  const { session } = useAuth()
  const navigate = useNavigate()

  async function logout() {
    await supabase.auth.signOut()
    navigate('/')
  }

  return (
    <div className="min-h-screen bg-page">
      <nav className="border-b border-line bg-card">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <span className="text-xl font-extrabold">📚 Recall<span className="text-brand">AI</span></span>
          <button onClick={logout} className="rounded-xl border border-line px-4 py-2 text-sm font-semibold hover:bg-brand-soft">
            Log out
          </button>
        </div>
      </nav>
      <main className="mx-auto max-w-6xl px-6 py-10">
        <div className="rounded-3xl bg-brand p-8 text-white">
          <h1 className="text-2xl font-bold">Welcome back 👋</h1>
          <p className="mt-1 text-white/80">Signed in as {session.user.email}</p>
        </div>
        <div className="mt-8 grid gap-5 md:grid-cols-3">
          {tiles.map(([icon, title, text]) => (
            <div key={title} className="rounded-2xl border border-line bg-card p-6 shadow-sm">
              <div className="text-3xl">{icon}</div>
              <h3 className="mt-3 font-bold">{title}</h3>
              <p className="mt-1 text-sm text-muted">{text}</p>
              <span className="mt-4 inline-block rounded-full bg-brand-soft px-3 py-1 text-xs font-semibold text-brand">Coming soon</span>
            </div>
          ))}
        </div>
      </main>
    </div>
  )
}
