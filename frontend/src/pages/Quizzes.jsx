import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import AppShell from '../components/AppShell.jsx'
import { api } from '../lib/api'

const selectClass =
  'w-full rounded-xl border border-line bg-white px-3 py-2 text-sm outline-none focus:border-brand'
const numberClass =
  'w-24 rounded-xl border border-line bg-white px-3 py-2 text-sm outline-none focus:border-brand'

export default function Quizzes() {
  const navigate = useNavigate()
  const [documents, setDocuments] = useState([])
  const [quizzes, setQuizzes] = useState([])
  const [loaded, setLoaded] = useState(false)
  const [docId, setDocId] = useState('')
  const [count, setCount] = useState(5)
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
      <h1 className="text-3xl font-extrabold">Quizzes</h1>
      <p className="mt-1 text-muted">Practice with questions made from your own documents.</p>

      <form onSubmit={generate} className="mt-8 rounded-2xl border border-line bg-card p-6">
        <h2 className="font-bold">Create a quiz</h2>
        {documents.length === 0 ? (
          <p className="mt-3 text-sm text-muted">
            You need a ready document first.{' '}
            <Link to="/library" className="font-semibold text-brand hover:underline">Upload one</Link>.
          </p>
        ) : (
          <>
            <div className="mt-4 grid gap-4 md:grid-cols-5">
              <label className="text-sm font-semibold md:col-span-2">
                Document
                <select value={docId} onChange={(e) => setDocId(e.target.value)} className={`mt-1 ${selectClass}`}>
                  {documents.map((d) => <option key={d.id} value={d.id}>{d.title}</option>)}
                </select>
              </label>
              <label className="text-sm font-semibold">
                Questions
                <select value={count} onChange={(e) => setCount(e.target.value)} className={`mt-1 ${selectClass}`}>
                  {[5, 8, 10].map((n) => <option key={n} value={n}>{n}</option>)}
                </select>
              </label>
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
            <div className="mt-5 flex items-center gap-4">
              <button
                disabled={generating}
                className="rounded-xl bg-brand px-6 py-2.5 text-sm font-semibold text-white hover:bg-brand-dark disabled:opacity-50"
              >
                {generating ? 'Writing your quiz...' : 'Generate quiz'}
              </button>
              <p className="text-xs text-muted">
                Shorter page ranges give more focused questions. Each quiz counts as one AI request.
              </p>
            </div>
          </>
        )}
      </form>

      {error && <p className="mt-4 rounded-xl bg-red-50 p-4 text-sm text-red-700">{error}</p>}

      <h2 className="mt-10 text-xl font-bold">Your quizzes</h2>
      {loaded && quizzes.length === 0 && (
        <div className="mt-4 rounded-2xl border border-line bg-card p-10 text-center text-muted">
          No quizzes yet. Create your first one above.
        </div>
      )}
      <div className="mt-4 grid gap-5 md:grid-cols-3">
        {quizzes.map((q) => (
          <div key={q.id} className="rounded-2xl border border-line bg-card p-6 shadow-sm">
            <div className="text-3xl">📝</div>
            <h3 className="mt-3 break-words font-bold">{q.title}</h3>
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
