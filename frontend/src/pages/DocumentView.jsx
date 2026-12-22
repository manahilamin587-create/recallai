import { useEffect, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import AppShell from '../components/AppShell.jsx'
import SafeMarkdown from '../components/SafeMarkdown.jsx'
import VisualCard from '../components/VisualCard.jsx'
import { api } from '../lib/api'
import { safeExternalUrl } from '../lib/safeUrl'

const KINDS = [
  ['summary', 'Summary'],
  ['key_points', 'Key points'],
  ['notes', 'Chapter notes'],
  ['definitions', 'Definitions'],
]
const STYLES = [
  ['beginner', 'Beginner-friendly'],
  ['simple', 'Simple'],
  ['detailed', 'Detailed'],
  ['example', 'Example-based'],
  ['exam', 'Exam-oriented'],
]
const LANGUAGES = [
  ['english', 'English'],
  ['roman_urdu', 'Roman Urdu'],
]
const ALL_STYLE_LABELS = [...STYLES, ['roman_urdu', 'Roman Urdu'], ['urdu', 'Roman Urdu']]
const labelOf = (list, value) => list.find(([v]) => v === value)?.[1] || value

const selectClass =
  'w-full rounded-xl border border-line bg-white px-3 py-2 text-sm outline-none focus:border-brand'
const numberClass =
  'w-24 rounded-xl border border-line bg-white px-3 py-2 text-sm outline-none focus:border-brand'

export default function DocumentView() {
  const { id } = useParams()
  const [searchParams] = useSearchParams()
  const [tab, setTab] = useState(
    ['notes', 'diagrams'].includes(searchParams.get('tab')) ? searchParams.get('tab') : 'pages'
  )
  const [data, setData] = useState(null)
  const [page, setPage] = useState(Number(searchParams.get('page')) || 1)
  const [error, setError] = useState('')
  const [summaries, setSummaries] = useState([])
  const [diagrams, setDiagrams] = useState([])
  const [diagramKind, setDiagramKind] = useState('mindmap')
  const [diagramTopic, setDiagramTopic] = useState('')
  const [diagramLang, setDiagramLang] = useState('english')
  const [generatingDiagram, setGeneratingDiagram] = useState(false)
  const [regeneratingDiagramId, setRegeneratingDiagramId] = useState(null)
  const [kind, setKind] = useState('summary')
  const [style, setStyle] = useState('beginner')
  const [language, setLanguage] = useState('english')
  const [generalAi, setGeneralAi] = useState(false)
  const [pageFrom, setPageFrom] = useState('')
  const [pageTo, setPageTo] = useState('')
  const [generating, setGenerating] = useState(false)

  useEffect(() => {
    api.getPages(id).then(setData).catch((e) => setError(e.message))
    api.listSummaries(id).then((r) => setSummaries(r.summaries)).catch(() => {})
    api.listDocumentDiagrams(id).then((r) => setDiagrams(r.diagrams || [])).catch(() => {})
  }, [id])

  const isVideo = data?.document?.source_type === 'youtube'
  const total = data?.pages.length || 0
  const current = data?.pages.find((p) => p.page_number === page)

  function go(n) {
    setPage(Math.min(Math.max(1, n), total))
  }

  async function generate(e) {
    e.preventDefault()
    setError('')
    setGenerating(true)
    try {
      const created = await api.createSummary(id, {
        kind,
        style,
        language,
        general_ai: generalAi,
        page_from: pageFrom ? Number(pageFrom) : null,
        page_to: pageTo ? Number(pageTo) : null,
      })
      setSummaries((list) => [created, ...list])
    } catch (err) {
      setError(err.message)
    }
    setGenerating(false)
  }

  async function remove(item) {
    if (!window.confirm('Delete this saved item?')) return
    try {
      await api.deleteSummary(item.id)
      setSummaries((list) => list.filter((x) => x.id !== item.id))
    } catch (err) {
      setError(err.message)
    }
  }

  async function generateDiagram(e) {
    e.preventDefault()
    if (generatingDiagram) return
    setError('')
    setGeneratingDiagram(true)
    try {
      const res = await api.createDocumentDiagram(id, {
        kind: diagramKind,
        topic: diagramTopic.trim() || null,
        page_from: pageFrom ? Number(pageFrom) : null,
        page_to: pageTo ? Number(pageTo) : null,
        language: diagramLang,
        use_general_ai: true,
      })
      if (res?.diagram) {
        setDiagrams((list) => [res.diagram, ...list])
      }
    } catch (err) {
      setError(err.message)
    }
    setGeneratingDiagram(false)
  }

  async function regenerateDiagram(d) {
    if (regeneratingDiagramId) return
    setError('')
    setRegeneratingDiagramId(d.id)
    try {
      const res = await api.createDocumentDiagram(id, {
        kind: d.kind,
        topic: d.title,
        page_from: d.page_from || null,
        page_to: d.page_to || null,
        language: diagramLang,
        use_general_ai: true,
      })
      if (res?.diagram) {
        await api.deleteDiagram(d.id).catch(() => {})
        setDiagrams((list) => [res.diagram, ...list.filter((x) => x.id !== d.id)])
      }
    } catch (err) {
      setError(err.message)
    }
    setRegeneratingDiagramId(null)
  }

  async function removeDiagram(d) {
    if (!window.confirm(`Delete "${d.title}"?`)) return
    try {
      await api.deleteDiagram(d.id)
      setDiagrams((list) => list.filter((x) => x.id !== d.id))
    } catch (err) {
      setError(err.message)
    }
  }

  const tabClass = (name) =>
    `rounded-xl px-5 py-2 text-sm font-semibold ${
      tab === name ? 'bg-brand text-white' : 'border border-line bg-card hover:bg-brand-soft'
    }`

  return (
    <AppShell>
      <Link to="/library" className="text-sm font-semibold text-brand hover:underline">
        ← Back to library
      </Link>
      {error && <p className="mt-4 rounded-xl bg-red-50 p-4 text-sm text-red-700">{error}</p>}
      {!data && !error && <p className="mt-6 text-muted">Loading...</p>}
      {data && (
        <>
          <h1 className="mt-4 break-words text-3xl font-extrabold">{data.document.title}</h1>
          <div className="mt-1 flex flex-wrap items-center gap-3 text-muted">
            <span>
              {isVideo
                ? `${total} one-minute ${total === 1 ? 'segment' : 'segments'}`
                : `${total} pages`}
            </span>
            {isVideo && safeExternalUrl(data.document.source_url) && (
              <a
                href={safeExternalUrl(data.document.source_url)}
                target="_blank"
                rel="noopener noreferrer"
                className="text-sm font-semibold text-brand hover:underline"
              >
                Open on YouTube ↗
              </a>
            )}
          </div>

          <div className="mt-6 flex flex-wrap gap-2">
            <button onClick={() => setTab('pages')} className={tabClass('pages')}>
              {isVideo ? 'Segments' : 'Pages'}
            </button>
            <button onClick={() => setTab('notes')} className={tabClass('notes')}>
              Summaries and notes ({summaries.length})
            </button>
            <button onClick={() => setTab('diagrams')} className={tabClass('diagrams')}>
              🧠 Diagrams ({diagrams.length})
            </button>
            <Link
              to={`/chat?doc=${id}`}
              className="rounded-xl border border-line bg-card px-5 py-2 text-sm font-semibold hover:bg-brand-soft"
            >
              📄 Ask From Sources
            </Link>
            <Link
              to={`/tutor?topic=${encodeURIComponent(data.document.title)}`}
              className="rounded-xl border border-brand bg-brand-soft px-5 py-2 text-sm font-semibold text-brand hover:bg-brand hover:text-white"
            >
              ✨ General AI Tutor
            </Link>
          </div>

          {tab === 'pages' && (
            <>
              <div className="mt-6 flex flex-wrap items-center gap-3">
                <button
                  onClick={() => go(page - 1)}
                  disabled={page <= 1}
                  className="rounded-xl border border-line bg-card px-4 py-2 text-sm font-semibold disabled:opacity-40"
                >
                  ← Previous
                </button>
                <span className="text-sm font-semibold">{isVideo ? 'Segment' : 'Page'}</span>
                <input
                  type="number"
                  min="1"
                  max={total}
                  value={page}
                  onChange={(e) => go(Number(e.target.value) || 1)}
                  className="w-20 rounded-xl border border-line bg-white px-3 py-2 text-sm outline-none focus:border-brand"
                />
                <span className="text-sm text-muted">of {total}</span>
                <button
                  onClick={() => go(page + 1)}
                  disabled={page >= total}
                  className="rounded-xl border border-line bg-card px-4 py-2 text-sm font-semibold disabled:opacity-40"
                >
                  Next →
                </button>
              </div>
              <div className="mt-6 rounded-2xl border border-line bg-card p-8 shadow-sm">
                <p className="text-xs font-semibold uppercase tracking-wide text-muted">
                  {isVideo ? `Segment ${page}` : `Page ${page}`}
                </p>
                <p className="mt-3 whitespace-pre-wrap leading-relaxed">
                  {current?.text || (isVideo ? 'No captions found in this segment.' : 'No text was found on this page.')}
                </p>
              </div>
            </>
          )}

          {tab === 'notes' && (
            <>
              <form onSubmit={generate} className="mt-6 rounded-2xl border border-line bg-card p-6">
                <h2 className="font-bold">Create study material</h2>
                <div className="mt-4 grid gap-4 md:grid-cols-5">
                  <label className="text-sm font-semibold">
                    Type
                    <select value={kind} onChange={(e) => setKind(e.target.value)} className={`mt-1 ${selectClass}`}>
                      {KINDS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                    </select>
                  </label>
                  <label className="text-sm font-semibold">
                    Language
                    <select value={language} onChange={(e) => setLanguage(e.target.value)} className={`mt-1 ${selectClass}`}>
                      {LANGUAGES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                    </select>
                  </label>
                  <label className="text-sm font-semibold">
                    Style
                    <select value={style} onChange={(e) => setStyle(e.target.value)} className={`mt-1 ${selectClass}`}>
                      {STYLES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                    </select>
                  </label>
                  <div className="text-sm font-semibold">
                    {isVideo ? 'Segments (optional)' : 'Pages (optional)'}
                    <div className="mt-1 flex items-center gap-2">
                      <input type="number" min="1" max={total} placeholder="from" value={pageFrom}
                        onChange={(e) => setPageFrom(e.target.value)} className={numberClass} />
                      <span className="text-muted">to</span>
                      <input type="number" min="1" max={total} placeholder="to" value={pageTo}
                        onChange={(e) => setPageTo(e.target.value)} className={numberClass} />
                    </div>
                  </div>
                  <div className="flex items-end">
                    <button
                      disabled={generating}
                      className="w-full rounded-xl bg-brand px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-dark disabled:opacity-50"
                    >
                      {generating ? 'Generating...' : 'Generate'}
                    </button>
                  </div>
                </div>
                <label className="mt-3 flex cursor-pointer items-center gap-2 text-xs font-semibold text-ink">
                  <input
                    type="checkbox"
                    checked={generalAi}
                    onChange={(e) => setGeneralAi(e.target.checked)}
                  />
                  <span>✨ Enrich with General AI explanations &amp; real-world examples (great for short lectures)</span>
                </label>
                <p className="mt-2 text-xs text-muted">
                  Leave the pages empty to use the whole document. Shorter ranges give more focused notes.
                  Each generation counts as one AI request.
                </p>
              </form>

              {summaries.length === 0 && (
                <div className="mt-6 rounded-2xl border border-line bg-card p-10 text-center text-muted">
                  Nothing saved yet. Generate your first summary above.
                </div>
              )}

              <div className="mt-6 space-y-5">
                {summaries.map((s) => (
                  <div key={s.id} className="rounded-2xl border border-line bg-card p-6 shadow-sm">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                        <span className="rounded-full bg-brand-soft px-3 py-1 text-brand">{labelOf(KINDS, s.kind)}</span>
                        <span className="rounded-full bg-page px-3 py-1 text-muted">{labelOf(ALL_STYLE_LABELS, s.style)}</span>
                        <span className="rounded-full bg-page px-3 py-1 text-muted">
                          {isVideo ? `min. ${s.page_from}–${s.page_to}` : `pp. ${s.page_from}–${s.page_to}`}
                        </span>
                        <span className="text-muted">{new Date(s.created_at).toLocaleString()}</span>
                      </div>
                      <button onClick={() => remove(s)} className="text-sm font-semibold text-muted hover:text-red-700">
                        Delete
                      </button>
                    </div>
                    {s.truncated && (
                      <p className="mt-3 rounded-xl bg-amber-50 p-3 text-xs text-amber-900">
                        The range was too long, so this covers {isVideo ? 'segments' : 'pages'} {s.page_from}–{s.page_to} only.
                        Choose a shorter range to cover the rest.
                      </p>
                    )}
                    <div dir="auto" className="md mt-3 text-sm">
                      <SafeMarkdown>{s.content}</SafeMarkdown>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}

          {tab === 'diagrams' && (
            <>
              <form onSubmit={generateDiagram} className="mt-6 rounded-2xl border border-line bg-card p-6">
                <h2 className="font-bold">Create Visual Diagram &amp; Branching Mind Map</h2>
                <div className="mt-4 grid gap-4 md:grid-cols-4">
                  <label className="text-sm font-semibold">
                    Diagram type
                    <select
                      value={diagramKind}
                      onChange={(e) => setDiagramKind(e.target.value)}
                      className={`mt-1 ${selectClass}`}
                    >
                      <option value="mindmap">🧠 Mind Map (Branches)</option>
                      <option value="flowchart">🔀 Flowchart</option>
                      <option value="erd">🗄️ ER Diagram</option>
                      <option value="class">📦 Class Diagram</option>
                      <option value="sequence">⏱️ Sequence Diagram</option>
                    </select>
                  </label>
                  <label className="text-sm font-semibold">
                    Language
                    <select
                      value={diagramLang}
                      onChange={(e) => setDiagramLang(e.target.value)}
                      className={`mt-1 ${selectClass}`}
                    >
                      <option value="english">English</option>
                      <option value="roman_urdu">Roman Urdu</option>
                    </select>
                  </label>
                  <label className="text-sm font-semibold">
                    Focus topic (optional)
                    <input
                      value={diagramTopic}
                      onChange={(e) => setDiagramTopic(e.target.value)}
                      placeholder="Leave blank for whole doc"
                      className={`mt-1 ${selectClass}`}
                    />
                  </label>
                  <div className="flex items-end">
                    <button
                      disabled={generatingDiagram}
                      className="w-full rounded-xl bg-brand px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-dark disabled:opacity-50"
                    >
                      {generatingDiagram ? 'Drawing...' : '✨ Generate Visual'}
                    </button>
                  </div>
                </div>
                <p className="mt-3 text-xs text-muted">
                  Breaks topics into visual branches with examples, memory hooks, downloadable SVG, and quick attention checks.
                </p>
              </form>

              {diagrams.length === 0 && (
                <div className="mt-6 rounded-2xl border border-line bg-card p-10 text-center text-muted">
                  No visual diagrams saved for this {isVideo ? 'video' : 'document'} yet. Generate your first mind map or flowchart above!
                </div>
              )}

              <div className="mt-6 space-y-6">
                {diagrams.map((d, idx) => (
                  <VisualCard
                    key={d.id}
                    diagram={d}
                    enableFocusNudge={idx === 0}
                    regenerating={regeneratingDiagramId === d.id}
                    onRegenerate={() => regenerateDiagram(d)}
                    onDelete={() => removeDiagram(d)}
                  />
                ))}
              </div>
            </>
          )}
        </>
      )}
    </AppShell>
  )
}
