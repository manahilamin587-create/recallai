import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import AppShell from '../components/AppShell.jsx'
import { useVoice } from '../context/VoiceContext.jsx'
import { api } from '../lib/api'
import { safeExternalUrl } from '../lib/safeUrl'
import {
  getSortedVoices,
  getSpeechRecognition,
  hasUrduCapableVoice,
  isSpeechRecognitionSupported,
  isSpeechSynthesisSupported,
  speakText,
  speechErrorMessage,
  stopSpeaking,
} from '../lib/speech'

const STYLES = [
  ['beginner', 'Beginner-friendly'],
  ['simple', 'Simple'],
  ['detailed', 'Detailed'],
  ['example', 'Example-based'],
  ['exam', 'Exam-oriented'],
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
  const baseUrl = safeExternalUrl(source.source_url)
  if (!baseUrl) return null
  const seconds =
    typeof source.start_seconds === 'number'
      ? source.start_seconds
      : Math.max(0, (source.page_start - 1) * 60)
  const sep = baseUrl.includes('?') ? '&' : '?'
  return `${baseUrl}${sep}t=${seconds}s`
}

// Show **bold** text from the AI as bold
function renderText(text) {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith('**') && part.endsWith('**') ? <strong key={i}>{part.slice(2, -2)}</strong> : part
  )
}

