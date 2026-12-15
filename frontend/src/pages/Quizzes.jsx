import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import AppShell from '../components/AppShell.jsx'
import { api } from '../lib/api'

const selectClass =
  'w-full rounded-xl border border-line bg-white px-3 py-2 text-sm outline-none focus:border-brand'
const numberClass =
  'w-24 rounded-xl border border-line bg-white px-3 py-2 text-sm outline-none focus:border-brand'

export default function Quizzes() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const [documents, setDocuments] = useState([])
  const [quizzes, setQuizzes] = useState([])
  const [loaded, setLoaded] = useState(false)
  const [isMockExam, setIsMockExam] = useState(searchParams.get('mode') === 'mock')
  const [docId, setDocId] = useState('')
  const [count, setCount] = useState(searchParams.get('mode') === 'mock' ? 10 : 5)
  const [durationMinutes, setDurationMinutes] = useState(20)
  const [difficulty, setDifficulty] = useState('medium')
  const [pageFrom, setPageFrom] = useState('')
  const [pageTo, setPageTo] = useState('')
  const [generating, setGenerating] = useState(false)
  const [error, setError] = useState('')

  function load() {
    api
      .listQuizzes()
      .then((r) => setQuizzes(r.quizzes))
      .catch((e) => setError(e.message))
      .finally(() => setLoaded(true))
  }

  useEffect(() => {
    api
      .listDocuments()
      .then((data) => {
        const ready = data.documents.filter((d) => d.status === 'ready')
        setDocuments(ready)
        if (ready.length) setDocId(ready[0].id)
      })
      .catch((e) => setError(e.message))
    load()
  }, [])

  function switchMode(mock) {
    setIsMockExam(mock)
    setCount(mock ? 10 : 5)
  }

  async function generate(e) {
    e.preventDefault()
    if (!docId) return
    setError('')
    setGenerating(true)
    try {
      const created = await api.createQuiz(docId, {
        num_questions: Number(count),
        difficulty,
        page_from: pageFrom ? Number(pageFrom) : null,
        page_to: pageTo ? Number(pageTo) : null,
        time_limit_minutes: isMockExam ? Number(durationMinutes) : null,
      })
      navigate(`/quizzes/${created.id}`)
      return
    } catch (err) {
      setError(err.message)
    }
    setGenerating(false)
  }

  async function remove(quiz) {
    if (!window.confirm(`Delete the quiz "${quiz.title}"?`)) return
    try {
      await api.deleteQuiz(quiz.id)
      load()
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <AppShell>
      <h1 className="text-3xl font-extrabold text-[#000047]">Quizzes &amp; Timed Mock Exams</h1>
      <p className="mt-1 text-muted">
        Practice untimed quizzes or simulate exam conditions with a countdown timer and per-topic breakdown.
      </p>

      <form onSubmit={generate} className="mt-7 rounded-3xl border border-line bg-card p-6 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-extrabold text-[#000047]">
            {isMockExam ? '⏱️ Create a Timed Mock Exam' : '📝 Create a Practice Quiz'}
          </h2>
          <div className="inline-flex rounded-xl border border-line bg-page p-1 text-xs font-bold">
            <button
              type="button"
              onClick={() => switchMode(false)}
              className={`rounded-lg px-3.5 py-1.5 transition ${
                !isMockExam ? 'bg-brand text-white' : 'text-ink hover:bg-brand-soft'
              }`}
            >
              📝 Practice Quiz
            </button>
            <button
              type="button"
              onClick={() => switchMode(true)}
              className={`rounded-lg px-3.5 py-1.5 transition ${
                isMockExam ? 'bg-brand text-white' : 'text-ink hover:bg-brand-soft'
              }`}
            >
              ⏱️ Timed Mock Exam
            </button>
          </div>
        </div>

        {documents.length === 0 ? (
          <p className="mt-3 text-sm text-muted">
            You need a ready document first.{' '}
            <Link to="/library" className="font-semibold text-brand hover:underline">Upload one</Link>.
          </p>
        ) : (
          <>
            <div className="mt-5 grid gap-4 md:grid-cols-6">
              <label className="text-sm font-semibold md:col-span-2">
                Document
                <select value={docId} onChange={(e) => setDocId(e.target.value)} className={`mt-1 ${selectClass}`}>
                  {documents.map((d) => <option key={d.id} value={d.id}>{d.title}</option>)}
                </select>
              </label>
              <label className="text-sm font-semibold">
                Questions
                <select value={count} onChange={(e) => setCount(e.target.value)} className={`mt-1 ${selectClass}`}>
                  {(isMockExam ? [10, 20, 30] : [5, 8, 10]).map((n) => (
                    <option key={n} value={n}>{n} questions</option>
                  ))}
                </select>
              </label>
              {isMockExam && (
                <label className="text-sm font-semibold">
                  Time Limit
                  <select
                    value={durationMinutes}
                    onChange={(e) => setDurationMinutes(e.target.value)}
                    className={`mt-1 ${selectClass}`}
                  >
                    {[10, 15, 20, 30, 45, 60].map((m) => (
                      <option key={m} value={m}>{m} minutes</option>
                    ))}
                  </select>
                </label>
              )}
              <label className="text-sm font-semibold">
                Difficulty
                <select value={difficulty} onChange={(e) => setDifficulty(e.target.value)} className={`mt-1 ${selectClass}`}>
                  <option value="easy">Easy</option>
                  <option value="medium">Medium</option>
                  <option value="hard">Hard</option>
                </select>
              </label>
              <div className="text-sm font-semibold">
                Pages (optional)
                <div className="mt-1 flex items-center gap-2">
                  <input type="number" min="1" placeholder="from" value={pageFrom}
                    onChange={(e) => setPageFrom(e.target.value)} className={numberClass} />
                  <span className="text-muted">to</span>
                  <input type="number" min="1" placeholder="to" value={pageTo}
                    onChange={(e) => setPageTo(e.target.value)} className={numberClass} />
                </div>
              </div>
            </div>
            <div className="mt-5 flex flex-wrap items-center gap-4">
              <button
                disabled={generating}
                className="rounded-xl bg-brand px-6 py-2.5 text-sm font-bold text-white hover:bg-brand-dark disabled:opacity-50"
              >
                {generating
                  ? isMockExam
                    ? 'Preparing timed mock exam...'
                    : 'Writing your quiz...'
                  : isMockExam
                    ? `⏱️ Start ${durationMinutes}-min Mock Exam`
                    : 'Generate quiz'}
              </button>
              <p className="text-xs text-muted">
                {isMockExam
                  ? 'Exam timer counts down and auto-submits at 00:00 with a full per-topic score breakdown.'
                  : 'Shorter page ranges give more focused questions. Each quiz counts as one AI request.'}
              </p>
            </div>
          </>
        )}
      </form>

      {error && <p className="mt-4 rounded-xl bg-red-50 p-4 text-sm text-red-700">{error}</p>}

      <h2 className="mt-10 text-xl font-extrabold text-[#000047]">Your quizzes &amp; mock exams</h2>
      {loaded && quizzes.length === 0 && (
        <div className="mt-4 rounded-2xl border border-line bg-card p-10 text-center text-muted">
          No quizzes yet. Create your first one above.
        </div>
      )}
      <div className="mt-4 grid gap-5 md:grid-cols-3">
        {quizzes.map((q) => (
          <div key={q.id} className="rounded-2xl border border-line bg-card p-6 shadow-xs">
            <div className="flex items-start justify-between gap-2">
              <div className="text-3xl">{q.time_limit_minutes ? '⏱️' : '📝'}</div>
              {q.time_limit_minutes && (
                <span className="rounded-full bg-amber-100 px-2.5 py-1 text-[11px] font-bold text-amber-900">
                  ⏱️ {q.time_limit_minutes} min mock exam
                </span>
              )}
            </div>
            <h3 className="mt-3 break-words font-bold text-[#000047]">{q.title}</h3>
            <p className="mt-1 text-sm text-muted">{q.document_title}</p>
            <p className="mt-1 text-sm text-muted">
              {q.num_questions} questions · {q.difficulty}
            </p>
            <p className="mt-3 text-sm font-semibold">
              {q.attempts > 0
                ? `Best score: ${q.best_percent}% · ${q.attempts} attempt${q.attempts > 1 ? 's' : ''}`
                : 'Not attempted yet'}
            </p>
            <div className="mt-4 flex gap-2">
              <Link
                to={`/quizzes/${q.id}`}
                className="flex-1 rounded-xl bg-brand py-2 text-center text-sm font-semibold text-white hover:bg-brand-dark"
              >
                {q.attempts > 0 ? 'Retake' : 'Start'}
              </Link>
              <button
                onClick={() => remove(q)}
                className="rounded-xl border border-line px-4 py-2 text-sm font-semibold hover:bg-red-50 hover:text-red-700"
              >
                Delete
              </button>
            </div>
          </div>
        ))}
      </div>
    </AppShell>
  )
}
