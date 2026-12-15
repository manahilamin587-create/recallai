import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import AppShell from '../components/AppShell.jsx'
import { api } from '../lib/api'

const KIND_META = {
  topic_review: { icon: '📘', label: 'Topic Review', pill: 'bg-brand-soft text-brand', dot: 'bg-brand' },
  flashcards: { icon: '🗂️', label: 'Flashcards', pill: 'bg-emerald-100 text-emerald-800', dot: 'bg-emerald-500' },
  quiz: { icon: '✅', label: 'Practice Quiz', pill: 'bg-amber-100 text-amber-900', dot: 'bg-amber-500' },
  mock_exam: { icon: '⏱️', label: 'Mock Exam', pill: 'bg-red-100 text-red-800', dot: 'bg-red-500' },
  rest: { icon: '🌙', label: 'Light Recap', pill: 'bg-slate-100 text-slate-700', dot: 'bg-slate-400' },
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

function taskLink(task) {
  if (task.kind === 'flashcards') return { to: '/flashcards?mode=due', label: 'Study due cards →' }
  if (task.kind === 'mock_exam') return { to: '/quizzes?mode=mock', label: 'Start mock exam →' }
  if (task.kind === 'quiz') return { to: '/quizzes', label: 'Go to quizzes →' }
  if (task.kind === 'topic_review') {
    return { to: `/visuals?topic=${encodeURIComponent(task.topic)}`, label: 'Study visually →' }
  }
  return { to: '/flashcards', label: 'Quick review →' }
}

function formatDateHeading(isoDate) {
  const today = new Date().toISOString().slice(0, 10)
  const tomorrow = new Date(Date.now() + 86400000).toISOString().slice(0, 10)
  const dt = new Date(`${isoDate}T00:00:00`)
  const pretty = dt.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })
  if (isoDate === today) return `Today · ${pretty}`
  if (isoDate === tomorrow) return `Tomorrow · ${pretty}`
  return pretty
}

function exportPlanToICS(plan, tasks) {
  const pad = (n) => String(n).padStart(2, '0')
  const [hh, mm] = (plan.reminder_time || '18:00').split(':').map((x) => Number(x) || 0)
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//RecallAI//Revision Planner//EN',
    'CALSCALE:GREGORIAN',
  ]

  // Exam day all-day event
  const examCompact = plan.exam_date.replace(/-/g, '')
  lines.push(
    'BEGIN:VEVENT',
    `UID:exam-${plan.id}@recallai`,
    `DTSTART;VALUE=DATE:${examCompact}`,
    `SUMMARY:🎯 EXAM: ${plan.title}`,
    `DESCRIPTION:Exam day for ${plan.title}. Created by RecallAI Revision Planner.`,
    'BEGIN:VALARM',
    'TRIGGER:-PT12H',
    'ACTION:DISPLAY',
    `DESCRIPTION:Exam tomorrow: ${plan.title}`,
    'END:VALARM',
    'END:VEVENT'
  )

  // Group daily tasks into one study block per day
  const byDay = {}
  for (const t of tasks) {
    byDay[t.task_date] = byDay[t.task_date] || []
    byDay[t.task_date].push(t)
  }
  for (const [iso, dayTasks] of Object.entries(byDay)) {
    const compact = iso.replace(/-/g, '')
    const totalMins = dayTasks.reduce((s, t) => s + (t.minutes || 20), 0)
    const startH = pad(hh)
    const startM = pad(mm)
    const endDate = new Date(`${iso}T${startH}:${startM}:00`)
    endDate.setMinutes(endDate.getMinutes() + totalMins)
    const endStamp = `${compact}T${pad(endDate.getHours())}${pad(endDate.getMinutes())}00`
    const desc = dayTasks.map((t) => `- [${t.kind}] ${t.topic} (${t.minutes} min)`).join('\\n')
    lines.push(
      'BEGIN:VEVENT',
      `UID:day-${plan.id}-${compact}@recallai`,
      `DTSTART:${compact}T${startH}${startM}00`,
      `DTEND:${endStamp}`,
      `SUMMARY:📚 RecallAI Study: ${plan.title} (${dayTasks.length} tasks)`,
      `DESCRIPTION:${desc}`,
      'BEGIN:VALARM',
      'TRIGGER:-PT15M',
      'ACTION:DISPLAY',
      `DESCRIPTION:Time to study for ${plan.title}!`,
      'END:VALARM',
      'END:VEVENT'
    )
  }

  lines.push('END:VCALENDAR')
  const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `${plan.title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-schedule.ics`
  a.click()
  URL.revokeObjectURL(url)
}

