import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import AppShell from '../components/AppShell.jsx'
import { api } from '../lib/api'

const inputClass =
  'w-full rounded-xl border border-line bg-white px-3 py-2 text-sm outline-none focus:border-brand'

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

function isDueNow(card) {
  if (!card?.due_at) return true
  return new Date(card.due_at).getTime() <= Date.now()
}

function CardRow({ card, onSave, onDelete }) {
  const [front, setFront] = useState(card.front)
  const [back, setBack] = useState(card.back)
  const [topic, setTopic] = useState(card.topic)
  const changed = front !== card.front || back !== card.back || topic !== card.topic

  return (
    <div className="rounded-2xl border border-line bg-card p-5">
      <div className="grid gap-3 md:grid-cols-2">
        <label className="text-xs font-semibold text-muted">
          Front
          <textarea dir="auto" value={front} onChange={(e) => setFront(e.target.value)} rows={3} className={`mt-1 ${inputClass}`} />
        </label>
        <label className="text-xs font-semibold text-muted">
          Back
          <textarea dir="auto" value={back} onChange={(e) => setBack(e.target.value)} rows={3} className={`mt-1 ${inputClass}`} />
        </label>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-xs font-semibold text-muted">
          Category
          <input
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            className="w-48 rounded-xl border border-line bg-white px-3 py-2 text-sm outline-none focus:border-brand"
          />
        </label>
        <label className="flex items-center gap-2 text-sm font-semibold">
          <input
            type="checkbox"
            checked={card.difficult}
            onChange={(e) => onSave(card.id, { difficult: e.target.checked })}
          />
          Difficult
        </label>
        <div className="ml-auto flex gap-2">
          <button
            disabled={!changed}
            onClick={() => onSave(card.id, { front, back, topic })}
            className="rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-dark disabled:opacity-40"
          >
            Save changes
          </button>
          <button
            onClick={() => onDelete(card)}
            className="rounded-xl border border-line px-4 py-2 text-sm font-semibold hover:bg-red-50 hover:text-red-700"
          >
            Delete
          </button>
        </div>
      </div>
    </div>
  )
}

