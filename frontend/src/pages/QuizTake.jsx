import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import AppShell from '../components/AppShell.jsx'
import { api } from '../lib/api'

const LETTERS = ['A', 'B', 'C', 'D']

function formatClock(totalSeconds) {
  const s = Math.max(0, Math.floor(totalSeconds))
  const mins = Math.floor(s / 60)
  const secs = s % 60
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
}

export default function QuizTake() {
  const { id } = useParams()
  const [quiz, setQuiz] = useState(null)
  const [questions, setQuestions] = useState([])
  const [attempts, setAttempts] = useState([])
  const [answers, setAnswers] = useState({})
  const [index, setIndex] = useState(0)
  const [result, setResult] = useState(null)
  const [submitting, setSubmitting] = useState(false)
  const [timedOut, setTimedOut] = useState(false)
  const [secondsLeft, setSecondsLeft] = useState(null)
  const [error, setError] = useState('')

  const startedAtRef = useRef(Date.now())
  const answersRef = useRef({})
  const submittingRef = useRef(false)

  useEffect(() => {
    answersRef.current = answers
  }, [answers])

  function load() {
    api
      .getQuiz(id)
      .then((data) => {
        setQuiz(data.quiz)
        setQuestions(data.questions)
        setAttempts(data.attempts)
        if (data.quiz?.time_limit_minutes && !result) {
          setSecondsLeft((prev) => (prev === null ? data.quiz.time_limit_minutes * 60 : prev))
        }
      })
      .catch((e) => setError(e.message))
  }

  useEffect(() => {
    startedAtRef.current = Date.now()
    setSecondsLeft(null)
    setTimedOut(false)
    setResult(null)
    load()
  }, [id])

  // Countdown timer for timed mock exams
  useEffect(() => {
    if (!quiz?.time_limit_minutes || result || secondsLeft === null) return
    if (secondsLeft <= 0) {
      if (!submittingRef.current) {
        setTimedOut(true)
        submitAttempt(true)
      }
      return
    }
    const timer = setInterval(() => {
      setSecondsLeft((s) => (s !== null && s > 0 ? s - 1 : 0))
    }, 1000)
    return () => clearInterval(timer)
  }, [quiz?.time_limit_minutes, result, secondsLeft])

  function choose(question, value) {
    setAnswers((a) => ({ ...a, [question.id]: value }))
  }

  async function submitAttempt(autoSubmitted = false) {
    if (submittingRef.current) return
    const currentAnswers = answersRef.current
    if (!autoSubmitted) {
      const unanswered = questions.filter((q) => !(currentAnswers[q.id] || '').trim()).length
      if (unanswered > 0 && !window.confirm(`You left ${unanswered} question(s) unanswered. Submit anyway?`)) {
        return
      }
    }
    submittingRef.current = true
    setSubmitting(true)
    setError('')
    const elapsedSec = Math.max(1, Math.round((Date.now() - startedAtRef.current) / 1000))
    const cappedSec = quiz?.time_limit_minutes
      ? Math.min(elapsedSec, quiz.time_limit_minutes * 60)
      : elapsedSec
    try {
      setResult(await api.submitQuiz(id, currentAnswers, cappedSec))
      load()
    } catch (err) {
      setError(err.message)
    }
    setSubmitting(false)
    submittingRef.current = false
  }

  function retake() {
    setAnswers({})
    setIndex(0)
    setResult(null)
    setTimedOut(false)
    startedAtRef.current = Date.now()
    if (quiz?.time_limit_minutes) {
      setSecondsLeft(quiz.time_limit_minutes * 60)
    }
  }

  const question = questions[index]
  const isLast = index === questions.length - 1
  const isTimed = Boolean(quiz?.time_limit_minutes)
  const urgentTimer = secondsLeft !== null && secondsLeft <= 60
  const warnTimer = secondsLeft !== null && secondsLeft > 60 && secondsLeft <= 180

  const topicBreakdown =
    result?.topic_breakdown ||
    (() => {
      if (!result?.results) return []
      const map = {}
      for (const r of result.results) {
        const t = r.topic || 'General'
        map[t] = map[t] || { topic: t, correct: 0, total: 0 }
        map[t].total += 1
        if (r.correct) map[t].correct += 1
      }
      return Object.values(map)
        .map((v) => ({ ...v, percent: Math.round((100 * v.correct) / v.total) }))
        .sort((a, b) => a.percent - b.percent)
    })()

  return (
    <AppShell>
      <Link to="/quizzes" className="text-sm font-semibold text-brand hover:underline">
        ← Back to quizzes
      </Link>
      {error && <p className="mt-4 rounded-xl bg-red-50 p-4 text-sm text-red-700">{error}</p>}
      {!quiz && !error && <p className="mt-6 text-muted">Loading...</p>}

      {quiz && (
        <div className="mt-4 flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="break-words text-3xl font-extrabold text-[#000047]">{quiz.title}</h1>
            <p className="mt-1 text-muted">
              {questions.length} questions · {quiz.difficulty}
              {isTimed && ` · ⏱️ ${quiz.time_limit_minutes}-min Timed Mock Exam`}
              {attempts.length > 0 &&
                ` · Previous scores: ${attempts.slice(0, 5).map((a) => `${a.score}/${a.total}`).join(', ')}`}
            </p>
          </div>
          {isTimed && !result && secondsLeft !== null && (
            <div
              className={`rounded-2xl border-2 px-5 py-3 text-center font-mono ${
                urgentTimer
                  ? 'animate-pulse border-red-400 bg-red-50 text-red-700'
                  : warnTimer
                    ? 'border-amber-400 bg-amber-50 text-amber-900'
                    : 'border-brand/30 bg-brand-soft text-[#000047]'
              }`}
            >
              <p className="font-sans text-[10px] font-bold uppercase tracking-wider">Time Left</p>
              <p className="text-2xl font-extrabold">{formatClock(secondsLeft)}</p>
            </div>
          )}
        </div>
      )}

      {quiz && !result && question && (
        <div className="mt-6 rounded-3xl border border-line bg-card p-8 shadow-xs">
          {/* Quick Question Navigator for Mock Exams / Multi-Question Sets */}
          {questions.length > 1 && (
            <div className="mb-5 flex flex-wrap gap-1.5">
              {questions.map((q, qIdx) => {
                const answered = Boolean((answers[q.id] || '').trim())
                return (
                  <button
                    key={q.id}
                    type="button"
                    onClick={() => setIndex(qIdx)}
                    className={`h-8 w-8 rounded-lg text-xs font-bold transition ${
                      qIdx === index
                        ? 'bg-brand text-white'
                        : answered
                          ? 'bg-emerald-100 text-emerald-900'
                          : 'border border-line bg-page text-muted hover:border-brand'
                    }`}
                  >
                    {qIdx + 1}
                  </button>
                )
              })}
            </div>
          )}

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

          <p className="mt-6 text-lg font-bold leading-relaxed text-[#000047]">{question.question}</p>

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
                    className={`flex w-full items-center gap-3 rounded-xl border px-4 py-3 text-left text-sm transition ${
                      selected
                        ? 'border-brand bg-brand-soft font-semibold text-[#000047]'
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
            <div className="flex items-center gap-2">
              {!isLast && (
                <button
                  onClick={() => setIndex(index + 1)}
                  className="rounded-xl bg-brand px-6 py-2 text-sm font-semibold text-white hover:bg-brand-dark"
                >
                  Next →
                </button>
              )}
              {(isLast || isTimed) && (
                <button
                  onClick={() => submitAttempt(false)}
                  disabled={submitting}
                  className={`rounded-xl px-6 py-2 text-sm font-semibold disabled:opacity-50 ${
                    isLast
                      ? 'bg-brand text-white hover:bg-brand-dark'
                      : 'border border-brand bg-brand-soft text-brand hover:bg-brand hover:text-white'
                  }`}
                >
                  {submitting ? 'Checking...' : isTimed ? 'Submit Mock Exam' : 'Submit quiz'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {result && (
        <>
          <div className="mt-6 rounded-3xl bg-gradient-to-r from-[#000047] via-[#000060] to-[#000075] p-8 text-white shadow-lg">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-sm font-semibold uppercase tracking-wide text-blue-200">
                  {timedOut ? '⏱️ Time up — Auto-submitted' : 'Your score'}
                </p>
                <p className="mt-1 text-5xl font-extrabold">
                  {result.score} / {result.total}
                  <span className="ml-3 text-2xl font-bold text-amber-300">
                    {Math.round((100 * result.score) / result.total)}%
                  </span>
                </p>
                {typeof result.duration_seconds === 'number' && (
                  <p className="mt-2 text-sm text-blue-100">
                    ⏱️ Time used: <strong>{formatClock(result.duration_seconds)}</strong>
                    {result.time_limit_minutes ? ` of ${result.time_limit_minutes}:00` : ''}
                  </p>
                )}
              </div>
              <div className="flex gap-3">
                <button
                  onClick={retake}
                  className="rounded-xl bg-white px-5 py-2.5 text-sm font-bold text-[#000047] hover:bg-blue-50"
                >
                  Retake
                </button>
                <Link
                  to="/quizzes"
                  className="rounded-xl border border-white/30 px-5 py-2.5 text-sm font-semibold text-white hover:bg-white/15"
                >
                  All quizzes
                </Link>
              </div>
            </div>
          </div>

          {/* Per-Topic Breakdown */}
          {topicBreakdown.length > 0 && (
            <div className="mt-6 rounded-2xl border border-line bg-card p-6 shadow-xs">
              <h2 className="text-base font-extrabold text-[#000047]">📊 Performance by Topic</h2>
              <p className="mt-0.5 text-xs text-muted">
                Weakest topics are shown first so you know exactly what to revise next.
              </p>
              <div className="mt-4 space-y-3">
                {topicBreakdown.map((tb) => (
                  <div key={tb.topic}>
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-bold text-[#000047]">{tb.topic}</span>
                      <span className="text-xs font-semibold text-muted">
                        {tb.correct}/{tb.total} ({tb.percent}%)
                      </span>
                    </div>
                    <div className="mt-1 h-2.5 rounded-full bg-line">
                      <div
                        className={`h-2.5 rounded-full ${
                          tb.percent >= 70
                            ? 'bg-emerald-500'
                            : tb.percent >= 40
                              ? 'bg-amber-400'
                              : 'bg-red-500'
                        }`}
                        style={{ width: `${Math.max(4, tb.percent)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <h2 className="mt-8 text-xl font-extrabold text-[#000047]">Review</h2>
          <div className="mt-4 space-y-4">
            {result.results.map((r, i) => (
              <div
                key={r.question_id}
                className={`rounded-2xl border p-6 ${r.correct ? 'border-emerald-200 bg-emerald-50' : 'border-red-200 bg-red-50'}`}
              >
                <p className="text-xs font-semibold uppercase tracking-wide text-muted">
                  {r.correct ? '✓ Correct' : '✗ Incorrect'} · Question {i + 1} · {r.topic}
                </p>
                <p className="mt-2 font-bold text-[#000047]">{r.question}</p>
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
