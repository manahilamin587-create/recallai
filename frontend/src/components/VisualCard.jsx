import { useEffect, useState } from 'react'
import MermaidDiagram from './MermaidDiagram.jsx'
import SafeMarkdown from './SafeMarkdown.jsx'
import { isSpeechSynthesisSupported, speakText, stopSpeaking } from '../lib/speech'

const KIND_META = {
  mindmap: { icon: '🧠', label: 'Mind Map', badge: 'bg-indigo-100 text-indigo-800' },
  flowchart: { icon: '🔀', label: 'Flowchart', badge: 'bg-sky-100 text-sky-800' },
  erd: { icon: '🗄️', label: 'ER Diagram', badge: 'bg-emerald-100 text-emerald-800' },
  class: { icon: '📦', label: 'Class Diagram', badge: 'bg-purple-100 text-purple-800' },
  sequence: { icon: '⏱️', label: 'Sequence Diagram', badge: 'bg-amber-100 text-amber-900' },
}

const BRANCH_PALETTE = [
  'border-indigo-300 bg-indigo-50/70',
  'border-emerald-300 bg-emerald-50/70',
  'border-amber-300 bg-amber-50/70',
  'border-rose-300 bg-rose-50/70',
  'border-sky-300 bg-sky-50/70',
  'border-purple-300 bg-purple-50/70',
]

const BRANCH_DOT = [
  'bg-indigo-600',
  'bg-emerald-600',
  'bg-amber-500',
  'bg-rose-500',
  'bg-sky-600',
  'bg-purple-600',
]

