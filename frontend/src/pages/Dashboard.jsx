import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import AppShell from '../components/AppShell.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { api } from '../lib/api'

const scoreColor = (p) => (p >= 70 ? 'bg-emerald-500' : p >= 40 ? 'bg-amber-400' : 'bg-red-400')

function Stat({ label, value, hint }) {
  return (
    <div className="rounded-2xl border border-line bg-card p-5 shadow-sm">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted">{label}</p>
      <p className="mt-2 text-3xl font-extrabold">{value}</p>
      {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
    </div>
  )
}

function Card({ title, children }) {
  return (
    <div className="rounded-2xl border border-line bg-card p-6 shadow-sm">
      <h2 className="font-bold">{title}</h2>
      {children}
    </div>
  )
}

export default function Dashboard() {
  const { session } = useAuth()
  const [data, setData] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    api.dashboard().then(setData).catch((e) => setError(e.message))
  }, [])

  const quickLink =
    'rounded-2xl border border-line bg-card p-5 text-center text-sm font-bold shadow-sm transition hover:-translate-y-1 hover:shadow-lg'
  const maxActivity = Math.max(1, ...(data?.activity.map((d) => d.count) || [0]))
  const aiPercent = data ? Math.min(100, (data.ai_used / data.ai_limit) * 100) : 0

  return (
    <AppShell>
      <div className="rounded-3xl bg-brand p-8 text-white">
        <h1 className="text-2xl font-bold">Welcome back 👋</h1>
        <p className="mt-1 text-white/80">
          Signed in as {session.user.email}
          {data && ` · ${data.plan === 'premium' ? 'Premium' : 'Free'} plan`}
        </p>
      </div>

      <div className="mt-6 grid gap-4 md:grid-cols-4">
        <Link to="/library" className={quickLink}><div className="text-2xl">📄</div>Upload a document</Link>
        <Link to="/chat" className={quickLink}><div className="text-2xl">💬</div>Ask AI</Link>
        <Link to="/quizzes" className={quickLink}><div className="text-2xl">📝</div>Take a quiz</Link>
        <Link to="/flashcards" className={quickLink}><div className="text-2xl">🗂️</div>Study flashcards</Link>
      </div>

      {error && <p className="mt-6 rounded-xl bg-red-50 p-4 text-sm text-red-700">{error}</p>}
      {!data && !error && <p className="mt-6 text-muted">Loading your progress...</p>}

      {data && (
        <>
          <div className="mt-6 grid gap-4 md:grid-cols-4">
            <Stat
              label="Documents"
              value={`${data.documents.count} / ${data.documents.limit ?? '∞'}`}
              hint="in your library"
            />
            <Stat
              label="Quiz average"
              value={data.quizzes.average_percent === null ? '–' : `${data.quizzes.average_percent}%`}
              hint={data.quizzes.best_percent === null ? 'No attempts yet' : `Best: ${data.quizzes.best_percent}%`}
            />
            <Stat
              label="Quiz attempts"
              value={data.quizzes.attempts}
              hint={`${data.quizzes.count} quiz${data.quizzes.count === 1 ? '' : 'zes'} created`}
            />
            <Stat
              label="Difficult cards"
              value={data.flashcards.difficult}
              hint={`of ${data.flashcards.total} cards · ${data.flashcards.reviewed} reviewed`}
            />
          </div>

          <div className="mt-6 grid gap-6 md:grid-cols-2">
            <Card title="Quiz score trend">
              {data.quizzes.trend.length === 0 ? (
                <p className="mt-4 text-sm text-muted">Take a quiz to see your scores here.</p>
              ) : (
                <div className="mt-6 flex h-48 items-end gap-3">
                  {data.quizzes.trend.map((t, i) => (
                    <div
                      key={i}
                      className="flex flex-1 flex-col items-center justify-end"
                      title={`${t.quiz}: ${t.percent}%`}
                    >
                      <span className="text-xs font-semibold">{t.percent}%</span>
                      <div
                        className={`mt-1 w-full rounded-t-lg ${scoreColor(t.percent)}`}
                        style={{ height: `${Math.max(t.percent, 4) * 1.2}px` }}
                      />
                      <span className="mt-1 text-[10px] text-muted">{t.date.slice(5)}</span>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card title="Topic accuracy">
              {data.topics.length === 0 ? (
                <p className="mt-4 text-sm text-muted">
                  Your strong and weak topics appear after you take a quiz.
                </p>
              ) : (
                <div className="mt-4 space-y-3">
                  {data.topics.map((t) => (
                    <div key={t.topic}>
                      <div className="flex justify-between text-sm">
                        <span className="font-semibold">{t.topic}</span>
                        <span className="text-muted">{t.percent}% ({t.correct}/{t.total})</span>
                      </div>
                      <div className="mt-1 h-2 rounded-full bg-line">
                        <div className={`h-2 rounded-full ${scoreColor(t.percent)}`} style={{ width: `${t.percent}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>

            <Card title="What to revise next">
              {data.focus.length === 0 ? (
                <p className="mt-4 text-sm text-muted">
                  Nothing flagged yet. Weak quiz topics and cards you mark difficult will show up here.
                </p>
              ) : (
                <div className="mt-4 space-y-3">
                  {data.focus.map((f) => (
                    <div key={f.topic} className="flex flex-wrap items-center gap-2 rounded-xl bg-page p-3 text-sm">
                      <span className="font-semibold">{f.topic}</span>
                      {f.quiz_percent !== null && (
                        <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-700">
                          quiz {f.quiz_percent}%
                        </span>
                      )}
                      {f.difficult_cards > 0 && (
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">
                          {f.difficult_cards} difficult card{f.difficult_cards > 1 ? 's' : ''}
                        </span>
                      )}
                    </div>
                  ))}
                  <div className="flex gap-2 pt-1">
                    <Link to="/quizzes" className="rounded-xl bg-brand px-4 py-2 text-xs font-semibold text-white hover:bg-brand-dark">
                      Practice a quiz
                    </Link>
                    <Link to="/flashcards" className="rounded-xl border border-line px-4 py-2 text-xs font-semibold hover:bg-brand-soft">
                      Study flashcards
                    </Link>
                  </div>
                </div>
              )}
            </Card>

            <Card title="Difficult flashcards">
              {data.flashcards.difficult_cards.length === 0 ? (
                <p className="mt-4 text-sm text-muted">
                  Mark cards as hard while studying and they will be listed here.
                </p>
              ) : (
                <div className="mt-4 space-y-2">
                  {data.flashcards.difficult_cards.map((c) => (
                    <Link
                      key={c.id}
                      to={`/flashcards/${c.set_id}`}
                      className="block rounded-xl bg-page p-3 text-sm hover:bg-brand-soft"
                    >
                      <span className="font-semibold">{c.front}</span>
                      <span className="ml-2 text-xs text-muted">{c.topic}</span>
                    </Link>
                  ))}
                </div>
              )}
            </Card>

            <Card title="Study activity, last 14 days">
              <div className="mt-6 flex h-28 items-end gap-1.5">
                {data.activity.map((d) => (
                  <div key={d.date} className="flex flex-1 flex-col items-center justify-end" title={`${d.date}: ${d.count}`}>
                    <div
                      className={`w-full rounded-t ${d.count > 0 ? 'bg-brand' : 'bg-line'}`}
                      style={{ height: `${d.count > 0 ? Math.max(8, (d.count / maxActivity) * 80) : 4}px` }}
                    />
                  </div>
                ))}
              </div>
              <div className="mt-2 flex justify-between text-[10px] text-muted">
                <span>{data.activity[0].date.slice(5)}</span>
                <span>today</span>
              </div>
              <p className="mt-3 text-xs text-muted">
                Counts quiz attempts, questions asked, summaries made and cards reviewed.
              </p>
            </Card>

            <Card title="Your plan">
              <Link to="/plans" className="mt-2 inline-block text-xs font-semibold text-brand hover:underline">View or change plan →</Link>
              <p className="mt-3 text-sm font-semibold">
                {data.plan === 'premium' ? 'Premium' : 'Free'} plan
              </p>
              <div className="mt-3 flex justify-between text-sm">
                <span className="text-muted">AI requests this month</span>
                <span className="font-semibold">{data.ai_used} / {data.ai_limit}</span>
              </div>
              <div className="mt-1 h-2 rounded-full bg-line">
                <div className="h-2 rounded-full bg-brand" style={{ width: `${aiPercent}%` }} />
              </div>
              <div className="mt-3 flex justify-between text-sm">
                <span className="text-muted">Documents</span>
                <span className="font-semibold">{data.documents.count} / {data.documents.limit ?? 'unlimited'}</span>
              </div>
            </Card>
          </div>
        </>
      )}
    </AppShell>
  )
}
