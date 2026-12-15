import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import AppShell from '../components/AppShell.jsx'
import { api } from '../lib/api'

const STYLES = [
  ['beginner', 'Beginner-friendly'],
  ['simple', 'Simple English'],
  ['detailed', 'Detailed'],
  ['example', 'Example-based'],
  ['exam', 'Exam-oriented'],
  ['urdu', 'Urdu'],
  ['roman_urdu', 'Roman Urdu'],
]

function pageText(source) {
  if (source.source_type === 'youtube') {
    return source.page_start === source.page_end
      ? `min. ${source.page_start}`
      : `min. ${source.page_start}–${source.page_end}`
  }
  return source.page_start === source.page_end
    ? `p. ${source.page_start}`
    : `pp. ${source.page_start}–${source.page_end}`
}

function watchAtUrl(source) {
  if (source.source_type !== 'youtube' || !source.source_url) return null
  const seconds =
    typeof source.start_seconds === 'number'
      ? source.start_seconds
      : Math.max(0, (source.page_start - 1) * 60)
  const sep = source.source_url.includes('?') ? '&' : '?'
  return `${source.source_url}${sep}t=${seconds}s`
}

// Show **bold** text from the AI as bold
function renderText(text) {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith('**') && part.endsWith('**') ? <strong key={i}>{part.slice(2, -2)}</strong> : part
  )
}

