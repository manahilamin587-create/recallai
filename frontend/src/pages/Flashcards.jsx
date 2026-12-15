import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import AppShell from '../components/AppShell.jsx'
import { api } from '../lib/api'

const selectClass =
  'w-full rounded-xl border border-line bg-white px-3 py-2 text-sm outline-none focus:border-brand'
const numberClass =
  'w-24 rounded-xl border border-line bg-white px-3 py-2 text-sm outline-none focus:border-brand'

function formatInterval(days) {
  if (days < 0.04) return `${Math.max(1, Math.round(days * 1440))} min`
  if (days < 1) return `${Math.max(1, Math.round(days * 24))} hr`
  if (days < 30) {
    const r = Math.abs(days - Math.round(days)) < 0.15 ? Math.round(days) : Number(days.toFixed(1))
    return `${r} ${r === 1 ? 'day' : 'days'}`
  }
  return `${(days / 30).toFixed(1)} mo`
}

function previewIntervals(card) {
  const ease = Math.max(1.3, Number(card?.ease ?? 2.5))
  const interval = Math.max(0, Number(card?.interval_days ?? 0))
  const reps = Math.max(0, Number(card?.repetitions ?? 0))
  const goodBase = reps === 0 ? 1 : reps === 1 ? 3 : Math.max(1, interval * ease)
  return {
    again: '10 min',
    hard: formatInterval(Math.max(1, interval * 1.2)),
    good: formatInterval(goodBase),
    easy: formatInterval(goodBase * 1.3),
  }
}

