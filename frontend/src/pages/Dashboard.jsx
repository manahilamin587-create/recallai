import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import AppShell from '../components/AppShell.jsx'
import DashboardCustomizer from '../components/DashboardCustomizer.jsx'
import { NavIcon } from '../components/NavIcons.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { ALL_TOOLS, useTheme } from '../context/ThemeContext.jsx'
import { api } from '../lib/api'

const scoreBarColor = (p) =>
  p >= 70 ? 'bg-emerald-500' : p >= 40 ? 'bg-amber-400' : 'bg-rose-500'

function MetricCard({ iconName, label, value, sub, progress, to }) {
  const inner = (
    <div className="flex h-full flex-col justify-between rounded-2xl border border-line bg-card p-5 shadow-xs transition hover:-translate-y-0.5 hover:border-brand/50 hover:shadow-md">
      <div className="flex items-center justify-between gap-2">
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-soft text-brand">
          <NavIcon name={iconName} />
        </span>
        <span className="text-[11px] font-semibold text-muted">{sub}</span>
      </div>
      <div className="mt-4">
        <p className="text-xs font-bold uppercase tracking-wider text-muted">{label}</p>
        <p className="mt-1 text-2xl font-extrabold text-brand-dark sm:text-3xl">{value}</p>
      </div>
      {typeof progress === 'number' && (
        <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-brand-soft">
          <div
            className="h-full rounded-full bg-brand transition-all duration-500"
            style={{ width: `${Math.max(4, Math.min(100, progress))}%` }}
          />
        </div>
      )}
    </div>
  )
  return to ? (
    <Link to={to} className="block h-full">
      {inner}
    </Link>
  ) : (
    inner
  )
}

function MiniCalendar({ upcomingExams = [] }) {
  const [now] = useState(() => new Date())
  const year = now.getFullYear()
  const month = now.getMonth()
  const todayDate = now.getDate()
  const monthLabel = now.toLocaleString('en-US', { month: 'long', year: 'numeric' })

  const firstDayOffset = (new Date(year, month, 1).getDay() + 6) % 7 // Mon = 0
  const daysInMonth = new Date(year, month + 1, 0).getDate()

  const examByDay = useMemo(() => {
    const map = {}
    for (const ex of upcomingExams) {
      if (!ex.exam_date) continue
      const [ey, em, ed] = ex.exam_date.split('-').map(Number)
      if (ey === year && em === month + 1) {
        map[ed] = ex.title
      }
    }
    return map
  }, [upcomingExams, year, month])

  const cells = []
  for (let i = 0; i < firstDayOffset; i++) cells.push(null)
  for (let d = 1; d <= daysInMonth; d++) cells.push(d)

  return (
    <div
      className="rounded-3xl border border-line p-5 shadow-xs"
      style={{ background: 'var(--season-calendar-bg)' }}
    >
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-extrabold text-brand-dark">{monthLabel}</h3>
        <Link to="/planner" className="text-xs font-bold text-brand hover:underline">
          Planner →
        </Link>
      </div>
      <div className="mt-3 grid grid-cols-7 gap-1 text-center text-[10px] font-bold text-muted">
        {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => (
          <span key={i}>{d}</span>
        ))}
      </div>
      <div className="mt-2 grid grid-cols-7 gap-1 text-center text-xs">
        {cells.map((day, idx) => {
          if (!day) return <span key={idx} className="h-7" />
          const isToday = day === todayDate
          const examTitle = examByDay[day]
          return (
            <div
              key={idx}
              title={examTitle ? `Exam: ${examTitle}` : undefined}
              className={`mx-auto flex h-7 w-7 items-center justify-center rounded-full font-semibold transition ${
                isToday
                  ? 'bg-brand text-white shadow-xs'
                  : examTitle
                    ? 'bg-amber-200 text-amber-950 ring-2 ring-amber-400'
                    : 'text-ink hover:bg-card/80'
              }`}
            >
              {day}
            </div>
          )
        })}
      </div>
      {upcomingExams.length > 0 && (
        <p className="mt-3 truncate text-[11px] font-semibold text-brand-dark">
          Next exam: {upcomingExams[0].title} ({upcomingExams[0].days_remaining}d left)
        </p>
      )}
    </div>
  )
}

