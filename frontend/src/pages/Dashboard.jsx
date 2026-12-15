import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import AppShell from '../components/AppShell.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { api } from '../lib/api'

const scoreColor = (p) => (p >= 70 ? 'bg-emerald-500' : p >= 40 ? 'bg-amber-400' : 'bg-red-500')

const QUICK_ACTIONS = [
  { to: '/library', icon: '📚', title: 'Library & YouTube', desc: 'Upload PDFs or lecture links' },
  { to: '/chat', icon: '📄', title: 'Ask From Sources', desc: 'Exact page & minute citations' },
  { to: '/tutor', icon: '✨', title: 'General AI Tutor', desc: 'Overall explanations & examples' },
  { to: '/papers', icon: '📝', title: 'Past Papers', desc: 'Priority topics & exam prep' },
  { to: '/planner', icon: '📅', title: 'Planner & Calendar', desc: 'Exam schedule & reminders' },
  { to: '/visuals', icon: '🧠', title: 'Visual Studio', desc: 'Mind maps, videos & simulators' },
]

function Stat({ label, value, hint }) {
  return (
    <div className="rounded-2xl border border-line border-t-4 border-t-brand bg-card p-5 shadow-xs">
      <p className="text-xs font-bold uppercase tracking-wide text-muted">{label}</p>
      <p className="mt-2 text-3xl font-extrabold text-[#000047]">{value}</p>
      {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
    </div>
  )
}

function Card({ title, action, children }) {
  return (
    <div className="rounded-2xl border border-line bg-card p-6 shadow-xs">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-extrabold text-[#000047]">{title}</h2>
        {action}
      </div>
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

  async function toggleTodayTask(task) {
    const nextDone = !task.done
    setData((prev) =>
      prev
        ? {
            ...prev,
            today_tasks: (prev.today_tasks || []).map((t) =>
              t.id === task.id ? { ...t, done: nextDone } : t
            ),
          }
        : prev
    )
    try {
      await api.updateStudyTask(task.id, nextDone)
    } catch {
      api.dashboard().then(setData).catch(() => {})
    }
  }

  const maxActivity = Math.max(1, ...(data?.activity.map((d) => d.count) || [0]))
  const aiPercent = data ? Math.min(100, (data.ai_used / data.ai_limit) * 100) : 0

  return (
    <AppShell>
      {/* Navy Hero Welcome Banner */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-[#000047] via-[#000066] to-[#000075] p-7 text-white shadow-lg shadow-[#000075]/15 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-5">
          <div>
            <span className="inline-block rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-blue-100 ring-1 ring-white/20">
              {data ? `${data.plan === 'premium' ? '⭐ Premium' : 'Free'} workspace` : 'Study workspace'}
            </span>
            <h1 className="mt-3 text-2xl font-extrabold sm:text-3xl">Welcome back 👋</h1>
            <p className="mt-1 text-sm text-blue-100/85">
              Signed in as {session.user.email} — pick up right where you left off.
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <Link
              to="/papers"
              className="rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-[#000047] shadow-xs transition hover:bg-blue-50"
            >
              📝 Analyze Past Papers
            </Link>
            <Link
              to="/visuals"
              className="rounded-xl border border-white/25 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-white/20"
            >
              🧠 Open Visual Studio
            </Link>
          </div>
        </div>
      </div>

      {/* Organized 6-Tool Study Hub */}
      <div className="mt-6">
        <h2 className="text-xs font-bold uppercase tracking-wider text-muted">Quick Tools</h2>
        <div className="mt-3 grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
          {QUICK_ACTIONS.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className="group flex items-center gap-4 rounded-2xl border border-line bg-card p-4 shadow-xs transition hover:-translate-y-0.5 hover:border-brand hover:shadow-md"
            >
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-xl transition group-hover:bg-brand group-hover:text-white">
                {item.icon}
              </span>
              <div>
                <p className="text-sm font-extrabold text-[#000047] group-hover:text-brand">
                  {item.title}
                </p>
                <p className="text-xs text-muted">{item.desc}</p>
              </div>
            </Link>
          ))}
        </div>
      </div>

      {error && <p className="mt-6 rounded-xl bg-red-50 p-4 text-sm text-red-700">{error}</p>}
      {!data && !error && <p className="mt-6 text-sm text-muted">Loading your progress...</p>}

      {data && (
        <>
          <div className="mt-8">
            <h2 className="text-xs font-bold uppercase tracking-wider text-muted">Your Progress</h2>
            <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Stat
                label="Documents"
                value={`${data.documents.count} / ${data.documents.limit ?? '∞'}`}
                hint="PDFs, videos & past papers"
              />
              <Stat
                label="Quiz average"
                value={data.quizzes.average_percent === null ? '–' : `${data.quizzes.average_percent}%`}
                hint={
                  data.quizzes.best_percent === null
                    ? 'No attempts yet'
                    : `Best score: ${data.quizzes.best_percent}%`
                }
              />
              <Stat
                label="Quiz attempts"
                value={data.quizzes.attempts}
                hint={`${data.quizzes.count} quiz${data.quizzes.count === 1 ? '' : 'zes'} created`}
              />
              <Stat
                label="Cards due today"
                value={data.flashcards.due_today ?? 0}
                hint={`${data.flashcards.difficult} difficult · ${data.flashcards.total} total`}
              />
            </div>
          </div>

          {/* Due Cards & Today's Revision Tasks Strip */}
          <div className="mt-6 grid gap-6 md:grid-cols-2">
            <Card
              title="📅 Today's revision tasks"
              action={
                <Link to="/planner" className="text-xs font-bold text-brand hover:underline">
                  Open calendar →
                </Link>
              }
            >
              {data.upcoming_exam && (
                <p className="mt-2 inline-block rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-900">
                  🎯 {data.upcoming_exam.title} —{' '}
                  {data.upcoming_exam.days_remaining > 0
                    ? `${data.upcoming_exam.days_remaining} days left`
                    : 'Exam today!'}
                </p>
              )}
              {(data.today_tasks || []).length === 0 ? (
                <p className="mt-3 text-sm text-muted">
                  No tasks scheduled for today.{' '}
                  <Link to="/planner" className="font-semibold text-brand hover:underline">
                    Build a revision plan
                  </Link>{' '}
                  for your upcoming exam.
                </p>
              ) : (
                <div className="mt-3 space-y-2">
                  {data.today_tasks.map((t) => (
                    <label
                      key={t.id}
                      className="flex cursor-pointer items-center justify-between gap-2 rounded-xl border border-line bg-page px-3.5 py-2.5 text-sm"
                    >
                      <span className="flex items-center gap-2.5">
                        <input
                          type="checkbox"
                          checked={t.done}
                          onChange={() => toggleTodayTask(t)}
                          className="h-4 w-4 accent-brand"
                        />
                        <span className={t.done ? 'text-muted line-through' : 'font-semibold text-[#000047]'}>
                          {t.topic}
                        </span>
                      </span>
                      <span className="text-xs text-muted">{t.minutes}m</span>
                    </label>
                  ))}
                </div>
              )}
            </Card>

            <Card
              title="⏰ Spaced repetition queue"
              action={
                <Link to="/flashcards?mode=due" className="text-xs font-bold text-brand hover:underline">
                  Start due session →
                </Link>
              }
            >
              <p className="mt-3 text-sm text-muted">
                {data.flashcards.due_today > 0 ? (
                  <>
                    You have{' '}
                    <strong className="text-[#000047]">
                      {data.flashcards.due_today} flashcard{data.flashcards.due_today === 1 ? '' : 's'}
                    </strong>{' '}
                    ready for spaced-repetition review today across all your sets.
                  </>
                ) : (
                  '🎉 No flashcards due right now! Generate cards or come back tomorrow.'
                )}
              </p>
              <div className="mt-4 flex gap-2">
                <Link
                  to="/flashcards?mode=due"
                  className="rounded-xl bg-brand px-4 py-2 text-xs font-bold text-white hover:bg-brand-dark"
                >
                  Study Due Cards ({data.flashcards.due_today ?? 0})
                </Link>
                <Link
                  to="/quizzes?mode=mock"
                  className="rounded-xl border border-line bg-page px-4 py-2 text-xs font-bold text-[#000047] hover:bg-brand-soft"
                >
                  ⏱️ Take Mock Exam
                </Link>
              </div>
            </Card>
          </div>

          <div className="mt-6 grid gap-6 md:grid-cols-2">
            <Card title="Quiz score trend">
              {data.quizzes.trend.length === 0 ? (
                <p className="mt-4 text-sm text-muted">Take a quiz to see your score trend here.</p>
              ) : (
                <div className="mt-6 flex h-48 items-end gap-3">
                  {data.quizzes.trend.map((t, i) => (
                    <div
                      key={i}
                      className="flex flex-1 flex-col items-center justify-end"
                      title={`${t.quiz}: ${t.percent}%`}
                    >
                      <span className="text-xs font-bold text-[#000047]">{t.percent}%</span>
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
                        <span className="font-semibold text-[#000047]">{t.topic}</span>
                        <span className="text-muted">
                          {t.percent}% ({t.correct}/{t.total})
                        </span>
                      </div>
                      <div className="mt-1 h-2 rounded-full bg-line">
                        <div
                          className={`h-2 rounded-full ${scoreColor(t.percent)}`}
                          style={{ width: `${t.percent}%` }}
                        />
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
                    <div
                      key={f.topic}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-page p-3 text-sm"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-[#000047]">{f.topic}</span>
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
                      <Link
                        to={`/visuals?topic=${encodeURIComponent(f.topic)}`}
                        className="text-xs font-semibold text-brand hover:underline"
                      >
                        Visualize →
                      </Link>
                    </div>
                  ))}
                  <div className="flex gap-2 pt-1">
                    <Link
                      to="/quizzes"
                      className="rounded-xl bg-brand px-4 py-2 text-xs font-semibold text-white hover:bg-brand-dark"
                    >
                      Practice a quiz
                    </Link>
                    <Link
                      to="/flashcards"
                      className="rounded-xl border border-line px-4 py-2 text-xs font-semibold hover:bg-brand-soft"
                    >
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
                      className="block rounded-xl border border-line bg-page p-3 text-sm transition hover:border-brand hover:bg-brand-soft"
                    >
                      <span className="font-semibold text-[#000047]">{c.front}</span>
                      <span className="ml-2 text-xs text-muted">{c.topic}</span>
                    </Link>
                  ))}
                </div>
              )}
            </Card>

            <Card title="Study activity (last 14 days)">
              <div className="mt-6 flex h-28 items-end gap-1.5">
                {data.activity.map((d) => (
                  <div
                    key={d.date}
                    className="flex flex-1 flex-col items-center justify-end"
                    title={`${d.date}: ${d.count}`}
                  >
                    <div
                      className={`w-full rounded-t ${d.count > 0 ? 'bg-brand' : 'bg-line'}`}
                      style={{
                        height: `${d.count > 0 ? Math.max(8, (d.count / maxActivity) * 80) : 4}px`,
                      }}
                    />
                  </div>
                ))}
              </div>
              <div className="mt-2 flex justify-between text-[10px] text-muted">
                <span>{data.activity[0].date.slice(5)}</span>
                <span>today</span>
              </div>
              <p className="mt-3 text-xs text-muted">
                Counts quiz attempts, questions asked, summaries, diagrams, and cards reviewed.
              </p>
            </Card>

            <Card
              title="Your plan"
              action={
                <Link to="/plans" className="text-xs font-semibold text-brand hover:underline">
                  Manage plan →
                </Link>
              }
            >
              <p className="mt-3 text-sm font-bold text-[#000047]">
                {data.plan === 'premium' ? '⭐ Premium' : 'Free'} plan
              </p>
              <div className="mt-3 flex justify-between text-sm">
                <span className="text-muted">AI requests this month</span>
                <span className="font-bold text-[#000047]">
                  {data.ai_used} / {data.ai_limit}
                </span>
              </div>
              <div className="mt-1.5 h-2.5 rounded-full bg-line">
                <div
                  className="h-2.5 rounded-full bg-gradient-to-r from-[#000047] to-[#000075]"
                  style={{ width: `${aiPercent}%` }}
                />
              </div>
              <div className="mt-3 flex justify-between text-sm">
                <span className="text-muted">Documents</span>
                <span className="font-bold text-[#000047]">
                  {data.documents.count} / {data.documents.limit ?? 'unlimited'}
                </span>
              </div>
            </Card>
          </div>
        </>
      )}
    </AppShell>
  )
}