export default function FlashcardSet() {
  const { id } = useParams()
  const [set, setSet] = useState(null)
  const [cards, setCards] = useState([])
  const [mode, setMode] = useState('study')
  const [filterMode, setFilterMode] = useState('all') // 'all' | 'due' | 'difficult'
  const [index, setIndex] = useState(0)
  const [flipped, setFlipped] = useState(false)
  const [ratingBusy, setRatingBusy] = useState(false)
  const [error, setError] = useState('')
  const [newFront, setNewFront] = useState('')
  const [newBack, setNewBack] = useState('')
  const [newTopic, setNewTopic] = useState('')

  useEffect(() => {
    api
      .getFlashcardSet(id)
      .then((data) => {
        setSet(data.set)
        setCards(data.cards)
      })
      .catch((e) => setError(e.message))
  }, [id])

  const difficultCount = cards.filter((c) => c.difficult).length
  const dueCount = cards.filter(isDueNow).length
  const deck =
    filterMode === 'due'
      ? cards.filter(isDueNow)
      : filterMode === 'difficult'
        ? cards.filter((c) => c.difficult)
        : cards
  const safeIndex = Math.min(index, Math.max(deck.length - 1, 0))
  const card = deck[safeIndex]
  const intervals = card ? previewIntervals(card) : null

  async function update(cardId, changes) {
    setError('')
    try {
      const row = await api.updateFlashcard(cardId, changes)
      setCards((list) => list.map((c) => (c.id === cardId ? row : c)))
    } catch (e) {
      setError(e.message)
    }
  }

  async function submitRating(rating) {
    if (!card || ratingBusy) return
    setError('')
    setRatingBusy(true)
    try {
      const row = await api.reviewFlashcard(card.id, rating)
      setCards((list) => list.map((c) => (c.id === card.id ? row : c)))
      setFlipped(false)
      if (filterMode === 'due' || (filterMode === 'difficult' && (rating === 'good' || rating === 'easy'))) {
        setIndex(safeIndex)
      } else {
        setIndex(safeIndex + 1 < deck.length ? safeIndex + 1 : 0)
      }
    } catch (e) {
      setError(e.message)
    }
    setRatingBusy(false)
  }

  async function addCard(e) {
    e.preventDefault()
    setError('')
    try {
      const row = await api.addFlashcard(id, {
        front: newFront,
        back: newBack,
        topic: newTopic || 'General',
      })
      setCards((list) => [...list, row])
      setNewFront('')
      setNewBack('')
      setNewTopic('')
    } catch (err) {
      setError(err.message)
    }
  }

  async function removeCard(c) {
    if (!window.confirm('Delete this card?')) return
    try {
      await api.deleteFlashcard(c.id)
      setCards((list) => list.filter((x) => x.id !== c.id))
    } catch (err) {
      setError(err.message)
    }
  }

  const tabClass = (name) =>
    `rounded-xl px-5 py-2 text-sm font-semibold ${
      mode === name ? 'bg-brand text-white' : 'border border-line bg-card hover:bg-brand-soft'
    }`

  const filterBtn = (name) =>
    `rounded-xl px-3.5 py-1.5 text-xs font-bold transition ${
      filterMode === name
        ? 'bg-brand text-white'
        : 'border border-line bg-card text-ink hover:bg-brand-soft'
    }`

  return (
    <AppShell>
      <Link to="/flashcards" className="text-sm font-semibold text-brand hover:underline">
        ← Back to flashcards
      </Link>
      {error && <p className="mt-4 rounded-xl bg-red-50 p-4 text-sm text-red-700">{error}</p>}
      {!set && !error && <p className="mt-6 text-muted">Loading...</p>}

      {set && (
        <>
          <h1 className="mt-4 break-words text-3xl font-extrabold text-[#000047]">{set.title}</h1>
          <p className="mt-1 text-muted">
            {cards.length} cards · {dueCount} due today · {difficultCount} marked difficult
          </p>

          <div className="mt-6 flex gap-2">
            <button onClick={() => setMode('study')} className={tabClass('study')}>
              Study (Spaced Repetition)
            </button>
            <button onClick={() => setMode('manage')} className={tabClass('manage')}>
              Edit cards
            </button>
          </div>

          {mode === 'study' && (
            <>
              <div className="mt-6 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setFilterMode('all')
                    setIndex(0)
                    setFlipped(false)
                  }}
                  className={filterBtn('all')}
                >
                  All cards ({cards.length})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFilterMode('due')
                    setIndex(0)
                    setFlipped(false)
                  }}
                  className={filterBtn('due')}
                >
                  ⏰ Due today ({dueCount})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFilterMode('difficult')
                    setIndex(0)
                    setFlipped(false)
                  }}
                  className={filterBtn('difficult')}
                >
                  ⚠ Only difficult ({difficultCount})
                </button>
              </div>

              {!card ? (
                <div className="mt-6 rounded-2xl border border-line bg-card p-10 text-center text-muted">
                  {filterMode === 'due'
                    ? '🎉 All due cards in this set are done for now! Great job.'
                    : filterMode === 'difficult'
                      ? 'No cards are marked difficult.'
                      : 'This set has no cards yet.'}
                </div>
              ) : (
                <>
                  <div className="mt-6 flex items-center justify-between text-sm font-semibold text-muted">
                    <span>
                      Card {safeIndex + 1} of {deck.length}
                    </span>
                    {card.due_at && (
                      <span className="text-xs">
                        {isDueNow(card)
                          ? '⏰ Due now'
                          : `Next review: ${new Date(card.due_at).toLocaleDateString()}`}
                      </span>
                    )}
                  </div>
                  <button
                    onClick={() => setFlipped(!flipped)}
                    className="mt-2 flex min-h-[16rem] w-full flex-col items-center justify-center rounded-3xl border border-line bg-card p-10 text-center shadow-lg transition hover:border-brand/40"
                  >
                    <span className="text-xs font-semibold uppercase tracking-wide text-muted">
                      {flipped ? 'Answer' : 'Question'} · {card.topic}
                      {card.difficult && ' · ⚠ difficult'}
                    </span>
                    <span dir="auto" className="mt-4 whitespace-pre-wrap text-xl font-bold leading-relaxed text-[#000047]">
                      {flipped ? card.back : card.front}
                    </span>
                    <span className="mt-6 text-xs text-muted">
                      Click the card to {flipped ? 'show the question' : 'reveal the answer'}
                    </span>
                  </button>

                  {card.page && (
                    <Link
                      to={`/documents/${set.document_id}?page=${card.page}`}
                      className="mt-3 inline-block rounded-full border border-line bg-white px-3 py-1 text-xs font-semibold text-brand hover:bg-brand-soft"
                    >
                      {set.source_type === 'youtube'
                        ? `▶️ See min. ${card.page}`
                        : `📄 See page ${card.page}`}
                    </Link>
                  )}

                  {flipped && intervals && (
                    <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
                      <button
                        type="button"
                        disabled={ratingBusy}
                        onClick={() => submitRating('again')}
                        className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-center transition hover:bg-red-100 disabled:opacity-50"
                      >
                        <span className="block text-sm font-extrabold text-red-700">Again</span>
                        <span className="mt-0.5 block text-xs font-semibold text-red-600/80">
                          {intervals.again}
                        </span>
                      </button>
                      <button
                        type="button"
                        disabled={ratingBusy}
                        onClick={() => submitRating('hard')}
                        className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-center transition hover:bg-amber-100 disabled:opacity-50"
                      >
                        <span className="block text-sm font-extrabold text-amber-900">Hard</span>
                        <span className="mt-0.5 block text-xs font-semibold text-amber-800/80">
                          {intervals.hard}
                        </span>
                      </button>
                      <button
                        type="button"
                        disabled={ratingBusy}
                        onClick={() => submitRating('good')}
                        className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-center transition hover:bg-emerald-100 disabled:opacity-50"
                      >
                        <span className="block text-sm font-extrabold text-emerald-800">Good</span>
                        <span className="mt-0.5 block text-xs font-semibold text-emerald-700/80">
                          {intervals.good}
                        </span>
                      </button>
                      <button
                        type="button"
                        disabled={ratingBusy}
                        onClick={() => submitRating('easy')}
                        className="rounded-2xl border border-brand/30 bg-brand-soft px-4 py-3 text-center transition hover:bg-brand hover:text-white disabled:opacity-50"
                      >
                        <span className="block text-sm font-extrabold text-brand">Easy</span>
                        <span className="mt-0.5 block text-xs font-semibold text-brand/80">
                          {intervals.easy}
                        </span>
                      </button>
                    </div>
                  )}

                  <div className="mt-5 flex flex-wrap items-center gap-3">
                    <button
                      onClick={() => {
                        setFlipped(false)
                        setIndex(safeIndex > 0 ? safeIndex - 1 : deck.length - 1)
                      }}
                      className="rounded-xl border border-line bg-card px-4 py-2 text-sm font-semibold hover:bg-brand-soft"
                    >
                      ← Previous
                    </button>
                    <button
                      onClick={() => {
                        setFlipped(false)
                        setIndex(safeIndex + 1 < deck.length ? safeIndex + 1 : 0)
                      }}
                      className="ml-auto rounded-xl border border-line bg-card px-4 py-2 text-sm font-semibold hover:bg-brand-soft"
                    >
                      Skip →
                    </button>
                  </div>
                </>
              )}
            </>
          )}

          {mode === 'manage' && (
            <>
              <form onSubmit={addCard} className="mt-6 rounded-2xl border border-line bg-card p-5">
                <h2 className="font-bold">Add your own card</h2>
                <div className="mt-3 grid gap-3 md:grid-cols-2">
                  <textarea
                    dir="auto"
                    value={newFront}
                    onChange={(e) => setNewFront(e.target.value)}
                    rows={2}
                    placeholder="Front (question or term)"
                    className={inputClass}
                    required
                  />
                  <textarea
                    dir="auto"
                    value={newBack}
                    onChange={(e) => setNewBack(e.target.value)}
                    rows={2}
                    placeholder="Back (answer)"
                    className={inputClass}
                    required
                  />
                </div>
                <div className="mt-3 flex items-center gap-3">
                  <input
                    value={newTopic}
                    onChange={(e) => setNewTopic(e.target.value)}
                    placeholder="Category (optional)"
                    className="w-56 rounded-xl border border-line bg-white px-3 py-2 text-sm outline-none focus:border-brand"
                  />
                  <button className="rounded-xl bg-brand px-5 py-2 text-sm font-semibold text-white hover:bg-brand-dark">
                    Add card
                  </button>
                </div>
              </form>

              <div className="mt-6 space-y-4">
                {cards.map((c) => (
                  <CardRow key={c.id} card={c} onSave={update} onDelete={removeCard} />
                ))}
              </div>
            </>
          )}
        </>
      )}
    </AppShell>
  )
}