function FocusTimerWidget() {
  const [preset, setPreset] = useState(25)
  const [secondsLeft, setSecondsLeft] = useState(25 * 60)
  const [running, setRunning] = useState(false)

  useEffect(() => {
    if (!running) return
    const timer = setInterval(() => {
      setSecondsLeft((s) => {
        if (s <= 1) {
          setRunning(false)
          return 0
        }
        return s - 1
      })
    }, 1000)
    return () => clearInterval(timer)
  }, [running])

  function choosePreset(mins) {
    setRunning(false)
    setPreset(mins)
    setSecondsLeft(mins * 60)
  }

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0')
  const ss = String(secondsLeft % 60).padStart(2, '0')

  return (
    <div className="rounded-3xl border border-line bg-card p-5 shadow-xs">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-extrabold text-brand-dark">Focus Timer</h3>
        <div className="flex gap-1">
          {[15, 25, 45].map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => choosePreset(m)}
              className={`rounded-lg px-2 py-0.5 text-[11px] font-bold transition ${
                preset === m ? 'bg-brand text-white' : 'bg-page text-muted hover:text-ink'
              }`}
            >
              {m}m
            </button>
          ))}
        </div>
      </div>
      <div className="mt-3 flex items-center justify-between rounded-2xl bg-page px-4 py-3">
        <span className="font-mono text-2xl font-extrabold tracking-tight text-brand-dark">
          {mm}:{ss}
        </span>
        <div className="flex gap-1.5">
          <button
            type="button"
            onClick={() => setRunning((r) => !r)}
            className="rounded-xl bg-brand px-3.5 py-1.5 text-xs font-bold text-white hover:bg-brand-dark"
          >
            {running ? 'Pause' : secondsLeft === 0 ? 'Done' : 'Start'}
          </button>
          <button
            type="button"
            onClick={() => choosePreset(preset)}
            className="rounded-xl border border-line bg-card px-2.5 py-1.5 text-xs font-bold text-muted hover:text-ink"
          >
            Reset
          </button>
        </div>
      </div>
    </div>
  )
}

