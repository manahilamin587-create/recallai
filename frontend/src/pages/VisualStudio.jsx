import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import AppShell from '../components/AppShell.jsx'
import InteractiveSimulators from '../components/InteractiveSimulators.jsx'
import MiniVideoPlayer from '../components/MiniVideoPlayer.jsx'
import VisualCard from '../components/VisualCard.jsx'
import { api } from '../lib/api'

const KINDS = [
  ['mindmap', '🧠 Mind Map (Branching Sub-Topics)'],
  ['flowchart', '🔀 Flowchart (Step-by-Step Process)'],
  ['erd', '🗄️ ER Diagram (Database Entities)'],
  ['class', '📦 Class Diagram (OOP Structure)'],
  ['sequence', '⏱️ Sequence Diagram (Interactions)'],
]

const VIDEO_HISTORY_KEY = 'recallai_video_history_v1'

function loadVideoHistory() {
  try {
    const raw = localStorage.getItem(VIDEO_HISTORY_KEY)
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function saveVideoHistory(items) {
  try {
    localStorage.setItem(VIDEO_HISTORY_KEY, JSON.stringify(items.slice(0, 15)))
  } catch {
    // Ignore storage quota issues
  }
}

export default function VisualStudio() {
  const [searchParams] = useSearchParams()
  const initialTopic = searchParams.get('topic') || ''
  const initialDoc = searchParams.get('doc') || ''
  const initialTab = ['diagrams', 'video', 'simulators'].includes(searchParams.get('tab'))
    ? searchParams.get('tab')
    : 'diagrams'
  const shouldAuto = searchParams.get('auto') === '1'

  const [studioTab, setStudioTab] = useState(initialTab)
  const [sourceMode, setSourceMode] = useState(initialDoc ? 'document' : 'topic')
  const [topic, setTopic] = useState(initialTopic)
  const [documents, setDocuments] = useState([])
  const [docId, setDocId] = useState(initialDoc)
  const [pageFrom, setPageFrom] = useState('')
  const [pageTo, setPageTo] = useState('')
  const [useGeneralAi, setUseGeneralAi] = useState(true)
  const [kind, setKind] = useState('flowchart')
  const [language, setLanguage] = useState('english')

  // Diagrams state
  const [diagrams, setDiagrams] = useState([])
  const [loading, setLoading] = useState(true)
  const [generating, setGenerating] = useState(false)
  const [regeneratingId, setRegeneratingId] = useState(null)

  // Mini-Video Storyboard state
  const [videoTopic, setVideoTopic] = useState(initialTopic)
  const [videoLang, setVideoLang] = useState('english')
  const [videoHistory, setVideoHistory] = useState(() => loadVideoHistory())
  const [storyboard, setStoryboard] = useState(null)
  const [generatingVideo, setGeneratingVideo] = useState(false)

  const [error, setError] = useState('')
  const autoTriggeredRef = useRef(false)

  useEffect(() => {
    api
      .listDocuments()
      .then((d) => {
        const ready = (d.documents || []).filter((x) => x.status === 'ready')
        setDocuments(ready)
        if (!docId && ready.length) setDocId(ready[0].id)
      })
      .catch(() => {})

    api
      .listDiagrams()
      .then((r) => setDiagrams(r.diagrams || []))
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false))
  }, [])

  async function runGenerateDiagram({
    overrideTopic = null,
    overrideDoc = null,
    overrideMode = null,
    overrideKind = null,
  } = {}) {
    if (generating) return
    const targetMode = overrideMode || sourceMode
    const targetTopic = (overrideTopic ?? topic).trim()
    const targetDoc = overrideDoc ?? docId
    const targetKind = overrideKind || kind

    setError('')
    setGenerating(true)
    try {
      let res
      if (targetMode === 'topic') {
        if (!targetTopic) {
          setError('Please enter a topic to visualize.')
          setGenerating(false)
          return
        }
        res = await api.createTopicDiagram({ topic: targetTopic, kind: targetKind, language })
      } else {
        if (!targetDoc) {
          setError('Please select a document first.')
          setGenerating(false)
          return
        }
        res = await api.createDocumentDiagram(targetDoc, {
          kind: targetKind,
          topic: targetTopic || null,
          page_from: pageFrom ? Number(pageFrom) : null,
          page_to: pageTo ? Number(pageTo) : null,
          language,
          use_general_ai: useGeneralAi,
        })
      }
      if (res?.diagram) {
        setDiagrams((list) => [res.diagram, ...list])
      }
    } catch (err) {
      setError(err.message)
    }
    setGenerating(false)
  }

  async function runGenerateVideo(overrideTopic = null) {
    if (generatingVideo) return
    const t = (overrideTopic ?? videoTopic).trim()
    if (!t) {
      setError('Please enter a topic for the animated mini-video.')
      return
    }
    setError('')
    setGeneratingVideo(true)
    try {
      const res = await api.createStoryboard({
        topic: t,
        language: videoLang,
        document_id: initialDoc || null,
      })
      if (res?.storyboard) {
        const entry = {
          id: `${Date.now()}`,
          topic: t,
          created_at: new Date().toISOString(),
          storyboard: res.storyboard,
        }
        setStoryboard(res.storyboard)
        setVideoHistory((prev) => {
          const next = [entry, ...prev.filter((x) => x.topic.toLowerCase() !== t.toLowerCase())].slice(0, 15)
          saveVideoHistory(next)
          return next
        })
      }
    } catch (err) {
      setError(err.message)
    }
    setGeneratingVideo(false)
  }

  // Auto-generate when arriving from Past Papers "Visualize" or "Mini-Video" button
  useEffect(() => {
    if (!shouldAuto || !initialTopic || autoTriggeredRef.current) return
    autoTriggeredRef.current = true
    if (initialTab === 'video') {
      runGenerateVideo(initialTopic)
    } else if (initialTab === 'diagrams') {
      runGenerateDiagram({
        overrideTopic: initialTopic,
        overrideDoc: initialDoc,
        overrideMode: initialDoc ? 'document' : 'topic',
        overrideKind: 'flowchart',
      })
    }
  }, [shouldAuto, initialTopic, initialDoc, initialTab])

  async function handleRegenerate(d) {
    if (regeneratingId) return
    setError('')
    setRegeneratingId(d.id)
    try {
      const res = d.document_id
        ? await api.createDocumentDiagram(d.document_id, {
            kind: d.kind,
            topic: d.title,
            page_from: d.page_from || null,
            page_to: d.page_to || null,
            language,
            use_general_ai: true,
          })
        : await api.createTopicDiagram({ topic: d.title, kind: d.kind, language })
      if (res?.diagram) {
        await api.deleteDiagram(d.id).catch(() => {})
        setDiagrams((list) => [res.diagram, ...list.filter((x) => x.id !== d.id)])
      }
    } catch (err) {
      setError(err.message)
    }
    setRegeneratingId(null)
  }

  async function handleDelete(d) {
    if (!window.confirm(`Delete "${d.title}"?`)) return
    setError('')
    try {
      await api.deleteDiagram(d.id)
      setDiagrams((list) => list.filter((x) => x.id !== d.id))
    } catch (err) {
      setError(err.message)
    }
  }

  const topTabClass = (name) =>
    `rounded-xl px-4 py-2.5 text-sm font-bold transition ${
      studioTab === name
        ? 'bg-brand text-white shadow-sm'
        : 'border border-line bg-card text-ink hover:border-brand hover:bg-brand-soft'
    }`

  return (
    <AppShell>
      <div>
        <h1 className="text-3xl font-extrabold text-[#000047]">Visual Learning Studio</h1>
        <p className="mt-1 text-muted">
          Understand topics visually without walls of text — branching mind maps &amp; flowcharts, narrated animated mini-videos, and live Master Theorem &amp; Data Structure simulators.
        </p>
      </div>

      {/* Mode Tabs */}
      <div className="mt-6 flex flex-wrap gap-2.5">
        <button type="button" onClick={() => setStudioTab('diagrams')} className={topTabClass('diagrams')}>
          🧠 Mind Maps &amp; Diagrams
        </button>
        <button type="button" onClick={() => setStudioTab('video')} className={topTabClass('video')}>
          🎬 Animated Mini-Video Explainer
        </button>
        <button type="button" onClick={() => setStudioTab('simulators')} className={topTabClass('simulators')}>
          ⚡ Live Simulators (Master Theorem · DS · Sorting)
        </button>
      </div>

      {error && <p className="mt-4 rounded-xl bg-red-50 p-4 text-sm text-red-700">{error}</p>}

      {/* TAB 1: Diagrams & Mind Maps */}
      {studioTab === 'diagrams' && (
        <>
          <form
            onSubmit={(e) => {
              e.preventDefault()
              runGenerateDiagram()
            }}
            className="mt-6 rounded-3xl border border-line bg-card p-6 shadow-xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="inline-flex rounded-xl border border-line bg-page p-1 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setSourceMode('topic')}
                  className={`rounded-lg px-4 py-1.5 transition ${
                    sourceMode === 'topic' ? 'bg-brand text-white' : 'text-ink hover:bg-brand-soft'
                  }`}
                >
                  ✨ Any Topic (General AI)
                </button>
                <button
                  type="button"
                  onClick={() => setSourceMode('document')}
                  className={`rounded-lg px-4 py-1.5 transition ${
                    sourceMode === 'document' ? 'bg-brand text-white' : 'text-ink hover:bg-brand-soft'
                  }`}
                >
                  📄 From My Library / YouTube / Past Paper
                </button>
              </div>

              <div className="inline-flex rounded-xl border border-line bg-page p-1 text-xs font-semibold">
                <span className="px-2 py-1 text-muted">Explain in:</span>
                <button
                  type="button"
                  onClick={() => setLanguage('english')}
                  className={`rounded-lg px-3 py-1 ${
                    language === 'english' ? 'bg-brand text-white' : 'text-ink hover:bg-brand-soft'
                  }`}
                >
                  English
                </button>
                <button
                  type="button"
                  onClick={() => setLanguage('roman_urdu')}
                  className={`rounded-lg px-3 py-1 ${
                    language === 'roman_urdu' ? 'bg-brand text-white' : 'text-ink hover:bg-brand-soft'
                  }`}
                >
                  Roman Urdu
                </button>
              </div>
            </div>

            <div className="mt-5 grid gap-4 md:grid-cols-3">
              {sourceMode === 'document' ? (
                <>
                  <label className="text-sm font-semibold">
                    Document / Video / Past Paper
                    <select
                      value={docId}
                      onChange={(e) => setDocId(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-line bg-white px-3 py-2.5 text-sm outline-none focus:border-brand"
                    >
                      {documents.length === 0 && <option value="">No ready documents yet</option>}
                      {documents.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.source_type === 'youtube' ? '▶️ ' : d.doc_kind === 'past_paper' ? '📝 ' : '📄 '}
                          {d.title}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="text-sm font-semibold">
                    Focus Topic (optional)
                    <input
                      value={topic}
                      onChange={(e) => setTopic(e.target.value)}
                      placeholder="e.g. Recursion Tree or leave blank"
                      className="mt-1 w-full rounded-xl border border-line bg-white px-3 py-2.5 text-sm outline-none focus:border-brand"
                    />
                  </label>
                </>
              ) : (
                <label className="text-sm font-semibold md:col-span-2">
                  Topic to Visualize (Flowchart, Mind Map, Graph, ERD, Class)
                  <input
                    value={topic}
                    onChange={(e) => setTopic(e.target.value)}
                    placeholder="e.g. Recursion Tree Method, Divide and Conquer, Normalization..."
                    className="mt-1 w-full rounded-xl border border-line bg-white px-4 py-2.5 text-sm outline-none focus:border-brand"
                    required
                  />
                </label>
              )}

              <label className="text-sm font-semibold">
                Visual Style
                <select
                  value={kind}
                  onChange={(e) => setKind(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-line bg-white px-3 py-2.5 text-sm outline-none focus:border-brand"
                >
                  {KINDS.map(([v, l]) => (
                    <option key={v} value={v}>
                      {l}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {sourceMode === 'document' && (
              <div className="mt-4 flex flex-wrap items-center gap-4 text-xs">
                <div className="flex items-center gap-2 font-semibold">
                  <span>Pages / Segments (optional):</span>
                  <input
                    type="number"
                    min="1"
                    placeholder="from"
                    value={pageFrom}
                    onChange={(e) => setPageFrom(e.target.value)}
                    className="w-20 rounded-xl border border-line bg-white px-2.5 py-1.5 text-xs outline-none focus:border-brand"
                  />
                  <span className="text-muted">to</span>
                  <input
                    type="number"
                    min="1"
                    placeholder="to"
                    value={pageTo}
                    onChange={(e) => setPageTo(e.target.value)}
                    className="w-20 rounded-xl border border-line bg-white px-2.5 py-1.5 text-xs outline-none focus:border-brand"
                  />
                </div>
                <label className="flex cursor-pointer items-center gap-1.5 font-semibold text-ink">
                  <input
                    type="checkbox"
                    checked={useGeneralAi}
                    onChange={(e) => setUseGeneralAi(e.target.checked)}
                  />
                  Enrich branches with General AI examples &amp; memory hooks
                </label>
              </div>
            )}

            <div className="mt-5 flex flex-wrap items-center gap-4">
              <button
                type="submit"
                disabled={generating || (sourceMode === 'document' && !docId)}
                className="rounded-xl bg-brand px-6 py-2.5 text-sm font-semibold text-white hover:bg-brand-dark disabled:opacity-50"
              >
                {generating ? 'Drawing visual diagram & attention checks...' : '✨ Create Visual Diagram'}
              </button>
              <span className="text-xs text-muted">
                Includes interactive sub-topic branch cards, memory hooks, downloadable SVG, and active attention checks.
              </span>
            </div>
          </form>

          {generating && (
            <div className="mt-6 rounded-2xl border border-brand/30 bg-brand-soft/60 p-6 text-center text-sm font-semibold text-brand">
              Drawing your visual diagram &amp; sub-topic branches...
            </div>
          )}

          <h2 className="mt-10 text-xl font-extrabold text-[#000047]">
            Your Visual Maps ({diagrams.length})
          </h2>
          {loading && <p className="mt-4 text-muted">Loading your saved diagrams...</p>}
          {!loading && diagrams.length === 0 && (
            <div className="mt-4 rounded-2xl border border-line bg-card p-10 text-center text-muted">
              No visual maps yet. Pick a topic or document above and create your first visual diagram!
            </div>
          )}

          <div className="mt-5 space-y-8">
            {diagrams.map((d, idx) => (
              <VisualCard
                key={d.id}
                diagram={d}
                enableFocusNudge={idx === 0}
                regenerating={regeneratingId === d.id}
                onRegenerate={() => handleRegenerate(d)}
                onDelete={() => handleDelete(d)}
              />
            ))}
          </div>
        </>
      )}

      {/* TAB 2: AI Animated Mini-Video Explainer */}
      {studioTab === 'video' && (
        <div className="mt-6 space-y-6">
          <form
            onSubmit={(e) => {
              e.preventDefault()
              runGenerateVideo()
            }}
            className="rounded-3xl border border-line bg-card p-6 shadow-xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-extrabold text-[#000047]">
                  🎬 Generate an Animated Step-by-Step Mini-Video
                </h2>
                <p className="mt-1 text-xs text-muted">
                  Type any exam problem, theorem (like Master Theorem), algorithm, or data structure — watch it solved step by step with voice narration!
                </p>
              </div>
              <div className="inline-flex rounded-xl border border-line bg-page p-1 text-xs font-semibold">
                <span className="px-2 py-1 text-muted">Narrate in:</span>
                <button
                  type="button"
                  onClick={() => setVideoLang('english')}
                  className={`rounded-lg px-3 py-1 ${
                    videoLang === 'english' ? 'bg-brand text-white' : 'text-ink hover:bg-brand-soft'
                  }`}
                >
                  English
                </button>
                <button
                  type="button"
                  onClick={() => setVideoLang('roman_urdu')}
                  className={`rounded-lg px-3 py-1 ${
                    videoLang === 'roman_urdu' ? 'bg-brand text-white' : 'text-ink hover:bg-brand-soft'
                  }`}
                >
                  Roman Urdu
                </button>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap gap-3">
              <input
                value={videoTopic}
                onChange={(e) => setVideoTopic(e.target.value)}
                placeholder="Type any topic, theorem, algorithm, or data structure..."
                className="min-w-[16rem] flex-1 rounded-xl border border-line bg-white px-4 py-3 text-sm outline-none focus:border-brand"
                required
              />
              <button
                type="submit"
                disabled={generatingVideo}
                className="rounded-xl bg-brand px-6 py-3 text-sm font-bold text-white hover:bg-brand-dark disabled:opacity-50"
              >
                {generatingVideo ? 'Directing animated scenes...' : '🎬 Create Mini-Video'}
              </button>
            </div>
          </form>

          {generatingVideo && (
            <div className="rounded-2xl border border-brand/30 bg-brand-soft/60 p-8 text-center text-sm font-semibold text-brand">
              🎬 Building your animated step-by-step explainer video...
            </div>
          )}

          {storyboard ? (
            <MiniVideoPlayer storyboard={storyboard} />
          ) : (
            !generatingVideo && (
              <div className="rounded-2xl border border-line bg-card p-10 text-center text-sm text-muted">
                Enter any topic above and click{' '}
                <strong className="text-ink">🎬 Create Mini-Video</strong> to watch a narrated step-by-step animated walkthrough.
              </div>
            )
          )}

          {videoHistory.length > 0 && (
            <div className="rounded-2xl border border-line bg-card p-6">
              <h3 className="text-base font-extrabold text-[#000047]">
                🎬 Your Mini-Video History ({videoHistory.length})
              </h3>
              <p className="mt-0.5 text-xs text-muted">
                Replay any mini-video you generated before without using another AI request.
              </p>
              <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {videoHistory.map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-col justify-between rounded-xl border border-line bg-page p-4"
                  >
                    <div>
                      <p className="font-bold text-sm text-[#000047]">{item.storyboard.title}</p>
                      <p className="mt-0.5 text-xs text-muted">
                        {item.storyboard.scenes?.length || 0} scenes ·{' '}
                        {new Date(item.created_at).toLocaleDateString()}
                      </p>
                    </div>
                    <div className="mt-3 flex gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setStoryboard(item.storyboard)
                          setVideoTopic(item.topic)
                        }}
                        className="flex-1 rounded-lg bg-brand px-3 py-1.5 text-xs font-bold text-white hover:bg-brand-dark"
                      >
                        ▶ Replay
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setVideoHistory((prev) => {
                            const next = prev.filter((x) => x.id !== item.id)
                            saveVideoHistory(next)
                            return next
                          })
                        }}
                        className="rounded-lg border border-line bg-white px-2.5 py-1.5 text-xs font-semibold text-muted hover:text-red-700"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: Live Instant Interactive Simulators */}
      {studioTab === 'simulators' && (
        <div className="mt-6">
          <InteractiveSimulators />
        </div>
      )}
    </AppShell>
  )
}