export default function Chat() {
  const [searchParams] = useSearchParams()
  const voice = useVoice()
  const [documents, setDocuments] = useState([])
  const [selected, setSelected] = useState([])
  const [style, setStyle] = useState('beginner')
  const [language, setLanguage] = useState('english')
  const [messages, setMessages] = useState([])
  const [conversations, setConversations] = useState([])
  const [conversationId, setConversationId] = useState(null)
  const [question, setQuestion] = useState('')
  const [loading, setLoading] = useState(false)
  const [usage, setUsage] = useState(null)
  const [error, setError] = useState('')
  const [speechLang, setSpeechLang] = useState('en-US')
  const [listening, setListening] = useState(false)
  const [autoSend, setAutoSend] = useState(false)
  const [autoRead, setAutoRead] = useState(false)
  const [voices, setVoices] = useState([])
  const [selectedVoiceURI, setSelectedVoiceURI] = useState('')
  const [speakingIndex, setSpeakingIndex] = useState(null)
  const [voiceError, setVoiceError] = useState('')

  const inputRef = useRef(null)
  const questionRef = useRef('')
  const bottomRef = useRef(null)
  const recognitionRef = useRef(null)
  const transcriptRef = useRef('')
  const autoSendRef = useRef(false)
  const autoReadRef = useRef(false)
  const selectedVoiceRef = useRef('')
  const selectedRef = useRef([])
  const styleRef = useRef('beginner')
  const languageRef = useRef('english')
  const conversationIdRef = useRef(null)
  const loadingRef = useRef(false)
  const limitReachedRef = useRef(false)

  const speechRecSupported = isSpeechRecognitionSupported()
  const speechSynthSupported = isSpeechSynthesisSupported()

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

  useEffect(() => {
    autoSendRef.current = autoSend
  }, [autoSend])

  useEffect(() => {
    autoReadRef.current = autoRead
  }, [autoRead])

  useEffect(() => {
    selectedVoiceRef.current = selectedVoiceURI
  }, [selectedVoiceURI])

  useEffect(() => {
    if (!speechSynthSupported) return
    const loadVoices = () => setVoices(getSortedVoices())
    loadVoices()
    window.speechSynthesis.addEventListener?.('voiceschanged', loadVoices)
    return () => {
      window.speechSynthesis.removeEventListener?.('voiceschanged', loadVoices)
    }
  }, [speechSynthSupported])

  useEffect(() => {
    selectedRef.current = selected
  }, [selected])

  useEffect(() => {
    styleRef.current = style
  }, [style])

  useEffect(() => {
    languageRef.current = language
  }, [language])

  useEffect(() => {
    questionRef.current = question
  }, [question])

  const registerDictationTarget = voice?.registerDictationTarget
  useEffect(() => {
    if (!registerDictationTarget) return
    return registerDictationTarget({
      getText: () => questionRef.current,
      setText: (val) => setQuestion(val),
      focusInput: () => inputRef.current?.focus(),
      submit: (val) => sendQuestion(val),
      setLanguage: (lang) => setLanguage(lang),
    })
  }, [registerDictationTarget])

  useEffect(() => {
    conversationIdRef.current = conversationId
  }, [conversationId])

  useEffect(() => {
    loadingRef.current = loading
  }, [loading])

  useEffect(() => {
    return () => {
      recognitionRef.current?.abort?.()
      stopSpeaking()
    }
  }, [])

  function toggle(id) {
    setSelected((current) =>
      current.includes(id) ? current.filter((x) => x !== id) : [...current, id]
    )
  }

  function newChat() {
    stopSpeaking()
    setSpeakingIndex(null)
    setConversationId(null)
    setMessages([])
    setError('')
  }

  async function openConversation(id) {
    stopSpeaking()
    setSpeakingIndex(null)
    setError('')
    try {
      const result = await api.getConversation(id)
      setConversationId(id)
      const isSavedRoman =
        result.conversation.style === 'roman_urdu' || result.conversation.style === 'urdu'
      const convLang = isSavedRoman ? 'roman_urdu' : 'english'
      const convStyle = isSavedRoman ? 'beginner' : result.conversation.style || 'beginner'
      setMessages(
        result.messages.map((m) =>
          m.role === 'user'
            ? { role: 'user', text: m.content }
            : {
                role: 'assistant',
                text: m.content,
                found: m.found,
                sources: m.sources || [],
                style: convStyle,
                language: convLang,
              }
        )
      )
      setLanguage(convLang)
      setStyle(convStyle)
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

  function handleSpeak(index, text, msgStyle = '', msgLang = '') {
    if (!speechSynthSupported) return
    if (speakingIndex === index) {
      stopSpeaking()
      setSpeakingIndex(null)
      return
    }
    setSpeakingIndex(index)
    const started = speakText(text, {
      style: msgStyle || styleRef.current,
      language: msgLang,
      preferredVoiceURI: selectedVoiceRef.current,
      onEnd: () => setSpeakingIndex((cur) => (cur === index ? null : cur)),
      onError: () => setSpeakingIndex((cur) => (cur === index ? null : cur)),
    })
    if (!started) setSpeakingIndex(null)
  }

  function stopListening() {
    recognitionRef.current?.stop?.()
  }

  function startListening() {
    const Recognition = getSpeechRecognition()
    if (!Recognition) return
    setVoiceError('')
    stopSpeaking()
    setSpeakingIndex(null)

    const recognition = new Recognition()
    recognition.lang = speechLang
    recognition.interimResults = true
    recognition.continuous = false
    transcriptRef.current = ''
    recognitionRef.current = recognition

    recognition.onstart = () => {
      setListening(true)
    }

    recognition.onresult = (event) => {
      const combined = Array.from(event.results)
        .map((r) => r[0]?.transcript || '')
        .join(' ')
        .replace(/\s+/g, ' ')
        .trim()
      transcriptRef.current = combined
      setQuestion(combined)
    }

    recognition.onerror = (event) => {
      const msg = speechErrorMessage(event.error)
      if (msg) setVoiceError(msg)
      setListening(false)
    }

    recognition.onend = () => {
      setListening(false)
      recognitionRef.current = null
      const spoken = transcriptRef.current.trim()
      if (
        autoSendRef.current &&
        spoken.length >= 3 &&
        selectedRef.current.length > 0 &&
        !loadingRef.current &&
        !limitReachedRef.current
      ) {
        sendQuestion(spoken)
      }
    }

    try {
      recognition.start()
    } catch {
      setListening(false)
      setVoiceError('Could not start the microphone. Please try again.')
    }
  }

  async function sendQuestion(rawText) {
    const text = rawText.trim()
    if (!text || loadingRef.current || selectedRef.current.length === 0 || limitReachedRef.current) return
    transcriptRef.current = ''
    setError('')
    setVoiceError('')
    stopSpeaking()
    setSpeakingIndex(null)
    setMessages((m) => [...m, { role: 'user', text }])
    setQuestion('')
    setLoading(true)
    loadingRef.current = true
    try {
      const usedStyle = styleRef.current
      const usedLanguage = languageRef.current
      const result = await api.chat({
        question: text,
        document_ids: selectedRef.current,
        style: usedStyle,
        language: usedLanguage,
        general_ai: false,
        conversation_id: conversationIdRef.current,
      })
      let assistantIdx = -1
      setMessages((m) => {
        assistantIdx = m.length
        return [
          ...m,
          {
            role: 'assistant',
            text: result.answer,
            found: result.found,
            sources: result.sources,
            style: usedStyle,
            language: usedLanguage,
          },
        ]
      })
      setUsage((u) => ({ ...u, ai_used: result.ai_used, ai_limit: result.ai_limit }))
      if (result.conversation_id) {
        setConversationId(result.conversation_id)
        loadHistory()
      }
      if (autoReadRef.current && speechSynthSupported && result.answer) {
        setTimeout(() => handleSpeak(assistantIdx, result.answer, usedStyle, usedLanguage), 0)
      }
    } catch (err) {
      setError(err.message)
    }
    setLoading(false)
    loadingRef.current = false
  }

  async function send(e) {
    e.preventDefault()
    if (listening) stopListening()
    await sendQuestion(question)
  }

  const limitReached = Boolean(usage && usage.ai_used >= usage.ai_limit)
  limitReachedRef.current = limitReached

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
            <h2 className="font-bold">Answer language</h2>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setLanguage('english')}
                className={`rounded-xl px-3 py-2 text-xs font-semibold transition ${
                  language === 'english'
                    ? 'bg-brand text-white'
                    : 'border border-line bg-white text-ink hover:bg-brand-soft'
                }`}
              >
                English
              </button>
              <button
                type="button"
                onClick={() => setLanguage('roman_urdu')}
                className={`rounded-xl px-3 py-2 text-xs font-semibold transition ${
                  language === 'roman_urdu'
                    ? 'bg-brand text-white'
                    : 'border border-line bg-white text-ink hover:bg-brand-soft'
                }`}
              >
                Roman Urdu
              </button>
            </div>

            <h2 className="mt-4 font-bold">Explanation style</h2>
            <select
              value={style}
              onChange={(e) => setStyle(e.target.value)}
              className="mt-2 w-full rounded-xl border border-line bg-white px-3 py-2 text-sm outline-none focus:border-brand"
            >
              {STYLES.map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>

            <div className="mt-4 rounded-xl border border-line bg-page p-3 text-xs">
              <p className="font-bold text-[#000047]">📄 Strictly from your sources</p>
              <p className="mt-1 text-muted">
                Every answer here uses your ticked documents and gives exact page / minute references.
              </p>
              <Link
                to="/tutor"
                className="mt-2 inline-block font-semibold text-brand hover:underline"
              >
                Want overall examples beyond notes? Open ✨ General AI Tutor →
              </Link>
            </div>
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
                    {m.generalAi && (
                      <p className="mb-2 inline-block rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-brand">
                        ✨ General AI with examples — verify with your syllabus
                      </p>
                    )}
                    <p dir="auto" className="whitespace-pre-wrap leading-relaxed">{renderText(m.text)}</p>
                    {speechSynthSupported && (
                      <div className="mt-2 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleSpeak(i, m.text, m.style, m.language)}
                          className="rounded-lg border border-line bg-white px-2.5 py-1 text-xs font-semibold text-ink hover:bg-page"
                        >
                          {speakingIndex === i ? '⏹ Stop reading' : '🔊 Read aloud'}
                        </button>
                      </div>
                    )}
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
          {voiceError && (
            <p className="mx-6 mb-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">{voiceError}</p>
          )}
          {limitReached && (
            <p className="mx-6 mb-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
              You have used all your AI requests for this month.
            </p>
          )}

          <div className="border-t border-line p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-xl bg-brand-soft px-3 py-1.5 text-xs font-bold text-brand">
                  📄 Grounded in Selected Sources (Exact Page Citations)
                </span>
                <div className="inline-flex items-center gap-1 rounded-xl border border-line bg-page p-1 text-xs font-semibold">
                  <span className="px-2 text-muted">Reply in:</span>
                  <button
                    type="button"
                    onClick={() => setLanguage('english')}
                    className={`rounded-lg px-3 py-1 transition ${
                      language === 'english' ? 'bg-brand text-white' : 'text-ink hover:bg-brand-soft'
                    }`}
                  >
                    English
                  </button>
                  <button
                    type="button"
                    onClick={() => setLanguage('roman_urdu')}
                    className={`rounded-lg px-3 py-1 transition ${
                      language === 'roman_urdu' ? 'bg-brand text-white' : 'text-ink hover:bg-brand-soft'
                    }`}
                  >
                    Roman Urdu
                  </button>
                </div>
              </div>
              {voice?.enabled && (
                <span className="inline-flex items-center gap-2 rounded-full bg-brand-soft px-3 py-1 text-xs font-bold text-brand">
                  <span className="relative flex h-2.5 w-2.5">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-500 opacity-75" />
                    <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-red-600" />
                  </span>
                  {voice.mode === 'dictation'
                    ? voice.speaking
                      ? 'Listening & typing... say "send" to ask'
                      : 'Voice typing ON... say "send" to ask'
                    : 'Say "start typing" to dictate'}
                </span>
              )}
            </div>

            <form onSubmit={send} className="flex flex-wrap gap-2 sm:flex-nowrap sm:gap-3">
              <input
                ref={inputRef}
                dir="auto"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder={
                  listening || (voice?.enabled && voice?.mode === 'dictation')
                    ? 'Listening & typing...'
                    : selected.length === 0
                      ? 'Tick at least one document on the left first'
                      : 'Ask a question from your selected documents...'
                }
                className="min-w-0 flex-1 rounded-xl border border-line bg-white px-4 py-3 text-sm outline-none placeholder:text-muted focus:border-brand"
              />
              {speechRecSupported && (
                <button
                  type="button"
                  onClick={() => {
                    if (voice?.enabled) {
                      voice.setDictationMode(voice.mode !== 'dictation')
                    } else if (listening) {
                      stopListening()
                    } else {
                      startListening()
                    }
                  }}
                  disabled={loading || selected.length === 0 || limitReached}
                  title={
                    listening || (voice?.enabled && voice?.mode === 'dictation')
                      ? 'Stop typing'
                      : 'Speak your question'
                  }
                  className={`rounded-xl border px-4 py-3 text-sm font-semibold transition disabled:opacity-50 ${
                    listening || (voice?.enabled && voice?.mode === 'dictation')
                      ? 'border-red-300 bg-red-50 text-red-700 hover:bg-red-100'
                      : 'border-line bg-white text-ink hover:bg-brand-soft'
                  }`}
                >
                  {listening || (voice?.enabled && voice?.mode === 'dictation') ? '⏹ Stop' : '🎤'}
                </button>
              )}
              <button
                disabled={loading || selected.length === 0 || limitReached}
                className="rounded-xl bg-brand px-6 py-3 text-sm font-semibold text-white hover:bg-brand-dark disabled:opacity-50"
              >
                Ask
              </button>
            </form>

            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted">
              {speechRecSupported ? (
                <>
                  {listening && (
                    <span className="font-semibold text-red-600">● Listening...</span>
                  )}
                  <label className="flex items-center gap-1.5">
                    <span>Voice language:</span>
                    <select
                      value={speechLang}
                      onChange={(e) => setSpeechLang(e.target.value)}
                      disabled={listening}
                      className="rounded-lg border border-line bg-white px-2 py-1 text-xs text-ink outline-none focus:border-brand"
                    >
                      <option value="en-US">English (en-US)</option>
                      <option value="ur-PK">Urdu (ur-PK)</option>
                    </select>
                  </label>
                  <label className="flex cursor-pointer items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={autoSend}
                      onChange={(e) => setAutoSend(e.target.checked)}
                    />
                    <span>Send automatically when I stop speaking</span>
                  </label>
                </>
              ) : (
                <span>Voice input is not supported in this browser (Chrome is recommended).</span>
              )}
              {speechSynthSupported && (
                <>
                  <label className="flex cursor-pointer items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={autoRead}
                      onChange={(e) => setAutoRead(e.target.checked)}
                    />
                    <span>Read answers aloud automatically</span>
                  </label>
                  {voices.length > 0 && (
                    <label className="flex items-center gap-1.5">
                      <span>Read voice:</span>
                      <select
                        value={selectedVoiceURI}
                        onChange={(e) => setSelectedVoiceURI(e.target.value)}
                        className="max-w-[14rem] rounded-lg border border-line bg-white px-2 py-1 text-xs text-ink outline-none focus:border-brand"
                      >
                        <option value="">Auto (Urdu / Hindi / English)</option>
                        {voices.map((v) => (
                          <option key={v.voiceURI} value={v.voiceURI}>
                            {v.name} ({v.lang})
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                </>
              )}
            </div>
            {speechSynthSupported && voices.length > 0 && language === 'roman_urdu' && !hasUrduCapableVoice(voices) && (
              <p className="mt-1.5 text-[11px] text-amber-800">
                Tip: Your browser does not have an Urdu/Hindi/South-Asian voice installed. For natural Urdu/Hindi pronunciation, open RecallAI in Microsoft Edge (built-in Urdu Pakistan voices) or Chrome with Google हिन्दी.
              </p>
            )}
            {speechRecSupported && (
              <p className="mt-1.5 text-[11px] text-muted">
                Speech is processed by your browser — audio is never recorded or uploaded.
              </p>
            )}
          </div>
        </section>
      </div>
    </AppShell>
  )
}