export default function VisualCard({
  diagram,
  onDelete,
  onRegenerate,
  regenerating = false,
  enableFocusNudge = false,
}) {
  const branches = Array.isArray(diagram.branches) ? diagram.branches : []
  const [activeBranch, setActiveBranch] = useState(0)
  const [explored, setExplored] = useState(() => new Set(branches.length ? [0] : []))
  const [focusMode, setFocusMode] = useState(true)
  const [nudgeVisible, setNudgeVisible] = useState(false)
  const [checkIndex, setCheckIndex] = useState(0)
  const [studentGuess, setStudentGuess] = useState('')
  const [answerShown, setAnswerShown] = useState(false)
  const [remembered, setRemembered] = useState(() => new Set())
  const [speaking, setSpeaking] = useState(false)

  const speechSupported = isSpeechSynthesisSupported()
  const meta = KIND_META[diagram.kind] || KIND_META.mindmap

  const checkableBranches = branches.filter((b) => b.check_question && b.check_answer)
  const currentCheck = checkableBranches[checkIndex] || null

  // Gentle attention-grabbing pulse if student stays passive for 25s in Focus Mode
  useEffect(() => {
    if (!enableFocusNudge || !focusMode || checkableBranches.length === 0) {
      setNudgeVisible(false)
      return
    }
    if (remembered.size >= checkableBranches.length) {
      setNudgeVisible(false)
      return
    }
    const timer = setTimeout(() => {
      setNudgeVisible(true)
    }, 25000)
    return () => clearTimeout(timer)
  }, [enableFocusNudge, focusMode, activeBranch, checkIndex, answerShown, remembered.size, checkableBranches.length])

  useEffect(() => {
    return () => stopSpeaking()
  }, [])

  function selectBranch(idx) {
    setActiveBranch(idx)
    setExplored((prev) => new Set(prev).add(idx))
    setNudgeVisible(false)
  }

  function handleSpeakOverview() {
    if (!speechSupported) return
    if (speaking) {
      stopSpeaking()
      setSpeaking(false)
      return
    }
    const fullSpeech = [
      diagram.title,
      diagram.explanation,
      ...branches.map((b, i) => `Branch ${i + 1}: ${b.name}. ${b.summary} ${b.memory_hook || ''}`),
    ]
      .filter(Boolean)
      .join('. ')
    setSpeaking(true)
    const started = speakText(fullSpeech, {
      onEnd: () => setSpeaking(false),
      onError: () => setSpeaking(false),
    })
    if (!started) setSpeaking(false)
  }

  function markRemembered(didRemember) {
    setNudgeVisible(false)
    if (didRemember) {
      setRemembered((prev) => new Set(prev).add(checkIndex))
    }
    setStudentGuess('')
    setAnswerShown(false)
    setCheckIndex((i) => (i + 1 < checkableBranches.length ? i + 1 : 0))
  }

  const exploredPct = branches.length ? Math.round((100 * explored.size) / branches.length) : 100
  const selectedBranch = branches[activeBranch]

  return (
    <div className="rounded-3xl border border-line bg-card p-6 shadow-sm">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
            <span className={`rounded-full px-3 py-1 ${meta.badge}`}>
              {meta.icon} {meta.label}
            </span>
            {diagram.document_title && (
              <span className="rounded-full bg-page px-3 py-1 text-muted">
                📄 {diagram.document_title}
              </span>
            )}
            {diagram.page_from && diagram.page_to && (
              <span className="rounded-full bg-page px-3 py-1 text-muted">
                pp. {diagram.page_from}–{diagram.page_to}
              </span>
            )}
          </div>
          <h3 className="mt-2 text-xl font-extrabold">{diagram.title}</h3>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {speechSupported && (
            <button
              type="button"
              onClick={handleSpeakOverview}
              className="rounded-xl border border-line bg-page px-3 py-1.5 text-xs font-semibold text-ink hover:bg-brand-soft"
            >
              {speaking ? '⏹ Stop audio' : '🔊 Explain aloud'}
            </button>
          )}
          {onRegenerate && (
            <button
              type="button"
              onClick={onRegenerate}
              disabled={regenerating}
              className="rounded-xl border border-line bg-white px-3 py-1.5 text-xs font-semibold text-ink hover:bg-brand-soft disabled:opacity-50"
            >
              {regenerating ? 'Regenerating...' : '🔄 Regenerate'}
            </button>
          )}
          {onDelete && (
            <button
              type="button"
              onClick={onDelete}
              className="rounded-xl border border-line bg-white px-3 py-1.5 text-xs font-semibold text-muted hover:bg-red-50 hover:text-red-700"
            >
              Delete
            </button>
          )}
        </div>
      </div>

      {/* Attention Nudge Banner (pops gently if student stops interacting) */}
      {nudgeVisible && currentCheck && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border-2 border-amber-400 bg-amber-50 px-4 py-3 animate-pulse">
          <div className="text-sm font-bold text-amber-950">
            👀 Hey! Still paying attention? Quick 10-second brain check on{' '}
            <span className="underline">{currentCheck.name}</span> below!
          </div>
          <button
            type="button"
            onClick={() => setNudgeVisible(false)}
            className="rounded-xl bg-amber-500 px-3 py-1.5 text-xs font-bold text-white hover:bg-amber-600"
          >
            I&apos;m focused! ✓
          </button>
        </div>
      )}

      {/* Visual Mermaid Diagram */}
      <div className="mt-5">
        <MermaidDiagram
          code={diagram.code}
          title={diagram.title}
          onRegenerate={onRegenerate}
          regenerating={regenerating}
        />
      </div>

      {/* Plain-language overview */}
      {diagram.explanation && (
        <div className="mt-5 rounded-2xl border border-line bg-brand-soft/60 p-4">
          <p className="text-xs font-bold uppercase tracking-wide text-brand">Big Picture</p>
          <div dir="auto" className="md mt-1 text-sm text-ink">
            <SafeMarkdown>{diagram.explanation}</SafeMarkdown>
          </div>
        </div>
      )}

      {/* Interactive Sub-Topic Branches */}
      {branches.length > 0 && (
        <div className="mt-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="font-bold">Explore Sub-Topic Branches</h4>
              <p className="text-xs text-muted">
                Click each colored branch to see its concrete example and memory trick so you never forget it.
              </p>
            </div>
            <div className="flex items-center gap-2 text-xs font-semibold">
              <span className="text-brand">
                {explored.size} / {branches.length} branches explored
              </span>
              <div className="h-2 w-24 rounded-full bg-line">
                <div
                  className="h-2 rounded-full bg-brand transition-all"
                  style={{ width: `${exploredPct}%` }}
                />
              </div>
            </div>
          </div>

          {/* Clickable branch pills */}
          <div className="mt-3 flex flex-wrap gap-2">
            {branches.map((b, idx) => {
              const isSelected = idx === activeBranch
              const isVisited = explored.has(idx)
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => selectBranch(idx)}
                  className={`flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-bold transition ${
                    isSelected
                      ? 'border-brand bg-brand text-white shadow-sm'
                      : `${BRANCH_PALETTE[idx % BRANCH_PALETTE.length]} text-ink hover:border-brand`
                  }`}
                >
                  <span
                    className={`h-2.5 w-2.5 rounded-full ${
                      isSelected ? 'bg-white' : BRANCH_DOT[idx % BRANCH_DOT.length]
                    }`}
                  />
                  <span>{b.name}</span>
                  {isVisited && !isSelected && <span className="text-[10px] opacity-70">✓</span>}
                </button>
              )
            })}
          </div>

          {/* Selected branch detail card */}
          {selectedBranch && (
            <div
              className={`mt-4 rounded-2xl border-2 p-5 transition ${
                BRANCH_PALETTE[activeBranch % BRANCH_PALETTE.length]
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h5 className="text-base font-extrabold text-ink">
                  Branch {activeBranch + 1}: {selectedBranch.name}
                </h5>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      selectBranch(activeBranch > 0 ? activeBranch - 1 : branches.length - 1)
                    }
                    className="rounded-lg border border-line bg-white px-2.5 py-1 text-xs font-semibold hover:bg-page"
                  >
                    ← Prev
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      selectBranch(activeBranch + 1 < branches.length ? activeBranch + 1 : 0)
                    }
                    className="rounded-lg border border-line bg-white px-2.5 py-1 text-xs font-semibold hover:bg-page"
                  >
                    Next →
                  </button>
                </div>
              </div>

              <p dir="auto" className="mt-2 text-sm leading-relaxed text-ink">
                {selectedBranch.summary}
              </p>

              <div className="mt-4 grid gap-3 md:grid-cols-2">
                {selectedBranch.example && (
                  <div className="rounded-xl border border-line bg-white p-3.5">
                    <p className="text-[11px] font-bold uppercase tracking-wide text-brand">
                      🎯 Concrete Example
                    </p>
                    <p dir="auto" className="mt-1 text-sm text-ink">
                      {selectedBranch.example}
                    </p>
                  </div>
                )}
                {selectedBranch.memory_hook && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5">
                    <p className="text-[11px] font-bold uppercase tracking-wide text-amber-900">
                      💡 Don&apos;t Forget (Memory Hook)
                    </p>
                    <p dir="auto" className="mt-1 text-sm font-medium text-amber-950">
                      {selectedBranch.memory_hook}
                    </p>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Active Attention Check Box */}
      {currentCheck && (
        <div className="mt-6 rounded-2xl border-2 border-brand/30 bg-gradient-to-r from-brand-soft/80 to-amber-50/70 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-brand px-3 py-1 text-xs font-bold text-white">
                ⚡ Quick Attention Check ({checkIndex + 1}/{checkableBranches.length})
              </span>
              <span className="text-xs font-bold text-ink">
                🔥 {remembered.size}/{checkableBranches.length} nailed
              </span>
            </div>
            {enableFocusNudge && (
              <label className="flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-muted">
                <input
                  type="checkbox"
                  checked={focusMode}
                  onChange={(e) => setFocusMode(e.target.checked)}
                />
                Focus check reminders
              </label>
            )}
          </div>

          <p dir="auto" className="mt-3 text-base font-bold text-ink">
            {currentCheck.check_question}
          </p>

          <div className="mt-3 flex flex-wrap gap-2">
            <input
              dir="auto"
              value={studentGuess}
              onChange={(e) => setStudentGuess(e.target.value)}
              placeholder="Try answering from memory in a few words..."
              className="min-w-[14rem] flex-1 rounded-xl border border-line bg-white px-4 py-2 text-sm outline-none focus:border-brand"
            />
            {!answerShown ? (
              <button
                type="button"
                onClick={() => {
                  setAnswerShown(true)
                  setNudgeVisible(false)
                }}
                className="rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-dark"
              >
                Check Answer
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => markRemembered(true)}
                  className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                >
                  ✅ Got it!
                </button>
                <button
                  type="button"
                  onClick={() => markRemembered(false)}
                  className="rounded-xl border border-amber-300 bg-amber-100 px-4 py-2 text-xs font-bold text-amber-950 hover:bg-amber-200"
                >
                  🔁 Ask me again
                </button>
              </>
            )}
          </div>

          {answerShown && (
            <div dir="auto" className="mt-3 rounded-xl border border-emerald-200 bg-white p-3 text-sm text-ink">
              <span className="font-bold text-emerald-700">Answer: </span>
              {currentCheck.check_answer}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