function defaultExamDate() {
  const dt = new Date(Date.now() + 14 * 86400000)
  return dt.toISOString().slice(0, 10)
}

export default function Planner() {
  const [plans, setPlans] = useState([])
  const [activePlanId, setActivePlanId] = useState('')
  const [activePlan, setActivePlan] = useState(null)
  const [tasks, setTasks] = useState([])
  const [documents, setDocuments] = useState([])
  const [selectedDocs, setSelectedDocs] = useState([])
  const [loading, setLoading] = useState(true)
  const [creating, setCreating] = useState(false)
  const [viewMode, setViewMode] = useState('calendar') // 'calendar' | 'list'
  const [showCreate, setShowCreate] = useState(false)
  const [error, setError] = useState('')

  // Form fields
  const [title, setTitle] = useState('')
  const [examDate, setExamDate] = useState(defaultExamDate)
  const [minutesPerDay, setMinutesPerDay] = useState(60)
  const [reminderTime, setReminderTime] = useState('18:00')

  // Calendar state
  const now = new Date()
  const [calYear, setCalYear] = useState(now.getFullYear())
  const [calMonth, setCalMonth] = useState(now.getMonth())
  const [selectedDate, setSelectedDate] = useState(now.toISOString().slice(0, 10))

  // Reminder notification state
  const notifSupported = typeof window !== 'undefined' && 'Notification' in window
  const [notifPerm, setNotifPerm] = useState(() =>
    notifSupported ? window.Notification.permission : 'unsupported'
  )
  const [reminderNotice, setReminderNotice] = useState('')

  async function loadPlans(selectId = '') {
    try {
      const res = await api.listStudyPlans()
      const list = res.plans || []
      setPlans(list)
      const target = selectId || activePlanId || list[0]?.id || ''
      setActivePlanId(target)
      if (list.length === 0) setShowCreate(true)
    } catch (e) {
      setError(e.message)
    }
    setLoading(false)
  }

  useEffect(() => {
    loadPlans()
    api
      .listDocuments()
      .then((d) => setDocuments((d.documents || []).filter((x) => x.status === 'ready')))
      .catch(() => {})
  }, [])

  useEffect(() => {
    if (!activePlanId) {
      setActivePlan(null)
      setTasks([])
      return
    }
    api
      .getStudyPlan(activePlanId)
      .then((res) => {
        setActivePlan(res.plan)
        setTasks(res.tasks || [])
        if (res.tasks?.length) {
          const todayStr = new Date().toISOString().slice(0, 10)
          const hasToday = res.tasks.some((t) => t.task_date === todayStr)
          const focusIso = hasToday ? todayStr : res.tasks[0].task_date
          setSelectedDate(focusIso)
          const focusDt = new Date(`${focusIso}T00:00:00`)
          setCalYear(focusDt.getFullYear())
          setCalMonth(focusDt.getMonth())
        }
      })
      .catch((e) => setError(e.message))
  }, [activePlanId])

  // Check daily study reminder while page is open
  useEffect(() => {
    if (!notifSupported || notifPerm !== 'granted' || !activePlan) return
    const checkReminder = () => {
      const d = new Date()
      const hhmm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
      const todayIso = d.toISOString().slice(0, 10)
      const sentKey = `recallai_reminded_${activePlan.id}_${todayIso}`
      if (hhmm === (activePlan.reminder_time || '18:00') && !localStorage.getItem(sentKey)) {
        const pending = tasks.filter((t) => t.task_date === todayIso && !t.done).length
        if (pending > 0) {
          localStorage.setItem(sentKey, '1')
          new window.Notification(`📚 RecallAI Study Reminder: ${activePlan.title}`, {
            body: `You have ${pending} revision task(s) scheduled today!`,
          })
        }
      }
    }
    const timer = setInterval(checkReminder, 30000)
    return () => clearInterval(timer)
  }, [notifSupported, notifPerm, activePlan, tasks])

  async function enableReminders() {
    if (!notifSupported) return
    const perm = await window.Notification.requestPermission()
    setNotifPerm(perm)
    if (perm === 'granted') {
      setReminderNotice('Browser reminders enabled! You can also export .ics to Google/Phone Calendar.')
      new window.Notification('🔔 RecallAI Reminders Active', {
        body: activePlan
          ? `We'll remind you daily at ${activePlan.reminder_time || '18:00'} for "${activePlan.title}".`
          : 'Daily study reminders are now enabled.',
      })
    } else {
      setReminderNotice('Notification permission was blocked by the browser. Use Export .ics for phone/Google Calendar reminders.')
    }
  }

  async function handleCreate(e) {
    e.preventDefault()
    if (creating) return
    setError('')
    setCreating(true)
    try {
      const res = await api.createStudyPlan({
        title,
        exam_date: examDate,
        minutes_per_day: Number(minutesPerDay),
        reminder_time: reminderTime,
        document_ids: selectedDocs.length ? selectedDocs : null,
      })
      setTitle('')
      setSelectedDocs([])
      setShowCreate(false)
      await loadPlans(res.plan.id)
      setActivePlan(res.plan)
      setTasks(res.tasks || [])
    } catch (err) {
      setError(err.message)
    }
    setCreating(false)
  }

  async function toggleTask(task) {
    setError('')
    const nextDone = !task.done
    setTasks((list) => list.map((t) => (t.id === task.id ? { ...t, done: nextDone } : t)))
    try {
      await api.updateStudyTask(task.id, nextDone)
      api.listStudyPlans().then((r) => setPlans(r.plans || [])).catch(() => {})
    } catch (err) {
      setTasks((list) => list.map((t) => (t.id === task.id ? { ...t, done: task.done } : t)))
      setError(err.message)
    }
  }

  async function handleDeletePlan(plan) {
    if (!window.confirm(`Delete revision plan "${plan.title}"?`)) return
    setError('')
    try {
      await api.deleteStudyPlan(plan.id)
      setActivePlanId('')
      await loadPlans()
    } catch (err) {
      setError(err.message)
    }
  }

  const tasksByDate = useMemo(() => {
    const map = {}
    for (const t of tasks) {
      map[t.task_date] = map[t.task_date] || []
      map[t.task_date].push(t)
    }
    return map
  }, [tasks])

  const groupedDates = useMemo(() => Object.keys(tasksByDate).sort(), [tasksByDate])
  const doneCount = tasks.filter((t) => t.done).length
  const progressPct = tasks.length ? Math.round((100 * doneCount) / tasks.length) : 0

  // Build calendar cells for (calYear, calMonth)
  const calendarCells = useMemo(() => {
    const firstDay = new Date(calYear, calMonth, 1).getDay()
    const daysInMonth = new Date(calYear, calMonth + 1, 0).getDate()
    const cells = []
    for (let i = 0; i < firstDay; i += 1) cells.push(null)
    for (let day = 1; day <= daysInMonth; day += 1) {
      const iso = `${calYear}-${String(calMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
      cells.push({ day, iso })
    }
    return cells
  }, [calYear, calMonth])

  const monthLabel = new Date(calYear, calMonth, 1).toLocaleDateString(undefined, {
    month: 'long',
    year: 'numeric',
  })
  const todayIso = new Date().toISOString().slice(0, 10)
  const selectedDayTasks = tasksByDate[selectedDate] || []

  function shiftMonth(delta) {
    const d = new Date(calYear, calMonth + delta, 1)
    setCalYear(d.getFullYear())
    setCalMonth(d.getMonth())
  }

  return (
    <AppShell>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold text-[#000047]">Revision Planner &amp; Calendar</h1>
          <p className="mt-1 text-muted">
            Builds a day-by-day study schedule prioritizing your weak topics, difficult flashcards, and timed mock exams — 0 AI requests used.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowCreate((s) => !s)}
          className="rounded-xl bg-brand px-5 py-2.5 text-sm font-bold text-white shadow-xs hover:bg-brand-dark"
        >
          {showCreate ? 'Close form' : '+ New Revision Plan'}
        </button>
      </div>

      {error && <p className="mt-4 rounded-xl bg-red-50 p-4 text-sm text-red-700">{error}</p>}
      {reminderNotice && (
        <p className="mt-4 rounded-xl border border-brand/25 bg-brand-soft p-3.5 text-xs font-semibold text-brand">
          🔔 {reminderNotice}
        </p>
      )}

      {/* Create Revision Plan Form */}
      {showCreate && (
        <form onSubmit={handleCreate} className="mt-6 rounded-3xl border border-line bg-card p-6 shadow-xs">
          <h2 className="text-lg font-extrabold text-[#000047]">Create a Revision Plan</h2>
          <p className="mt-1 text-xs text-muted">
            Enter your exam date and daily study time. RecallAI automatically places your lowest-scoring quiz topics, difficult flashcards, and past-paper topics first.
          </p>

          <div className="mt-4 grid gap-4 md:grid-cols-4">
            <label className="text-sm font-semibold md:col-span-2">
              Exam / Subject Title
              <input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. DAA Final Exam"
                className="mt-1 w-full rounded-xl border border-line bg-white px-4 py-2.5 text-sm outline-none focus:border-brand"
                required
              />
            </label>
            <label className="text-sm font-semibold">
              Exam Date
              <input
                type="date"
                value={examDate}
                onChange={(e) => setExamDate(e.target.value)}
                className="mt-1 w-full rounded-xl border border-line bg-white px-3 py-2.5 text-sm outline-none focus:border-brand"
                required
              />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="text-sm font-semibold">
                Min / day
                <input
                  type="number"
                  min="15"
                  max="480"
                  step="15"
                  value={minutesPerDay}
                  onChange={(e) => setMinutesPerDay(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-line bg-white px-3 py-2.5 text-sm outline-none focus:border-brand"
                  required
                />
              </label>
              <label className="text-sm font-semibold">
                Reminder
                <input
                  type="time"
                  value={reminderTime}
                  onChange={(e) => setReminderTime(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-line bg-white px-2.5 py-2.5 text-sm outline-none focus:border-brand"
                />
              </label>
            </div>
          </div>

          {documents.length > 0 && (
            <div className="mt-4">
              <p className="text-xs font-bold text-[#000047]">
                Select the document(s) / past papers for this exam (recommended — keeps topics strictly to this subject):
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {documents.map((d) => {
                  const checked = selectedDocs.includes(d.id)
                  return (
                    <label
                      key={d.id}
                      className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                        checked
                          ? 'border-brand bg-brand-soft text-brand'
                          : 'border-line bg-page text-ink hover:border-brand/40'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setSelectedDocs((prev) =>
                            prev.includes(d.id) ? prev.filter((x) => x !== d.id) : [...prev, d.id]
                          )
                        }
                      />
                      <span>{d.title}</span>
                    </label>
                  )
                })}
              </div>
            </div>
          )}

          <div className="mt-5 flex items-center gap-3">
            <button
              type="submit"
              disabled={creating}
              className="rounded-xl bg-brand px-6 py-2.5 text-sm font-bold text-white hover:bg-brand-dark disabled:opacity-50"
            >
              {creating ? 'Building schedule...' : '📅 Build Revision Plan'}
            </button>
            <span className="text-xs text-muted">Rule-based planner · uses 0 AI requests</span>
          </div>
        </form>
      )}

      {loading && <p className="mt-6 text-muted">Loading your revision plans...</p>}

      {!loading && plans.length === 0 && !showCreate && (
        <div className="mt-6 rounded-2xl border border-line bg-card p-10 text-center text-muted">
          No revision plans yet. Click <strong className="text-ink">+ New Revision Plan</strong> above to build your exam calendar!
        </div>
      )}

      {/* Plans Selector Strip */}
      {plans.length > 0 && (
        <div className="mt-6 flex flex-wrap gap-2.5">
          {plans.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setActivePlanId(p.id)}
              className={`rounded-2xl border px-4 py-2.5 text-left transition ${
                p.id === activePlanId
                  ? 'border-brand bg-brand text-white shadow-sm'
                  : 'border-line bg-card text-ink hover:border-brand hover:bg-brand-soft'
              }`}
            >
              <p className="text-sm font-extrabold">{p.title}</p>
              <p className={`text-xs ${p.id === activePlanId ? 'text-blue-100' : 'text-muted'}`}>
                Exam: {p.exam_date} ·{' '}
                {p.days_remaining > 0
                  ? `${p.days_remaining}d left`
                  : p.days_remaining === 0
                    ? 'Today!'
                    : 'Passed'}{' '}
                · {p.done_tasks}/{p.total_tasks} done
              </p>
            </button>
          ))}
        </div>
      )}

      {/* Active Plan Header + Controls */}
      {activePlan && (
        <div className="mt-6 space-y-6">
          <div className="rounded-3xl bg-gradient-to-r from-[#000047] via-[#000060] to-[#000075] p-6 text-white shadow-md">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <span className="inline-block rounded-full bg-amber-400 px-3 py-1 text-xs font-extrabold text-[#000047]">
                  🎯{' '}
                  {activePlan.days_remaining > 0
                    ? `Exam in ${activePlan.days_remaining} day${activePlan.days_remaining === 1 ? '' : 's'}`
                    : activePlan.days_remaining === 0
                      ? 'Exam is TODAY — Good luck!'
                      : 'Exam date passed'}
                </span>
                <h2 className="mt-2.5 text-2xl font-extrabold">{activePlan.title}</h2>
                <p className="mt-1 text-xs text-blue-100/85">
                  Exam date: {activePlan.exam_date} · {activePlan.minutes_per_day} min/day · Daily reminder:{' '}
                  {activePlan.reminder_time || '18:00'}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {notifSupported && (
                  <button
                    type="button"
                    onClick={enableReminders}
                    className="rounded-xl bg-white/15 px-3.5 py-2 text-xs font-bold text-white ring-1 ring-white/25 hover:bg-white/25"
                  >
                    {notifPerm === 'granted' ? '🔔 Test Reminder' : '🔔 Enable Reminders'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => exportPlanToICS(activePlan, tasks)}
                  className="rounded-xl bg-white px-3.5 py-2 text-xs font-extrabold text-[#000047] hover:bg-blue-50"
                >
                  📅 Export to Calendar (.ics)
                </button>
                <button
                  type="button"
                  onClick={() => handleDeletePlan(activePlan)}
                  className="rounded-xl border border-white/20 px-3 py-2 text-xs font-semibold text-blue-100 hover:bg-red-500/30 hover:text-white"
                >
                  Delete
                </button>
              </div>
            </div>

            <div className="mt-5">
              <div className="flex justify-between text-xs font-bold text-blue-100">
                <span>Overall plan progress</span>
                <span>
                  {doneCount} / {tasks.length} tasks ({progressPct}%)
                </span>
              </div>
              <div className="mt-1.5 h-2.5 rounded-full bg-white/20">
                <div
                  className="h-2.5 rounded-full bg-amber-400 transition-all"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>
          </div>

          {/* View Switcher */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex rounded-xl border border-line bg-card p-1 text-xs font-bold">
              <button
                type="button"
                onClick={() => setViewMode('calendar')}
                className={`rounded-lg px-4 py-2 transition ${
                  viewMode === 'calendar' ? 'bg-brand text-white' : 'text-ink hover:bg-brand-soft'
                }`}
              >
                📅 Interactive Calendar
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                className={`rounded-lg px-4 py-2 transition ${
                  viewMode === 'list' ? 'bg-brand text-white' : 'text-ink hover:bg-brand-soft'
                }`}
              >
                📋 Day-by-Day List
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold text-muted">
              {Object.entries(KIND_META).map(([k, m]) => (
                <span key={k} className="inline-flex items-center gap-1.5">
                  <span className={`h-2.5 w-2.5 rounded-full ${m.dot}`} />
                  {m.label}
                </span>
              ))}
            </div>
          </div>

          {/* INTERACTIVE CALENDAR VIEW */}
          {viewMode === 'calendar' && (
            <div className="grid gap-6 lg:grid-cols-[1.35fr_1fr]">
              <div className="rounded-3xl border border-line bg-card p-5 shadow-xs">
                <div className="flex items-center justify-between">
                  <button
                    type="button"
                    onClick={() => shiftMonth(-1)}
                    className="rounded-xl border border-line bg-page px-3 py-1.5 text-xs font-bold hover:bg-brand-soft"
                  >
                    ← Prev
                  </button>
                  <h3 className="text-base font-extrabold text-[#000047]">{monthLabel}</h3>
                  <button
                    type="button"
                    onClick={() => shiftMonth(1)}
                    className="rounded-xl border border-line bg-page px-3 py-1.5 text-xs font-bold hover:bg-brand-soft"
                  >
                    Next →
                  </button>
                </div>

                <div className="mt-4 grid grid-cols-7 gap-1.5 text-center text-[11px] font-bold uppercase text-muted">
                  {WEEKDAYS.map((d) => (
                    <div key={d} className="py-1">
                      {d}
                    </div>
                  ))}
                </div>

                <div className="mt-1 grid grid-cols-7 gap-1.5">
                  {calendarCells.map((cell, idx) => {
                    if (!cell) return <div key={`empty-${idx}`} className="h-16 rounded-xl bg-page/40" />
                    const dayTasks = tasksByDate[cell.iso] || []
                    const isExam = cell.iso === activePlan.exam_date
                    const isSelected = cell.iso === selectedDate
                    const isToday = cell.iso === todayIso
                    const allDone = dayTasks.length > 0 && dayTasks.every((t) => t.done)

                    return (
                      <button
                        key={cell.iso}
                        type="button"
                        onClick={() => setSelectedDate(cell.iso)}
                        className={`flex h-16 flex-col items-start justify-between rounded-xl border p-1.5 text-left transition ${
                          isExam
                            ? 'border-red-400 bg-red-50 text-red-900'
                            : isSelected
                              ? 'border-brand bg-brand text-white shadow-sm'
                              : isToday
                                ? 'border-brand/60 bg-brand-soft text-[#000047]'
                                : 'border-line bg-white hover:border-brand/50 hover:bg-page'
                        }`}
                      >
                        <div className="flex w-full items-center justify-between">
                          <span className="text-xs font-extrabold">{cell.day}</span>
                          {isExam && <span className="text-[10px] font-black">🎯</span>}
                          {allDone && !isExam && <span className="text-[10px]">✓</span>}
                        </div>
                        {isExam ? (
                          <span className="text-[9px] font-black uppercase tracking-tight">EXAM</span>
                        ) : dayTasks.length > 0 ? (
                          <div className="flex flex-wrap gap-1">
                            {dayTasks.slice(0, 4).map((t) => (
                              <span
                                key={t.id}
                                className={`h-2 w-2 rounded-full ${
                                  isSelected ? 'bg-amber-300' : KIND_META[t.kind]?.dot || 'bg-brand'
                                }`}
                              />
                            ))}
                          </div>
                        ) : null}
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Selected Date Tasks Panel */}
              <div className="rounded-3xl border border-line bg-card p-6 shadow-xs">
                <h3 className="text-base font-extrabold text-[#000047]">
                  {formatDateHeading(selectedDate)}
                </h3>
                {selectedDate === activePlan.exam_date ? (
                  <div className="mt-4 rounded-2xl border border-red-200 bg-red-50 p-6 text-center">
                    <p className="text-2xl">🎯</p>
                    <p className="mt-2 font-extrabold text-red-900">Exam Day: {activePlan.title}</p>
                    <p className="mt-1 text-xs text-red-800">
                      Stay calm, trust your revision, and read every question carefully!
                    </p>
                  </div>
                ) : selectedDayTasks.length === 0 ? (
                  <p className="mt-4 text-sm text-muted">
                    No tasks scheduled for this date. Click any highlighted day on the calendar to view its tasks.
                  </p>
                ) : (
                  <div className="mt-4 space-y-3">
                    {selectedDayTasks.map((task) => {
                      const meta = KIND_META[task.kind] || KIND_META.topic_review
                      const action = taskLink(task)
                      return (
                        <div
                          key={task.id}
                          className={`rounded-2xl border p-3.5 transition ${
                            task.done ? 'border-emerald-200 bg-emerald-50/60' : 'border-line bg-page/60'
                          }`}
                        >
                          <label className="flex cursor-pointer items-start gap-3">
                            <input
                              type="checkbox"
                              checked={task.done}
                              onChange={() => toggleTask(task)}
                              className="mt-1 h-4 w-4 accent-brand"
                            />
                            <div className="flex-1">
                              <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                                <span className={`rounded-full px-2.5 py-0.5 ${meta.pill}`}>
                                  {meta.icon} {meta.label}
                                </span>
                                <span className="text-muted">{task.minutes} min</span>
                              </div>
                              <p
                                className={`mt-1 text-sm font-bold ${
                                  task.done ? 'text-muted line-through' : 'text-[#000047]'
                                }`}
                              >
                                {task.topic}
                              </p>
                              <Link
                                to={action.to}
                                className="mt-1.5 inline-block text-xs font-semibold text-brand hover:underline"
                              >
                                {action.label}
                              </Link>
                            </div>
                          </label>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* DAY-BY-DAY SCHEDULE LIST VIEW */}
          {viewMode === 'list' && (
            <div className="space-y-4">
              {groupedDates.map((iso) => {
                const dayTasks = tasksByDate[iso]
                const dayMins = dayTasks.reduce((s, t) => s + (t.minutes || 0), 0)
                return (
                  <div key={iso} className="rounded-2xl border border-line bg-card p-5 shadow-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
                      <h3 className="font-extrabold text-[#000047]">{formatDateHeading(iso)}</h3>
                      <span className="text-xs font-semibold text-muted">
                        {dayTasks.filter((t) => t.done).length}/{dayTasks.length} done · {dayMins} min total
                      </span>
                    </div>
                    <div className="mt-3 space-y-2.5">
                      {dayTasks.map((task) => {
                        const meta = KIND_META[task.kind] || KIND_META.topic_review
                        const action = taskLink(task)
                        return (
                          <div
                            key={task.id}
                            className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 ${
                              task.done ? 'border-emerald-200 bg-emerald-50/50' : 'border-line bg-page/50'
                            }`}
                          >
                            <label className="flex cursor-pointer items-center gap-3">
                              <input
                                type="checkbox"
                                checked={task.done}
                                onChange={() => toggleTask(task)}
                                className="h-4 w-4 accent-brand"
                              />
                              <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${meta.pill}`}>
                                {meta.icon} {meta.label}
                              </span>
                              <span
                                className={`text-sm font-semibold ${
                                  task.done ? 'text-muted line-through' : 'text-[#000047]'
                                }`}
                              >
                                {task.topic}
                              </span>
                              <span className="text-xs text-muted">({task.minutes} min)</span>
                            </label>
                            <Link
                              to={action.to}
                              className="text-xs font-bold text-brand hover:underline"
                            >
                              {action.label}
                            </Link>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}
    </AppShell>
  )
}