export default function Dashboard() {
  const { session } = useAuth()
  const { prefs, updatePrefs } = useTheme()
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [customizerOpen, setCustomizerOpen] = useState(false)
  const [chartMode, setChartMode] = useState('activity')
  const [newCheckItem, setNewCheckItem] = useState('')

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

  function addPersonalTask(e) {
    e.preventDefault()
    const text = newCheckItem.trim()
    if (!text) return
    updatePrefs((prev) => ({
      ...prev,
      personalChecklist: [
        ...(prev.personalChecklist || []),
        { id: Date.now().toString(), text, done: false },
      ],
    }))
    setNewCheckItem('')
  }

  function togglePersonalTask(id) {
    updatePrefs((prev) => ({
      ...prev,
      personalChecklist: (prev.personalChecklist || []).map((item) =>
        item.id === id ? { ...item, done: !item.done } : item
      ),
    }))
  }

  function removePersonalTask(id) {
    updatePrefs((prev) => ({
      ...prev,
      personalChecklist: (prev.personalChecklist || []).filter((item) => item.id !== id),
    }))
  }

  const email = session?.user?.email || ''
  const displayName = prefs.displayName?.trim() || email.split('@')[0] || 'Student'
  const compact = prefs.density === 'compact'
  const w = prefs.widgets || {}

  const maxActivity = Math.max(1, ...(data?.activity?.map((d) => d.count) || [0]))
  const aiPercent = data ? Math.min(100, (data.ai_used / data.ai_limit) * 100) : 0

  const masteryPoints = useMemo(() => {
    if (!data) return 0
    const quizScore = data.quizzes?.average_percent ? Math.round(data.quizzes.average_percent * 0.25) : 0
    const cardScore = data.flashcards?.total
      ? Math.round((data.flashcards.reviewed / data.flashcards.total) * 15)
      : 0
    const docScore = Math.min(10, (data.documents?.count || 0) * 2)
    return Math.min(50, Math.max(4, quizScore + cardScore + docScore))
  }, [data])

  const pinnedToolObjects = useMemo(
    () =>
      (prefs.pinnedTools || [])
        .map((path) => ALL_TOOLS.find((t) => t.to === path))
        .filter(Boolean)
        .slice(0, 4),
    [prefs.pinnedTools]
  )

  const recentDocs = data?.documents?.recent || []
  const topFocus = data?.focus?.[0] || null

  return (
    <AppShell>
      {/* Top Greeting Header (EduFlow style) */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-brand-dark sm:text-3xl">
            Welcome back, {displayName}
          </h1>
          <p className="mt-1 text-sm text-muted">{prefs.studyGoal}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-extrabold text-amber-900 shadow-2xs">
            <span>{data?.streak_days || 0} Day Streak</span>
          </div>
          <button
            type="button"
            onClick={() => setCustomizerOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-full border border-line bg-card px-4 py-2 text-xs font-bold text-brand-dark shadow-2xs transition hover:border-brand hover:bg-brand-soft"
          >
            Customize Dashboard
          </button>
        </div>
      </div>

      {/* Hero Banner with 3 Study Cards (SkillFlow style) */}
      <div
        className={`relative mt-5 overflow-hidden rounded-3xl text-white shadow-lg ${
          compact ? 'p-5' : 'p-6 sm:p-7'
        }`}
        style={{ background: 'var(--season-hero)' }}
      >
        <div className="grid items-center gap-6 lg:grid-cols-12">
          <div className="lg:col-span-5">
            <span className="inline-block rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold text-white/95 ring-1 ring-white/20">
              {data ? `${data.plan === 'premium' ? 'Premium' : 'Free'} Workspace` : 'RecallAI Workspace'}
            </span>
            <h2 className="mt-3 text-xl font-extrabold leading-snug sm:text-2xl">
              {data && data.flashcards?.due_today > 0
                ? `${data.flashcards.due_today} flashcards due today — keep the momentum going.`
                : 'Your study hub is ready. Pick a source or run a mock exam.'}
            </h2>
            <p className="mt-1.5 text-xs text-white/80">
              {data?.upcoming_exam
                ? `Next exam: ${data.upcoming_exam.title} in ${data.upcoming_exam.days_remaining} day(s).`
                : 'Ask cited questions, build quizzes, or visualize tough concepts.'}
            </p>
            <div className="mt-5 flex flex-wrap gap-2.5">
              <Link
                to="/library"
                className="inline-flex items-center gap-2 rounded-full bg-card px-4 py-2 text-xs font-extrabold text-brand-dark shadow-xs transition hover:opacity-95"
              >
                <span>Open Library</span>
                <span>→</span>
              </Link>
              <Link
                to="/papers"
                className="inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-4 py-2 text-xs font-bold text-white transition hover:bg-white/20"
              >
                Past Papers
              </Link>
            </div>
          </div>

          {/* 3 Recent Study Cards */}
          <div className="grid gap-3 sm:grid-cols-3 lg:col-span-7">
            {[0, 1, 2].map((idx) => {
              const doc = recentDocs[idx]
              if (!doc) {
                return (
                  <Link
                    key={idx}
                    to="/library"
                    className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/30 bg-white/10 p-4 text-center text-white/85 transition hover:bg-white/15"
                  >
                    <span className="text-xl">+</span>
                    <span className="mt-1 text-xs font-bold">Add Study Source</span>
                    <span className="mt-0.5 text-[10px] text-white/65">PDF or YouTube</span>
                  </Link>
                )
              }
              return (
                <Link
                  key={doc.id}
                  to={`/documents/${doc.id}`}
                  className="group flex flex-col justify-between rounded-2xl bg-card p-4 text-ink shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
                >
                  <div>
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-brand-soft text-brand">
                        <NavIcon name={doc.source_type === 'youtube' ? '/visuals' : '/chat'} />
                      </span>
                      <span className="text-[11px] font-bold uppercase tracking-wider text-muted">
                        {doc.source_type === 'youtube' ? 'Video' : 'PDF'}
                      </span>
                    </div>
                    <p className="mt-3 line-clamp-2 text-xs font-extrabold text-brand-dark group-hover:text-brand">
                      {doc.title}
                    </p>
                  </div>
                  <div className="mt-3">
                    <div className="flex items-center justify-between text-[10px] font-semibold text-muted">
                      <span>{doc.source_type === 'youtube' ? 'Lecture' : 'Document'}</span>
                      <span>
                        {doc.page_count} {doc.source_type === 'youtube' ? 'min' : 'pgs'}
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-brand-soft">
                      <div className="h-full w-4/5 rounded-full bg-brand" />
                    </div>
                  </div>
                </Link>
              )
            })}
          </div>
        </div>
      </div>

      {error && <p className="mt-5 rounded-2xl bg-red-50 p-4 text-sm text-red-700">{error}</p>}
      {!data && !error && <p className="mt-6 text-sm text-muted">Loading your dashboard...</p>}

      {data && (
        <div className={compact ? 'mt-5 space-y-4' : 'mt-6 space-y-6'}>
          {/* 4 KPI Metric Cards (EduFlow style) */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <MetricCard
              iconName="/library"
              label="Study Sources"
              value={`${data.documents.count}`}
              sub={`of ${data.documents.limit ?? '∞'} max`}
              progress={
                data.documents.limit ? (data.documents.count / data.documents.limit) * 100 : 100
              }
              to="/library"
            />
            <MetricCard
              iconName="/tutor"
              label="Mastery Level"
              value={
                data.quizzes.average_percent === null ? '–' : `${data.quizzes.average_percent}%`
              }
              sub={
                data.quizzes.best_percent === null
                  ? 'No quiz yet'
                  : `Best ${data.quizzes.best_percent}%`
              }
              progress={data.quizzes.average_percent ?? 0}
              to="/quizzes"
            />
            <MetricCard
              iconName="/flashcards"
              label="Cards Due Today"
              value={data.flashcards.due_today ?? 0}
              sub={`${data.flashcards.difficult} hard · ${data.flashcards.total} total`}
              progress={
                data.flashcards.total
                  ? (data.flashcards.reviewed / data.flashcards.total) * 100
                  : 0
              }
              to="/flashcards?mode=due"
            />
            <MetricCard
              iconName="/quizzes"
              label="Quiz Attempts"
              value={data.quizzes.attempts}
              sub={`${data.quizzes.count} quiz${data.quizzes.count === 1 ? '' : 'zes'} built`}
              progress={Math.min(100, data.quizzes.attempts * 15)}
              to="/quizzes"
            />
          </div>

          {/* Middle Bento Row: Capsule Activity Chart + Mastery Rank Card (SkillFlow style) */}
          {(w.activityChart !== false || w.masteryCard !== false) && (
            <div className="grid gap-5 lg:grid-cols-12">
              {w.activityChart !== false && (
                <div
                  className={`${
                    w.masteryCard !== false ? 'lg:col-span-7' : 'lg:col-span-12'
                  } rounded-3xl border border-line p-6 shadow-xs`}
                  style={{ background: 'var(--season-chart-bg)' }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-base font-extrabold text-brand-dark">
                        {chartMode === 'activity' ? 'Study Activity' : 'Quiz Score Trend'}
                      </h2>
                      <p className="text-xs text-muted">
                        {chartMode === 'activity'
                          ? 'Last 14 days of quizzes, Q&A, summaries & card reviews'
                          : 'Your recent quiz accuracy progression'}
                      </p>
                    </div>
                    <div className="inline-flex rounded-full border border-line bg-card p-1 text-xs font-bold">
                      <button
                        type="button"
                        onClick={() => setChartMode('activity')}
                        className={`rounded-full px-3 py-1 transition ${
                          chartMode === 'activity' ? 'bg-brand text-white' : 'text-muted'
                        }`}
                      >
                        14 Days
                      </button>
                      <button
                        type="button"
                        onClick={() => setChartMode('quizzes')}
                        className={`rounded-full px-3 py-1 transition ${
                          chartMode === 'quizzes' ? 'bg-brand text-white' : 'text-muted'
                        }`}
                      >
                        Quizzes
                      </button>
                    </div>
                  </div>

                  {chartMode === 'activity' ? (
                    <div className="mt-6">
                      <div className="flex h-40 items-end gap-2">
                        {data.activity.map((d) => {
                          const pct =
                            d.count > 0 ? Math.max(18, Math.round((d.count / maxActivity) * 100)) : 8
                          return (
                            <div
                              key={d.date}
                              className="group flex flex-1 flex-col items-center gap-1.5"
                              title={`${d.date}: ${d.count} actions`}
                            >
                              <div className="flex h-32 w-full items-end overflow-hidden rounded-full bg-card/85 p-0.5 shadow-2xs">
                                <div
                                  className="w-full rounded-full transition-all duration-300 group-hover:opacity-85"
                                  style={{
                                    height: `${pct}%`,
                                    background:
                                      d.count > 0 ? 'var(--season-chart-bar)' : 'var(--t-line)',
                                  }}
                                />
                              </div>
                              <span className="text-[10px] font-semibold text-muted">
                                {d.date.slice(8)}
                              </span>
                            </div>
                          )
                        })}
                      </div>
                    </div>
                  ) : data.quizzes.trend.length === 0 ? (
                    <div className="mt-8 rounded-2xl bg-card/80 p-6 text-center text-sm text-muted">
                      Take a practice quiz to see your score progression here.
                    </div>
                  ) : (
                    <div className="mt-6 flex h-40 items-end gap-3">
                      {data.quizzes.trend.map((t, i) => (
                        <div
                          key={i}
                          className="flex flex-1 flex-col items-center gap-1.5"
                          title={`${t.quiz}: ${t.percent}%`}
                        >
                          <span className="text-[11px] font-extrabold text-brand-dark">
                            {t.percent}%
                          </span>
                          <div className="flex h-28 w-full items-end overflow-hidden rounded-full bg-card/85 p-0.5">
                            <div
                              className={`w-full rounded-full ${scoreBarColor(t.percent)}`}
                              style={{ height: `${Math.max(12, t.percent)}%` }}
                            />
                          </div>
                          <span className="text-[10px] font-semibold text-muted">
                            {t.date.slice(5)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {w.masteryCard !== false && (
                <div
                  className={`${
                    w.activityChart !== false ? 'lg:col-span-5' : 'lg:col-span-12'
                  } flex flex-col justify-between rounded-3xl border border-line p-6 shadow-xs`}
                  style={{ background: 'var(--season-rank-bg)' }}
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <h2 className="text-base font-extrabold text-brand-dark">Study Rank</h2>
                      <span className="text-sm font-extrabold text-brand-dark">
                        {masteryPoints}/50
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-muted">
                      Earned from quiz mastery, card reviews &amp; sources
                    </p>

                    <div className="relative mt-5 h-3 w-full rounded-full bg-card/90 p-0.5 shadow-2xs">
                      <div
                        className="h-full rounded-full bg-brand transition-all duration-500"
                        style={{ width: `${Math.max(8, (masteryPoints / 50) * 100)}%` }}
                      />
                    </div>
                  </div>

                  <div className="mt-5 grid grid-cols-2 gap-3">
                    <div className="rounded-2xl bg-card p-4 shadow-2xs">
                      <p className="text-xs font-bold uppercase tracking-wider text-muted">Reviewed</p>
                      <p className="mt-2 text-xl font-extrabold text-brand-dark">
                        {data.flashcards.reviewed}/{data.flashcards.total}
                      </p>
                      <p className="text-[11px] font-semibold text-muted">Flashcards</p>
                    </div>
                    <div className="rounded-2xl bg-card p-4 shadow-2xs">
                      <p className="text-xs font-bold uppercase tracking-wider text-muted">Best Score</p>
                      <p className="mt-2 text-xl font-extrabold text-brand-dark">
                        {data.quizzes.best_percent ?? 0}%
                      </p>
                      <p className="text-[11px] font-semibold text-muted">Practice Quizzes</p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Main Lower Bento Row: Tasks & Checklist + Right Sidebar Widgets */}
          <div className="grid gap-5 lg:grid-cols-12">
            {w.todayTasks !== false && (
              <div className="space-y-5 lg:col-span-7">
                <div className="rounded-3xl border border-line bg-card p-6 shadow-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="text-base font-extrabold text-brand-dark">
                        Active Revision &amp; Tasks
                      </h2>
                      <p className="text-xs text-muted">
                        Scheduled tasks for today plus your personal study checklist
                      </p>
                    </div>
                    <Link
                      to="/planner"
                      className="rounded-full border border-line bg-page px-3 py-1.5 text-xs font-bold text-brand hover:bg-brand-soft"
                    >
                      Open Planner →
                    </Link>
                  </div>

                  {data.upcoming_exam && (
                    <div className="mt-3 inline-flex items-center gap-2 rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-950">
                      <span>{data.upcoming_exam.title}</span>
                      <span>·</span>
                      <span>
                        {data.upcoming_exam.days_remaining > 0
                          ? `${data.upcoming_exam.days_remaining} days left`
                          : 'Exam today!'}
                      </span>
                    </div>
                  )}

                  <div className="mt-4 space-y-2">
                    {(data.today_tasks || []).length === 0 ? (
                      <div className="rounded-2xl border border-dashed border-line bg-page p-4 text-xs text-muted">
                        No planner tasks scheduled today.{' '}
                        <Link to="/planner" className="font-bold text-brand hover:underline">
                          Build a revision schedule
                        </Link>{' '}
                        or add quick items below.
                      </div>
                    ) : (
                      data.today_tasks.map((t) => (
                        <label
                          key={t.id}
                          className="flex cursor-pointer items-center justify-between gap-3 rounded-2xl border border-line bg-page px-4 py-3 text-sm transition hover:border-brand/40"
                        >
                          <span className="flex items-center gap-3">
                            <input
                              type="checkbox"
                              checked={t.done}
                              onChange={() => toggleTodayTask(t)}
                              className="h-4 w-4 accent-brand"
                            />
                            <span
                              className={
                                t.done ? 'text-muted line-through' : 'font-bold text-brand-dark'
                              }
                            >
                              {t.topic}
                            </span>
                          </span>
                          <div className="flex items-center gap-2">
                            <span className="rounded-full bg-card px-2.5 py-0.5 text-[11px] font-semibold text-muted">
                              {t.minutes}m
                            </span>
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                                t.done
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : 'bg-brand-soft text-brand'
                              }`}
                            >
                              {t.done ? 'Done' : 'Pending'}
                            </span>
                          </div>
                        </label>
                      ))
                    )}
                  </div>

                  {/* Student Personal Checklist */}
                  <div className="mt-5 border-t border-line pt-4">
                    <p className="text-xs font-bold uppercase tracking-wider text-muted">
                      My Quick Checklist
                    </p>
                    <form onSubmit={addPersonalTask} className="mt-2 flex gap-2">
                      <input
                        value={newCheckItem}
                        onChange={(e) => setNewCheckItem(e.target.value)}
                        placeholder="Add a personal study goal (e.g. Revise DFS trees)..."
                        className="flex-1 rounded-xl border border-line bg-page px-3.5 py-2 text-xs outline-none focus:border-brand"
                      />
                      <button
                        type="submit"
                        className="rounded-xl bg-brand px-4 py-2 text-xs font-bold text-white hover:bg-brand-dark"
                      >
                        + Add
                      </button>
                    </form>
                    {(prefs.personalChecklist || []).length > 0 && (
                      <div className="mt-2.5 space-y-1.5">
                        {prefs.personalChecklist.map((item) => (
                          <div
                            key={item.id}
                            className="flex items-center justify-between gap-2 rounded-xl border border-line bg-page px-3.5 py-2 text-xs"
                          >
                            <label className="flex flex-1 cursor-pointer items-center gap-2.5">
                              <input
                                type="checkbox"
                                checked={item.done}
                                onChange={() => togglePersonalTask(item.id)}
                                className="h-3.5 w-3.5 accent-brand"
                              />
                              <span
                                className={
                                  item.done ? 'text-muted line-through' : 'font-semibold text-ink'
                                }
                              >
                                {item.text}
                              </span>
                            </label>
                            <button
                              type="button"
                              onClick={() => removePersonalTask(item.id)}
                              className="text-muted hover:text-red-600"
                              aria-label="Remove item"
                            >
                              ×
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Topic Accuracy & Flagged Flashcards */}
                {w.topicAccuracy !== false && (
                  <div className="rounded-3xl border border-line bg-card p-6 shadow-xs">
                    <div className="flex items-center justify-between">
                      <h2 className="text-base font-extrabold text-brand-dark">
                        Topic Accuracy &amp; Focus Areas
                      </h2>
                      <Link to="/quizzes" className="text-xs font-bold text-brand hover:underline">
                        Practice Quiz →
                      </Link>
                    </div>
                    {data.topics.length === 0 ? (
                      <p className="mt-3 text-xs text-muted">
                        Take a quiz to unlock per-topic accuracy bars and smart revision priorities.
                      </p>
                    ) : (
                      <div className="mt-4 grid gap-3 sm:grid-cols-2">
                        {data.topics.slice(0, 6).map((t) => (
                          <div key={t.topic} className="rounded-2xl border border-line bg-page p-3">
                            <div className="flex justify-between text-xs">
                              <span className="truncate font-bold text-brand-dark">{t.topic}</span>
                              <span className="font-semibold text-muted">{t.percent}%</span>
                            </div>
                            <div className="mt-2 h-2 overflow-hidden rounded-full bg-card">
                              <div
                                className={`h-full rounded-full ${scoreBarColor(t.percent)}`}
                                style={{ width: `${t.percent}%` }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {data.flashcards.difficult_cards.length > 0 && (
                      <div className="mt-4 border-t border-line pt-4">
                        <p className="text-xs font-bold text-muted">Difficult Flashcards</p>
                        <div className="mt-2 flex flex-wrap gap-2">
                          {data.flashcards.difficult_cards.slice(0, 4).map((c) => (
                            <Link
                              key={c.id}
                              to={`/flashcards/${c.set_id}`}
                              className="rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-950 hover:bg-amber-100"
                            >
                              {c.front.slice(0, 36)}
                              {c.front.length > 36 ? '…' : ''}
                            </Link>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Right Column: AI Tutor Spotlight + Mini Calendar + Focus Timer + Quick Links */}
            <div
              className={`space-y-5 ${
                w.todayTasks !== false ? 'lg:col-span-5' : 'lg:col-span-12'
              }`}
            >
              {w.aiTutorNudge !== false && (
                <div
                  className="rounded-3xl border border-line p-5 shadow-xs"
                  style={{ background: 'var(--season-tutor-bg)' }}
                >
                  <div className="flex items-center gap-3">
                    <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-brand text-white shadow-xs">
                      <NavIcon name="/tutor" className="h-5 w-5" />
                    </span>
                    <div>
                      <h3 className="text-sm font-extrabold text-brand-dark">Your AI Tutor</h3>
                      <p className="text-[11px] font-semibold text-emerald-700">
                        Online &amp; ready to help
                      </p>
                    </div>
                  </div>
                  <p className="mt-3 rounded-2xl bg-card/90 p-3.5 text-xs leading-relaxed text-ink">
                    {topFocus
                      ? `Notice: "${topFocus.topic}" needs a quick boost${
                          topFocus.quiz_percent !== null ? ` (${topFocus.quiz_percent}% quiz avg)` : ''
                        }. Open a visual walkthrough or concept guide.`
                      : 'Ask anything from your course notes with exact citations, or explore any topic with examples in General AI Tutor.'}
                  </p>
                  <div className="mt-3 flex gap-2">
                    <Link
                      to={topFocus ? `/visuals?topic=${encodeURIComponent(topFocus.topic)}` : '/tutor'}
                      className="flex-1 rounded-xl bg-brand px-4 py-2.5 text-center text-xs font-bold text-white shadow-xs transition hover:bg-brand-dark"
                    >
                      {topFocus ? `Visualize ${topFocus.topic.slice(0, 18)} →` : 'Start AI Session →'}
                    </Link>
                    <Link
                      to="/chat"
                      className="rounded-xl border border-line bg-card px-3.5 py-2.5 text-xs font-bold text-brand-dark hover:bg-brand-soft"
                    >
                      Ask Sources
                    </Link>
                  </div>
                </div>
              )}

              {w.miniCalendar !== false && (
                <MiniCalendar upcomingExams={data.upcoming_exams || []} />
              )}

              {w.focusTimer !== false && <FocusTimerWidget />}

              {w.quickLinks !== false && (
                <div className="rounded-3xl border border-line bg-card p-5 shadow-xs">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-extrabold text-brand-dark">Quick Links</h3>
                    <button
                      type="button"
                      onClick={() => setCustomizerOpen(true)}
                      className="text-[11px] font-bold text-brand hover:underline"
                    >
                      Edit pins
                    </button>
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-2.5">
                    {pinnedToolObjects.map((tool) => (
                      <Link
                        key={tool.to}
                        to={tool.to}
                        className="group flex flex-col items-center justify-center rounded-2xl border border-line bg-page p-3.5 text-center transition hover:border-brand hover:bg-brand-soft"
                      >
                        <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-card text-brand shadow-2xs group-hover:bg-brand group-hover:text-white">
                          <NavIcon name={tool.to} />
                        </span>
                        <span className="mt-2 text-xs font-extrabold text-brand-dark group-hover:text-brand">
                          {tool.label}
                        </span>
                        <span className="text-[10px] text-muted">{tool.desc}</span>
                      </Link>
                    ))}
                  </div>
                </div>
              )}

              {w.planUsage !== false && (
                <div className="rounded-3xl border border-line bg-card p-5 shadow-xs">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-extrabold text-brand-dark">
                      {data.plan === 'premium' ? 'Premium Plan' : 'Free Plan'}
                    </h3>
                    <Link to="/plans" className="text-xs font-bold text-brand hover:underline">
                      Manage →
                    </Link>
                  </div>
                  <div className="mt-3 flex justify-between text-xs">
                    <span className="text-muted">AI requests this month</span>
                    <span className="font-bold text-brand-dark">
                      {data.ai_used} / {data.ai_limit}
                    </span>
                  </div>
                  <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-brand-soft">
                    <div
                      className="h-full rounded-full bg-brand"
                      style={{ width: `${aiPercent}%` }}
                    />
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <DashboardCustomizer open={customizerOpen} onClose={() => setCustomizerOpen(false)} />
    </AppShell>
  )
}
