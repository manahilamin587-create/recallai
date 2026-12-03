import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import AppShell from '../components/AppShell.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { api } from '../lib/api'

export default function Dashboard() {
  const { session } = useAuth()
  const [plan, setPlan] = useState('')

  useEffect(() => {
    api.me().then((me) => setPlan(me.plan)).catch(() => {})
  }, [])

  const cardClass =
    'rounded-2xl border border-line bg-card p-6 shadow-sm transition hover:-translate-y-1 hover:shadow-lg'

  return (
    <AppShell>
      <div className="rounded-3xl bg-brand p-8 text-white">
        <h1 className="text-2xl font-bold">Welcome back 👋</h1>
        <p className="mt-1 text-white/80">
          Signed in as {session.user.email}
          {plan && ` · ${plan === 'premium' ? 'Premium' : 'Free'} plan`}
        </p>
      </div>
      <div className="mt-8 grid gap-5 md:grid-cols-3">
        <Link to="/library" className={cardClass}>
          <div className="text-3xl">📄</div>
          <h3 className="mt-3 font-bold">Upload a document</h3>
          <p className="mt-1 text-sm text-muted">Add a PDF to start studying</p>
        </Link>
        <Link to="/library" className={cardClass}>
          <div className="text-3xl">📚</div>
          <h3 className="mt-3 font-bold">My library</h3>
          <p className="mt-1 text-sm text-muted">Your documents and notes</p>
        </Link>
        <div className="rounded-2xl border border-line bg-card p-6 shadow-sm">
          <div className="text-3xl">📝</div>
          <h3 className="mt-3 font-bold">Quizzes and flashcards</h3>
          <p className="mt-1 text-sm text-muted">Practice from your own material</p>
          <span className="mt-4 inline-block rounded-full bg-brand-soft px-3 py-1 text-xs font-semibold text-brand">
            Coming soon
          </span>
        </div>
      </div>
    </AppShell>
  )
}
