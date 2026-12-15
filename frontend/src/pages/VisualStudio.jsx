import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import AppShell from '../components/AppShell.jsx'
import VisualCard from '../components/VisualCard.jsx'
import { api } from '../lib/api'

const KINDS = [
  ['mindmap', '🧠 Mind Map (Branching Sub-Topics)'],
  ['flowchart', '🔀 Flowchart (Step-by-Step Process)'],
  ['erd', '🗄️ ER Diagram (Database Entities)'],
  ['class', '📦 Class Diagram (OOP Structure)'],
  ['sequence', '⏱️ Sequence Diagram (Interactions)'],
]

const QUICK_TOPICS = [
  'Divide and Conquer Algorithms (DAA)',
  'Dynamic Programming vs Greedy',
  'Database Normalization (1NF to BCNF)',
  'CPU Scheduling Algorithms',
  'HTTP Request Lifecycle',
]

export default function VisualStudio() {
  const [searchParams] = useSearchParams()
  const initialTopic = searchParams.get('topic') || ''
  const initialDoc = searchParams.get('doc') || ''

  const [sourceMode, setSourceMode] = useState(initialDoc ? 'document' : 'topic')
  const [topic, setTopic] = useState(initialTopic)
  const [documents, setDocuments] = useState([])
  const [docId, setDocId] = useState(initialDoc)
  const [pageFrom, setPageFrom] = useState('')
  const [pageTo, setPageTo] = useState('')
  const [useGeneralAi, setUseGeneralAi] = useState(true)
  const [kind, setKind] = useState('mindmap')
  const [language, setLanguage] = useState('english')

  const [diagrams, setDiagrams] = useState([])
  const [loading, setLoading] = useState(true)
  const [generating, setGenerating] = useState(false)
  const [regeneratingId, setRegeneratingId] = useState(null)
  const [error, setError] = useState('')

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

  async function handleGenerate(e) {
    e.preventDefault()
    if (generating) return
    setError('')
    setGenerating(true)
    try {
      let res
      if (sourceMode === 'topic') {
        if (!topic.trim()) {
          setError('Please enter a topic to visualize.')
          setGenerating(false)
          return
        }
        res = await api.createTopicDiagram({ topic: topic.trim(), kind, language })
      } else {
        if (!docId) {
          setError('Please select a document first.')
          setGenerating(false)
          return
        }
        res = await api.createDocumentDiagram(docId, {
          kind,
          topic: topic.trim() || null,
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

  return (
    <AppShell>
      <div>
        <h1 className="text-3xl font-extrabold">Visual Learning Studio</h1>
        <p className="mt-1 text-muted">
          Turn big topics into colorful branching mind maps, flowcharts, memory hooks, and interactive attention checks so concepts actually stick.
        </p>
      </div>

      {/* Generator Form */}
      <form onSubmit={handleGenerate} className="mt-7 rounded-3xl border border-line bg-card p-6 shadow-sm">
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
                  placeholder="e.g. Dynamic Programming or leave blank"
                  className="mt-1 w-full rounded-xl border border-line bg-white px-3 py-2.5 text-sm outline-none focus:border-brand"
                />
              </label>
            </>
          ) : (
            <label className="text-sm font-semibold md:col-span-2">
              Big Topic to Break into Visual Branches
              <input
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="e.g. Divide and Conquer, Normalization, TCP/IP, Graph Algorithms..."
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

        {sourceMode === 'topic' ? (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-muted">Try:</span>
            {QUICK_TOPICS.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTopic(t)}
                className="rounded-full border border-line bg-page px-3 py-1 text-xs font-semibold text-ink hover:border-brand hover:bg-brand-soft hover:text-brand"
              >
                {t}
              </button>
            ))}
          </div>
        ) : (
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
            {generating ? 'Designing visual map & attention checks...' : '✨ Create Visual Map'}
          </button>
          <span className="text-xs text-muted">
            Includes interactive sub-topic branch cards, memory hooks, downloadable SVG, and active attention checks.
          </span>
        </div>
      </form>

      {error && <p className="mt-4 rounded-xl bg-red-50 p-4 text-sm text-red-700">{error}</p>}

      <h2 className="mt-10 text-xl font-bold">Your Visual Maps ({diagrams.length})</h2>
      {loading && <p className="mt-4 text-muted">Loading your saved diagrams...</p>}
      {!loading && diagrams.length === 0 && (
        <div className="mt-4 rounded-2xl border border-line bg-card p-10 text-center text-muted">
          No visual maps yet. Pick a topic or document above and create your first branching mind map!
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
    </AppShell>
  )
}