export default function Chat() {
  const [searchParams] = useSearchParams()
  const [documents, setDocuments] = useState([])
  const [selected, setSelected] = useState([])
  const [style, setStyle] = useState('beginner')
  const [messages, setMessages] = useState([])
  const [conversations, setConversations] = useState([])
  const [conversationId, setConversationId] = useState(null)
  const [question, setQuestion] = useState('')
  const [loading, setLoading] = useState(false)
  const [usage, setUsage] = useState(null)
  const [error, setError] = useState('')
  const bottomRef = useRef(null)

  function loadHistory() {
    api.listConversations().then((r) => setConversations(r.conversations)).catch(() => {})
  }

  useEffect(() => {
    api
      .listDocuments()
      .then((data) => {
        const ready = data.documents.filter((d) => d.status === 'ready')
        setDocuments(ready)
        const fromLink = searchParams.get('doc')
        setSelected(
          fromLink && ready.some((d) => d.id === fromLink) ? [fromLink] : ready.map((d) => d.id)
        )
      })
      .catch((e) => setError(e.message))
    api.usage().then(setUsage).catch(() => {})
    loadHistory()
  }, [])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, loading])

  function toggle(id) {
    setSelected((current) =>
      current.includes(id) ? current.filter((x) => x !== id) : [...current, id]
    )
  }

  function newChat() {
    setConversationId(null)
    setMessages([])
    setError('')
  }

  async function openConversation(id) {
    setError('')
    try {
      const result = await api.getConversation(id)
      setConversationId(id)
      setMessages(
        result.messages.map((m) =>
          m.role === 'user'
            ? { role: 'user', text: m.content }
            : { role: 'assistant', text: m.content, found: m.found, sources: m.sources || [] }
        )
      )
      if (result.conversation.style) setStyle(result.conversation.style)
    } catch (err) {
      setError(err.message)
    }
  }

  async function removeConversation(c) {
    if (!window.confirm(`Delete the chat "${c.title}"?`)) return
    try {
      await api.deleteConversation(c.id)
      if (c.id === conversationId) newChat()
      loadHistory()
    } catch (err) {
      setError(err.message)
    }
  }

  async function send(e) {
    e.preventDefault()
    const text = question.trim()
    if (!text || loading) return
    setError('')
    setMessages((m) => [...m, { role: 'user', text }])
    setQuestion('')
    setLoading(true)
    try {
      const result = await api.chat({
        question: text,
        document_ids: selected,
        style,
        conversation_id: conversationId,
      })
      setMessages((m) => [
        ...m,
        { role: 'assistant', text: result.answer, found: result.found, sources: result.sources },
      ])
      setUsage((u) => ({ ...u, ai_used: result.ai_used, ai_limit: result.ai_limit }))
      if (result.conversation_id) {
        setConversationId(result.conversation_id)
        loadHistory()
      }
    } catch (err) {
      setError(err.message)
    }
    setLoading(false)
  }

  const limitReached = usage && usage.ai_used >= usage.ai_limit

  return (
    <AppShell>
      <div className="grid gap-6 md:grid-cols-[18rem_1fr]">
        <aside className="space-y-5">
          <div className="rounded-2xl border border-line bg-card p-5">
            <div className="flex items-center justify-between">
              <h2 className="font-bold">Chat history</h2>
              <button
                onClick={newChat}
                className="rounded-lg bg-brand px-3 py-1 text-xs font-semibold text-white hover:bg-brand-dark"
              >
                + New chat
              </button>
            </div>
            {conversations.length === 0 && (
              <p className="mt-3 text-sm text-muted">Your saved chats will appear here.</p>
            )}
            <div className="mt-3 max-h-56 space-y-1 overflow-y-auto">
              {conversations.map((c) => (
                <div
                  key={c.id}
                  className={`flex items-center gap-1 rounded-lg px-2 py-1.5 text-sm ${
                    c.id === conversationId ? 'bg-brand-soft font-semibold text-brand' : 'hover:bg-page'
                  }`}
                >
                  <button onClick={() => openConversation(c.id)} className="flex-1 truncate text-left">
                    {c.title}
                  </button>
                  <button
                    onClick={() => removeConversation(c)}
                    title="Delete chat"
                    className="px-1 text-muted hover:text-red-700"
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-line bg-card p-5">
            <h2 className="font-bold">Documents</h2>
            <p className="mt-1 text-xs text-muted">Answers come only from the ones you tick.</p>
            {documents.length === 0 && (
              <p className="mt-3 text-sm text-muted">
                No ready documents yet.{' '}
                <Link to="/library" className="font-semibold text-brand hover:underline">Upload one</Link>.
              </p>
            )}
            <div className="mt-3 space-y-2">
              {documents.map((d) => (
                <label key={d.id} className="flex cursor-pointer items-start gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={selected.includes(d.id)}
                    onChange={() => toggle(d.id)}
                    className="mt-1"
                  />
                  <span className="break-words">
                    {d.source_type === 'youtube' ? '▶️ ' : ''}{d.title}
                  </span>
                </label>
              ))}
            </div>
          </div>

          <div className="rounded-2xl border border-line bg-card p-5">
            <h2 className="font-bold">Explanation style</h2>
            <select
              value={style}
              onChange={(e) => setStyle(e.target.value)}
              className="mt-3 w-full rounded-xl border border-line bg-white px-3 py-2 text-sm outline-none focus:border-brand"
            >
              {STYLES.map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </div>

          {usage && usage.ai_limit && (
            <div className="rounded-2xl border border-line bg-card p-5">
              <div className="flex justify-between text-sm font-semibold">
                <span>AI requests this month</span>
                <span>{usage.ai_used} / {usage.ai_limit}</span>
              </div>
              <div className="mt-2 h-2 rounded-full bg-line">
                <div
                  className="h-2 rounded-full bg-brand"
                  style={{ width: `${Math.min(100, (usage.ai_used / usage.ai_limit) * 100)}%` }}
                />
              </div>
            </div>
          )}
        </aside>

        <section className="flex min-h-[32rem] flex-col rounded-3xl border border-line bg-card">
          <div className="flex-1 space-y-4 overflow-y-auto p-6">
            {messages.length === 0 && (
              <div className="py-16 text-center text-muted">
                <div className="text-4xl">💬</div>
                <p className="mt-3 font-semibold text-ink">Ask a question about your documents</p>
                <p className="mt-1 text-sm">
                  Answers include page references. If the answer is not in your material, RecallAI will say so.
                </p>
              </div>
            )}

            {messages.map((m, i) =>
              m.role === 'user' ? (
                <div key={i} className="flex justify-end">
                  <div dir="auto" className="max-w-[80%] rounded-2xl rounded-br-md bg-brand px-4 py-3 text-sm text-white">
                    {m.text}
                  </div>
                </div>
              ) : (
                <div key={i} className="flex justify-start">
                  <div
                    className={`max-w-[85%] rounded-2xl rounded-bl-md px-4 py-3 text-sm ${
                      m.found ? 'bg-brand-soft' : 'bg-amber-50 text-amber-900'
                    }`}
                  >
                    <p dir="auto" className="whitespace-pre-wrap leading-relaxed">{renderText(m.text)}</p>
                    {m.sources?.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-2">
                        {m.sources.map((s, j) => {
                          const watchUrl = watchAtUrl(s)
                          return (
                            <span key={j} className="inline-flex flex-wrap items-center gap-1">
                              <Link
                                to={`/documents/${s.document_id}?page=${s.page_start}`}
                                title={s.snippet}
                                className="rounded-full border border-line bg-white px-3 py-1 text-xs font-semibold text-brand hover:bg-brand-soft"
                              >
                                {s.source_type === 'youtube' ? '▶️' : '📄'} {s.title} · {pageText(s)}
                              </Link>
                              {watchUrl && (
                                <a
                                  href={watchUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="rounded-full border border-line bg-white px-3 py-1 text-xs font-semibold text-ink hover:bg-brand-soft hover:text-brand"
                                >
                                  Watch at this time ▶
                                </a>
                              )}
                            </span>
                          )
                        })}
                      </div>
                    )}
                  </div>
                </div>
              )
            )}
            {loading && <p className="text-sm text-muted">Thinking...</p>}
            <div ref={bottomRef} />
          </div>

          {error && <p className="mx-6 mb-3 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
          {limitReached && (
            <p className="mx-6 mb-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
              You have used all your AI requests for this month.
            </p>
          )}

          <form onSubmit={send} className="flex gap-3 border-t border-line p-4">
            <input
              dir="auto"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder={selected.length === 0 ? 'Tick at least one document first' : 'Ask a question...'}
              className="flex-1 rounded-xl border border-line bg-white px-4 py-3 text-sm outline-none placeholder:text-muted focus:border-brand"
            />
            <button
              disabled={loading || selected.length === 0 || limitReached}
              className="rounded-xl bg-brand px-6 py-3 text-sm font-semibold text-white hover:bg-brand-dark disabled:opacity-50"
            >
              Ask
            </button>
          </form>
        </section>
      </div>
    </AppShell>
  )
}
