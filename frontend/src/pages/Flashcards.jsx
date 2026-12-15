import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import AppShell from '../components/AppShell.jsx'
import { api } from '../lib/api'

const selectClass =
  'w-full rounded-xl border border-line bg-white px-3 py-2 text-sm outline-none focus:border-brand'
const numberClass =
  'w-24 rounded-xl border border-line bg-white px-3 py-2 text-sm outline-none focus:border-brand'

export default function Flashcards() {
  const navigate = useNavigate()
  const [documents, setDocuments] = useState([])
  const [sets, setSets] = useState([])
  const [loaded, setLoaded] = useState(false)
  const [docId, setDocId] = useState('')
  const [count, setCount] = useState(10)
  const [style, setStyle] = useState('beginner')
  const [language, setLanguage] = useState('english')
  const [pageFrom, setPageFrom] = useState('')
  const [pageTo, setPageTo] = useState('')
  const [generating, setGenerating] = useState(false)
  const [error, setError] = useState('')

  function load() {
    api
      .listFlashcardSets()
      .then((r) => setSets(r.sets))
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
      const created = await api.createFlashcards(docId, {
        num_cards: Number(count),
        style,
        language,
        page_from: pageFrom ? Number(pageFrom) : null,
        page_to: pageTo ? Number(pageTo) : null,
      })
      navigate(`/flashcards/${created.id}`)
      return
    } catch (err) {
      setError(err.message)
    }
    setGenerating(false)
  }

  async function remove(set) {
    if (!window.confirm(`Delete the set "${set.title}" and all its cards?`)) return
    try {
      await api.deleteFlashcardSet(set.id)
      load()
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <AppShell>
      <h1 className="text-3xl font-extrabold">Flashcards</h1>
      <p className="mt-1 text-muted">Flip, rate and edit cards made from your own documents.</p>

      <form onSubmit={generate} className="mt-8 rounded-2xl border border-line bg-card p-6">
        <h2 className="font-bold">Create flashcards</h2>
        {documents.length === 0 ? (
          <p className="mt-3 text-sm text-muted">
            You need a ready document first.{' '}
            <Link to="/library" className="font-semibold text-brand hover:underline">Upload one</Link>.
          </p>
        ) : (
          <>
            <div className="mt-4 grid gap-4 md:grid-cols-6">
              <label className="text-sm font-semibold md:col-span-2">
                Document
                <select value={docId} onChange={(e) => setDocId(e.target.value)} className={`mt-1 ${selectClass}`}>
                  {documents.map((d) => <option key={d.id} value={d.id}>{d.title}</option>)}
                </select>
              </label>
              <label className="text-sm font-semibold">
                Cards
                <select value={count} onChange={(e) => setCount(e.target.value)} className={`mt-1 ${selectClass}`}>
                  {[6, 10, 15, 20].map((n) => <option key={n} value={n}>{n}</option>)}
                </select>
              </label>
              <label className="text-sm font-semibold">
                Language
                <select value={language} onChange={(e) => setLanguage(e.target.value)} className={`mt-1 ${selectClass}`}>
                  <option value="english">English</option>
                  <option value="roman_urdu">Roman Urdu</option>
                </select>
              </label>
              <label className="text-sm font-semibold">
                Style
                <select value={style} onChange={(e) => setStyle(e.target.value)} className={`mt-1 ${selectClass}`}>
                  <option value="beginner">Beginner-friendly</option>
                  <option value="simple">Simple</option>
                  <option value="detailed">Detailed</option>
                  <option value="example">Example-based</option>
                  <option value="exam">Exam-oriented</option>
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
                {generating ? 'Making your cards...' : 'Generate flashcards'}
              </button>
              <p className="text-xs text-muted">
                Shorter page ranges give more focused cards. Each set counts as one AI request.
              </p>
            </div>
          </>
        )}
      </form>

      {error && <p className="mt-4 rounded-xl bg-red-50 p-4 text-sm text-red-700">{error}</p>}

      <h2 className="mt-10 text-xl font-bold">Your flashcard sets</h2>
      {loaded && sets.length === 0 && (
        <div className="mt-4 rounded-2xl border border-line bg-card p-10 text-center text-muted">
          No flashcards yet. Create your first set above.
        </div>
      )}
      <div className="mt-4 grid gap-5 md:grid-cols-3">
        {sets.map((s) => (
          <div key={s.id} className="rounded-2xl border border-line bg-card p-6 shadow-sm">
            <div className="text-3xl">🗂️</div>
            <h3 className="mt-3 break-words font-bold">{s.title}</h3>
            <p className="mt-1 text-sm text-muted">{s.document_title}</p>
            <p className="mt-1 text-sm text-muted">{s.num_cards} cards</p>
            <p className="mt-3 text-sm font-semibold">
              {s.num_difficult > 0 ? `⚠ ${s.num_difficult} marked difficult` : 'None marked difficult'}
            </p>
            <div className="mt-4 flex gap-2">
              <Link
                to={`/flashcards/${s.id}`}
                className="flex-1 rounded-xl bg-brand py-2 text-center text-sm font-semibold text-white hover:bg-brand-dark"
              >
                Study
              </Link>
              <button
                onClick={() => remove(s)}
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
