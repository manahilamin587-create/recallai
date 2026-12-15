import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import AppShell from '../components/AppShell.jsx'
import { api } from '../lib/api'

const inputClass =
  'w-full rounded-xl border border-line bg-white px-3 py-2 text-sm outline-none focus:border-brand'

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
  const [onlyDifficult, setOnlyDifficult] = useState(false)
  const [index, setIndex] = useState(0)
  const [flipped, setFlipped] = useState(false)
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

  const deck = onlyDifficult ? cards.filter((c) => c.difficult) : cards
  const safeIndex = Math.min(index, Math.max(deck.length - 1, 0))
  const card = deck[safeIndex]
  const difficultCount = cards.filter((c) => c.difficult).length

  async function update(cardId, changes) {
    setError('')
    try {
      const row = await api.updateFlashcard(cardId, changes)
      setCards((list) => list.map((c) => (c.id === cardId ? row : c)))
    } catch (e) {
      setError(e.message)
    }
  }

  async function rate(difficult) {
    if (!card) return
    await update(card.id, { difficult, reviewed: true })
    setFlipped(false)
    if (onlyDifficult && !difficult) {
      setIndex(safeIndex)
    } else {
      setIndex(safeIndex + 1 < deck.length ? safeIndex + 1 : 0)
    }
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

  return (
    <AppShell>
      <Link to="/flashcards" className="text-sm font-semibold text-brand hover:underline">
        ← Back to flashcards
      </Link>
      {error && <p className="mt-4 rounded-xl bg-red-50 p-4 text-sm text-red-700">{error}</p>}
      {!set && !error && <p className="mt-6 text-muted">Loading...</p>}

      {set && (
        <>
          <h1 className="mt-4 break-words text-3xl font-extrabold">{set.title}</h1>
          <p className="mt-1 text-muted">
            {cards.length} cards · {difficultCount} marked difficult
          </p>

          <div className="mt-6 flex gap-2">
            <button onClick={() => setMode('study')} className={tabClass('study')}>Study</button>
            <button onClick={() => setMode('manage')} className={tabClass('manage')}>Edit cards</button>
          </div>

          {mode === 'study' && (
            <>
              <label className="mt-6 flex items-center gap-2 text-sm font-semibold">
                <input
                  type="checkbox"
                  checked={onlyDifficult}
                  onChange={(e) => {
                    setOnlyDifficult(e.target.checked)
                    setIndex(0)
                    setFlipped(false)
                  }}
                />
                Study only difficult cards ({difficultCount})
              </label>

              {!card ? (
                <div className="mt-6 rounded-2xl border border-line bg-card p-10 text-center text-muted">
                  {onlyDifficult ? 'No cards are marked difficult.' : 'This set has no cards yet.'}
                </div>
              ) : (
                <>
                  <p className="mt-6 text-sm font-semibold text-muted">
                    Card {safeIndex + 1} of {deck.length}
                  </p>
                  <button
                    onClick={() => setFlipped(!flipped)}
                    className="mt-2 flex min-h-[16rem] w-full flex-col items-center justify-center rounded-3xl border border-line bg-card p-10 text-center shadow-lg"
                  >
                    <span className="text-xs font-semibold uppercase tracking-wide text-muted">
                      {flipped ? 'Answer' : 'Question'} · {card.topic}
                      {card.difficult && ' · ⚠ difficult'}
                    </span>
                    <span dir="auto" className="mt-4 whitespace-pre-wrap text-xl font-bold leading-relaxed">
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
                    {flipped && (
                      <>
                        <button
                          onClick={() => rate(true)}
                          className="rounded-xl bg-amber-100 px-5 py-2 text-sm font-semibold text-amber-900 hover:bg-amber-200"
                        >
                          Hard, show it again
                        </button>
                        <button
                          onClick={() => rate(false)}
                          className="rounded-xl bg-emerald-100 px-5 py-2 text-sm font-semibold text-emerald-900 hover:bg-emerald-200"
                        >
                          Got it ✓
                        </button>
                      </>
                    )}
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
                    value={newFront}
                    onChange={(e) => setNewFront(e.target.value)}
                    rows={2}
                    placeholder="Front (question or term)"
                    className={inputClass}
                    required
                  />
                  <textarea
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
