import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import AppShell from '../components/AppShell.jsx'
import { api } from '../lib/api'

const LETTERS = ['A', 'B', 'C', 'D']

export default function QuizTake() {
  const { id } = useParams()
  const [quiz, setQuiz] = useState(null)
  const [questions, setQuestions] = useState([])
  const [attempts, setAttempts] = useState([])
  const [answers, setAnswers] = useState({})
  const [index, setIndex] = useState(0)
  const [result, setResult] = useState(null)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  function load() {
    api
      .getQuiz(id)
      .then((data) => {
        setQuiz(data.quiz)
        setQuestions(data.questions)
        setAttempts(data.attempts)
      })
      .catch((e) => setError(e.message))
  }

  useEffect(() => {
    load()
  }, [id])

  function choose(question, value) {
    setAnswers((a) => ({ ...a, [question.id]: value }))
  }

  async function submit() {
    const unanswered = questions.filter((q) => !(answers[q.id] || '').trim()).length
    if (unanswered > 0 && !window.confirm(`You left ${unanswered} question(s) unanswered. Submit anyway?`)) {
      return
    }
    setSubmitting(true)
    setError('')
    try {
      setResult(await api.submitQuiz(id, answers))
      load()
    } catch (err) {
      setError(err.message)
    }
    setSubmitting(false)
  }

  function retake() {
    setAnswers({})
    setIndex(0)
    setResult(null)
  }

  const question = questions[index]
  const isLast = index === questions.length - 1

  return (
    <AppShell>
      <Link to="/quizzes" className="text-sm font-semibold text-brand hover:underline">
        ← Back to quizzes
      </Link>
      {error && <p className="mt-4 rounded-xl bg-red-50 p-4 text-sm text-red-700">{error}</p>}
      {!quiz && !error && <p className="mt-6 text-muted">Loading...</p>}

      {quiz && (
        <>
          <h1 className="mt-4 break-words text-3xl font-extrabold">{quiz.title}</h1>
          <p className="mt-1 text-muted">
            {questions.length} questions · {quiz.difficulty}
            {attempts.length > 0 &&
              ` · Previous scores: ${attempts.slice(0, 5).map((a) => `${a.score}/${a.total}`).join(', ')}`}
          </p>
        </>
      )}

      {quiz && !result && question && (
        <div className="mt-6 rounded-3xl border border-line bg-card p-8 shadow-sm">
          <div className="flex items-center justify-between text-sm font-semibold text-muted">
            <span>Question {index + 1} of {questions.length}</span>
            <span>{question.topic}</span>
          </div>
          <div className="mt-3 h-2 rounded-full bg-line">
            <div
              className="h-2 rounded-full bg-brand transition-all"
              style={{ width: `${((index + 1) / questions.length) * 100}%` }}
            />
          </div>

          <p className="mt-6 text-lg font-bold leading-relaxed">{question.question}</p>

          <div className="mt-5 space-y-3">
            {question.qtype === 'fill_blank' ? (
              <input
                value={answers[question.id] || ''}
                onChange={(e) => choose(question, e.target.value)}
                placeholder="Type your answer"
                className="w-full rounded-xl border border-line bg-white px-4 py-3 text-sm outline-none focus:border-brand"
              />
            ) : (
              question.options.map((option, i) => {
                const selected = answers[question.id] === option
                return (
                  <button
                    key={i}
                    onClick={() => choose(question, option)}
                    className={`flex w-full items-center gap-3 rounded-xl border px-4 py-3 text-left text-sm ${
                      selected
                        ? 'border-brand bg-brand-soft font-semibold'
                        : 'border-line bg-white hover:bg-brand-soft'
                    }`}
                  >
                    {question.qtype === 'mcq' && (
                      <span className="flex h-7 w-7 items-center justify-center rounded-full bg-page text-xs font-bold">
                        {LETTERS[i]}
                      </span>
                    )}
                    <span>{option}</span>
                  </button>
                )
              })
            )}
          </div>

          <div className="mt-8 flex items-center justify-between">
            <button
              onClick={() => setIndex(index - 1)}
              disabled={index === 0}
              className="rounded-xl border border-line px-5 py-2 text-sm font-semibold disabled:opacity-40"
            >
              ← Previous
            </button>
            {isLast ? (
              <button
                onClick={submit}
                disabled={submitting}
                className="rounded-xl bg-brand px-6 py-2 text-sm font-semibold text-white hover:bg-brand-dark disabled:opacity-50"
              >
                {submitting ? 'Checking...' : 'Submit quiz'}
              </button>
            ) : (
              <button
                onClick={() => setIndex(index + 1)}
                className="rounded-xl bg-brand px-6 py-2 text-sm font-semibold text-white hover:bg-brand-dark"
              >
                Next →
              </button>
            )}
          </div>
        </div>
      )}

      {result && (
        <>
          <div className="mt-6 rounded-3xl bg-brand p-8 text-white">
            <p className="text-sm font-semibold uppercase tracking-wide text-white/80">Your score</p>
            <p className="mt-1 text-5xl font-extrabold">
              {result.score} / {result.total}
              <span className="ml-3 text-2xl font-bold text-white/80">
                {Math.round((100 * result.score) / result.total)}%
              </span>
            </p>
            <div className="mt-5 flex gap-3">
              <button onClick={retake} className="rounded-xl bg-white px-5 py-2 text-sm font-semibold text-brand">
                Retake quiz
              </button>
              <Link to="/quizzes" className="rounded-xl border border-white/40 px-5 py-2 text-sm font-semibold">
                All quizzes
              </Link>
            </div>
          </div>

          <h2 className="mt-8 text-xl font-bold">Review</h2>
          <div className="mt-4 space-y-4">
            {result.results.map((r, i) => (
              <div
                key={r.question_id}
                className={`rounded-2xl border p-6 ${r.correct ? 'border-emerald-200 bg-emerald-50' : 'border-red-200 bg-red-50'}`}
              >
                <p className="text-xs font-semibold uppercase tracking-wide text-muted">
                  {r.correct ? '✓ Correct' : '✗ Incorrect'} · Question {i + 1} · {r.topic}
                </p>
                <p className="mt-2 font-bold">{r.question}</p>
                <p className="mt-3 text-sm">
                  <span className="font-semibold">Your answer:</span> {r.your_answer || 'No answer'}
                </p>
                {!r.correct && (
                  <p className="mt-1 text-sm">
                    <span className="font-semibold">Correct answer:</span> {r.correct_answer}
                  </p>
                )}
                {r.explanation && <p className="mt-2 text-sm text-muted">{r.explanation}</p>}
                {r.page && (
                  <Link
                    to={`/documents/${result.document_id}?page=${r.page}`}
                    className="mt-3 inline-block rounded-full border border-line bg-white px-3 py-1 text-xs font-semibold text-brand hover:bg-brand-soft"
                  >
                    {(result.source_type || quiz?.source_type) === 'youtube'
                      ? `▶️ See min. ${r.page}`
                      : `📄 See page ${r.page}`}
                  </Link>
                )}
              </div>
            ))}
          </div>
        </>
      )}
    </AppShell>
  )
}