export default function Flashcards() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const [documents, setDocuments] = useState([])
  const [sets, setSets] = useState([])
  const [dueCards, setDueCards] = useState([])
  const [studyDueOpen, setStudyDueOpen] = useState(searchParams.get('mode') === 'due')
  const [dueFlipped, setDueFlipped] = useState(false)
  const [ratingBusy, setRatingBusy] = useState(false)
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
    api
      .dueFlashcards()
      .then((r) => setDueCards(r.cards || []))
      .catch(() => {})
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

  async function rateDueCard(rating) {
    const current = dueCards[0]
    if (!current || ratingBusy) return
    setError('')
    setRatingBusy(true)
    try {
      const updated = await api.reviewFlashcard(current.id, rating)
      setDueFlipped(false)
      if (rating === 'again') {
        // Put at the end of today's due session so student practices it again
        setDueCards((list) => [...list.slice(1), { ...current, ...updated }])
      } else {
        setDueCards((list) => list.slice(1))
      }
      api.listFlashcardSets().then((r) => setSets(r.sets)).catch(() => {})
    } catch (err) {
      setError(err.message)
    }
    setRatingBusy(false)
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

  const activeDue = dueCards[0]
  const dueIntervals = activeDue ? previewIntervals(activeDue) : null

  return (
    <AppShell>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold text-[#000047]">Flashcards</h1>
          <p className="mt-1 text-muted">
            Spaced-repetition study — cards come back right before you forget them.
          </p>
        </div>
        {dueCards.length > 0 && (
          <button
            type="button"
            onClick={() => {
              const next = !studyDueOpen
              setStudyDueOpen(next)
              setDueFlipped(false)
              setSearchParams(next ? { mode: 'due' } : {})
            }}
            className="rounded-xl bg-brand px-5 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-brand-dark"
          >
            {studyDueOpen ? 'Close Due Queue' : `⏰ Study Due Today (${dueCards.length})`}
          </button>
        )}
      </div>

      {/* Cross-Set Due Today Spaced Repetition Queue */}
      {studyDueOpen && (
        <div className="mt-6 rounded-3xl border-2 border-brand/30 bg-card p-6 shadow-md">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="rounded-full bg-brand-soft px-3 py-1 text-xs font-bold text-brand">
                ⏰ Spaced Repetition Queue
              </span>
              <h2 className="mt-2 text-lg font-extrabold text-[#000047]">
                Cards Due Today ({dueCards.length} remaining)
              </h2>
            </div>
            <button
              type="button"
              onClick={() => {
                setStudyDueOpen(false)
                setSearchParams({})
              }}
              className="rounded-xl border border-line bg-page px-3.5 py-1.5 text-xs font-semibold text-muted hover:text-ink"
            >
              Done for now
            </button>
          </div>

          {!activeDue ? (
            <div className="mt-5 rounded-2xl border border-emerald-200 bg-emerald-50 p-8 text-center">
              <p className="text-base font-extrabold text-emerald-900">
                🎉 You&apos;ve finished every card due today!
              </p>
              <p className="mt-1 text-xs text-emerald-800">
                Cards will return automatically at their next scheduled intervals.
              </p>
            </div>
          ) : (
            <div className="mt-5">
              <button
                type="button"
                onClick={() => setDueFlipped((f) => !f)}
                className="flex min-h-[14rem] w-full flex-col items-center justify-center rounded-3xl border border-line bg-page/60 p-8 text-center transition hover:border-brand/40"
              >
                <span className="text-xs font-semibold uppercase tracking-wide text-muted">
                  {activeDue.set_title} · {dueFlipped ? 'Answer' : 'Question'} · {activeDue.topic}
                </span>
                <span dir="auto" className="mt-4 whitespace-pre-wrap text-xl font-bold leading-relaxed text-[#000047]">
                  {dueFlipped ? activeDue.back : activeDue.front}
                </span>
                <span className="mt-5 text-xs text-muted">
                  Click card to {dueFlipped ? 'show question' : 'reveal answer'}
                </span>
              </button>

              {dueFlipped && dueIntervals && (
                <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <button
                    type="button"
                    disabled={ratingBusy}
                    onClick={() => rateDueCard('again')}
                    className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-center hover:bg-red-100 disabled:opacity-50"
                  >
                    <span className="block text-sm font-extrabold text-red-700">Again</span>
                    <span className="block text-xs font-semibold text-red-600/80">{dueIntervals.again}</span>
                  </button>
                  <button
                    type="button"
                    disabled={ratingBusy}
                    onClick={() => rateDueCard('hard')}
                    className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-center hover:bg-amber-100 disabled:opacity-50"
                  >
                    <span className="block text-sm font-extrabold text-amber-900">Hard</span>
                    <span className="block text-xs font-semibold text-amber-800/80">{dueIntervals.hard}</span>
                  </button>
                  <button
                    type="button"
                    disabled={ratingBusy}
                    onClick={() => rateDueCard('good')}
                    className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-center hover:bg-emerald-100 disabled:opacity-50"
                  >
                    <span className="block text-sm font-extrabold text-emerald-800">Good</span>
                    <span className="block text-xs font-semibold text-emerald-700/80">{dueIntervals.good}</span>
                  </button>
                  <button
                    type="button"
                    disabled={ratingBusy}
                    onClick={() => rateDueCard('easy')}
                    className="rounded-2xl border border-brand/30 bg-brand-soft px-4 py-3 text-center hover:bg-brand hover:text-white disabled:opacity-50"
                  >
                    <span className="block text-sm font-extrabold text-brand">Easy</span>
                    <span className="block text-xs font-semibold text-brand/80">{dueIntervals.easy}</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      <form onSubmit={generate} className="mt-8 rounded-2xl border border-line bg-card p-6">
        <h2 className="font-bold text-[#000047]">Create flashcards</h2>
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

      <h2 className="mt-10 text-xl font-bold text-[#000047]">Your flashcard sets</h2>
      {loaded && sets.length === 0 && (
        <div className="mt-4 rounded-2xl border border-line bg-card p-10 text-center text-muted">
          No flashcards yet. Create your first set above.
        </div>
      )}
      <div className="mt-4 grid gap-5 md:grid-cols-3">
        {sets.map((s) => (
          <div key={s.id} className="rounded-2xl border border-line bg-card p-6 shadow-xs">
            <div className="text-3xl">🗂️</div>
            <h3 className="mt-3 break-words font-bold text-[#000047]">{s.title}</h3>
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
