import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import AppShell from '../components/AppShell.jsx'
import SafeMarkdown from '../components/SafeMarkdown.jsx'
import { useVoice } from '../context/VoiceContext.jsx'
import { api } from '../lib/api'
import {
  getSortedVoices,
  hasUrduCapableVoice,
  isSpeechSynthesisSupported,
  speakText,
  stopSpeaking,
} from '../lib/speech'

const STYLES = [
  ['example', 'Example-based'],
  ['beginner', 'Beginner-friendly'],
  ['exam', 'Exam-oriented'],
  ['detailed', 'Detailed'],
  ['simple', 'Simple'],
]

const TUTOR_HISTORY_KEY = 'recallai_tutor_history_v1'

function loadTutorHistory() {
  try {
    const raw = localStorage.getItem(TUTOR_HISTORY_KEY)
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function saveTutorHistory(items) {
  try {
    localStorage.setItem(TUTOR_HISTORY_KEY, JSON.stringify(items.slice(0, 12)))
  } catch {
    // Ignore storage quota issues
  }
}

export default function GeneralTutor() {
  const [searchParams] = useSearchParams()
  const initialTopic = searchParams.get('topic') || ''
  const voice = useVoice()

  const [style, setStyle] = useState('example')
  const [language, setLanguage] = useState('english')
  const [messages, setMessages] = useState([])
  const [history, setHistory] = useState(() => loadTutorHistory())
  const [question, setQuestion] = useState(
    initialTopic ? `Explain "${initialTopic}" clearly with concrete real-world examples.` : ''
  )
  const [loading, setLoading] = useState(false)
  const [usage, setUsage] = useState(null)
  const [error, setError] = useState('')
  const [autoRead, setAutoRead] = useState(false)
  const [voices, setVoices] = useState([])
  const [selectedVoiceURI, setSelectedVoiceURI] = useState('')
  const [speakingIndex, setSpeakingIndex] = useState(null)

  const inputRef = useRef(null)
  const bottomRef = useRef(null)
  const questionRef = useRef(question)
  const styleRef = useRef(style)
  const languageRef = useRef(language)
  const autoReadRef = useRef(autoRead)
  const selectedVoiceRef = useRef(selectedVoiceURI)
  const loadingRef = useRef(false)
  const limitReachedRef = useRef(false)

  const speechSynthSupported = isSpeechSynthesisSupported()

  useEffect(() => {
    api.usage().then(setUsage).catch(() => {})
  }, [])

  useEffect(() => {
    questionRef.current = question
  }, [question])

  useEffect(() => {
    styleRef.current = style
  }, [style])

  useEffect(() => {
    languageRef.current = language
  }, [language])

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
      stopSpeaking()
    }
  }, [speechSynthSupported])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages, loading])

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
      language: msgLang || languageRef.current,
      preferredVoiceURI: selectedVoiceRef.current,
      onEnd: () => setSpeakingIndex((cur) => (cur === index ? null : cur)),
      onError: () => setSpeakingIndex((cur) => (cur === index ? null : cur)),
    })
    if (!started) setSpeakingIndex(null)
  }

  async function sendQuestion(rawText) {
    const text = String(rawText || '').trim()
    if (!text || loadingRef.current || limitReachedRef.current) return
    setError('')
    stopSpeaking()
    setSpeakingIndex(null)
    setMessages((m) => [...m, { role: 'user', text }])
    setQuestion('')
    setLoading(true)
    loadingRef.current = true

    const usedStyle = styleRef.current
    const usedLang = languageRef.current
    try {
      const result = await api.chat({
        question: text,
        document_ids: [],
        style: usedStyle,
        language: usedLang,
        general_ai: true,
      })
      let assistantIdx = -1
      setMessages((m) => {
        assistantIdx = m.length
        return [
          ...m,
          { role: 'assistant', text: result.answer, style: usedStyle, language: usedLang },
        ]
      })
      setHistory((prev) => {
        const entry = {
          id: `${Date.now()}`,
          question: text,
          answer: result.answer,
          style: usedStyle,
          language: usedLang,
          created_at: new Date().toISOString(),
        }
        const next = [entry, ...prev.filter((x) => x.question.toLowerCase() !== text.toLowerCase())].slice(0, 12)
        saveTutorHistory(next)
        return next
      })
      setUsage((u) => ({ ...u, ai_used: result.ai_used, ai_limit: result.ai_limit }))
      if (autoReadRef.current && speechSynthSupported && result.answer) {
        setTimeout(() => handleSpeak(assistantIdx, result.answer, usedStyle, usedLang), 0)
      }
    } catch (err) {
      setError(err.message)
    }
    setLoading(false)
    loadingRef.current = false
  }

  // Register this page's input box with Hands-Free Voice Control ("start typing" -> "send")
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

  function handleSubmit(e) {
    e.preventDefault()
    sendQuestion(question)
  }

  const limitReached = Boolean(usage && usage.ai_used >= usage.ai_limit)
  limitReachedRef.current = limitReached

  return (
    <AppShell>
      <div className="grid gap-6 md:grid-cols-[18rem_1fr]">
        {/* Left Controls */}
        <aside className="space-y-5">
          <div className="rounded-2xl border border-line bg-gradient-to-br from-[#000047] to-[#000075] p-5 text-white">
            <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-bold">
              ✨ General Knowledge Mode
            </span>
            <h2 className="mt-2.5 text-base font-extrabold">General AI Tutor</h2>
            <p className="mt-1.5 text-xs leading-relaxed text-blue-100/85">
              Learn any concept, algorithm, theorem, or exam topic with concrete examples — no document upload required.
            </p>
            <Link
              to="/chat"
              className="mt-4 block rounded-xl border border-white/25 bg-white/10 px-3 py-2 text-center text-xs font-semibold text-white hover:bg-white/20"
            >
              📄 Need exact page citations? Ask From Sources →
            </Link>
          </div>

          <div className="rounded-2xl border border-line bg-card p-5">
            <h2 className="font-bold text-[#000047]">Answer language</h2>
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

            <h2 className="mt-4 font-bold text-[#000047]">Teaching style</h2>
            <select
              value={style}
              onChange={(e) => setStyle(e.target.value)}
              className="mt-2 w-full rounded-xl border border-line bg-white px-3 py-2 text-sm outline-none focus:border-brand"
            >
              {STYLES.map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => {
                stopSpeaking()
                setSpeakingIndex(null)
                setMessages([])
                setError('')
              }}
              className="mt-4 w-full rounded-xl border border-line bg-page px-3 py-2 text-xs font-semibold text-ink hover:bg-brand-soft"
            >
              + New Tutor Session
            </button>
          </div>

          {history.length > 0 && (
            <div className="rounded-2xl border border-line bg-card p-5">
              <h2 className="font-bold text-[#000047]">Tutor history</h2>
              <div className="mt-3 max-h-56 space-y-1.5 overflow-y-auto">
                {history.map((h) => (
                  <div key={h.id} className="flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs hover:bg-page">
                    <button
                      type="button"
                      onClick={() => {
                        stopSpeaking()
                        setSpeakingIndex(null)
                        setLanguage(h.language || 'english')
                        setStyle(h.style || 'example')
                        setMessages([
                          { role: 'user', text: h.question },
                          { role: 'assistant', text: h.answer, style: h.style, language: h.language },
                        ])
                      }}
                      className="flex-1 truncate text-left font-medium text-ink"
                      title={h.question}
                    >
                      {h.question}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setHistory((prev) => {
                          const next = prev.filter((x) => x.id !== h.id)
                          saveTutorHistory(next)
                          return next
                        })
                      }}
                      className="px-1 text-muted hover:text-red-700"
                      title="Remove from history"
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {usage && usage.ai_limit && (
            <div className="rounded-2xl border border-line bg-card p-5">
              <div className="flex justify-between text-sm font-semibold">
                <span>AI requests this month</span>
                <span>
                  {usage.ai_used} / {usage.ai_limit}
                </span>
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

        {/* Main Tutor Chat */}
        <section className="flex min-h-[34rem] flex-col rounded-3xl border border-line bg-card shadow-xs">
          <div className="border-b border-line px-6 py-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h1 className="text-lg font-extrabold text-[#000047]">✨ General AI Tutor</h1>
              <p className="text-xs text-muted">
                Explains with general subject knowledge &amp; real-world examples — verify key syllabus details.
              </p>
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

          <div className="flex-1 space-y-4 overflow-y-auto p-6">
            {messages.length === 0 && (
              <div className="py-12 text-center">
                <div className="text-4xl">✨</div>
                <p className="mt-3 text-base font-extrabold text-[#000047]">
                  Ask anything — understand with clear examples
                </p>
                <p className="mt-1 text-sm text-muted">
                  Type any concept, algorithm, theorem, or exam question below — or open a past topic from Tutor history on the left.
                </p>
              </div>
            )}

            {messages.map((m, i) =>
              m.role === 'user' ? (
                <div key={i} className="flex justify-end">
                  <div
                    dir="auto"
                    className="max-w-[80%] rounded-2xl rounded-br-md bg-brand px-4 py-3 text-sm text-white"
                  >
                    {m.text}
                  </div>
                </div>
              ) : (
                <div key={i} className="flex justify-start">
                  <div className="max-w-[90%] rounded-2xl rounded-bl-md border border-line bg-brand-soft/60 px-5 py-4 text-sm">
                    <span className="inline-block rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-brand">
                      ✨ General AI with examples ·{' '}
                      {m.language === 'roman_urdu' ? 'Roman Urdu' : 'English'}
                    </span>
                    <div dir="auto" className="md mt-2 text-sm text-ink">
                      <SafeMarkdown>{m.text}</SafeMarkdown>
                    </div>
                    {speechSynthSupported && (
                      <div className="mt-3 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleSpeak(i, m.text, m.style, m.language)}
                          className="rounded-lg border border-line bg-white px-2.5 py-1 text-xs font-semibold text-ink hover:bg-page"
                        >
                          {speakingIndex === i ? '⏹ Stop reading' : '🔊 Read aloud'}
                        </button>
                        <Link
                          to={`/visuals?topic=${encodeURIComponent(messages[i - 1]?.text?.slice(0, 80) || '')}&tab=video&auto=1`}
                          className="rounded-lg border border-brand bg-white px-2.5 py-1 text-xs font-semibold text-brand hover:bg-brand hover:text-white"
                        >
                          🎬 Watch as Mini-Video
                        </Link>
                      </div>
                    )}
                  </div>
                </div>
              )
            )}

            {loading && <p className="text-sm text-muted">Thinking with examples...</p>}
            <div ref={bottomRef} />
          </div>

          {error && <p className="mx-6 mb-3 rounded-xl bg-red-50 p-3 text-sm text-red-700">{error}</p>}
          {limitReached && (
            <p className="mx-6 mb-3 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
              You have used all your AI requests for this month.
            </p>
          )}

          <div className="border-t border-line p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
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
              {language === 'roman_urdu' && (
                <span className="text-xs font-medium text-brand">
                  Roman Urdu reads aloud in Hindi/Urdu pronunciation
                </span>
              )}
            </div>

            <form onSubmit={handleSubmit} className="flex flex-wrap gap-2 sm:flex-nowrap sm:gap-3">
              <input
                ref={inputRef}
                dir="auto"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder={
                  voice?.enabled && voice?.mode === 'dictation'
                    ? 'Listening & typing... say "send" when done'
                    : 'Ask any exam concept, algorithm, or theorem...'
                }
                className="min-w-0 flex-1 rounded-xl border border-line bg-white px-4 py-3 text-sm outline-none placeholder:text-muted focus:border-brand"
              />
              {voice?.supported && (
                <button
                  type="button"
                  onClick={() => voice.setDictationMode(!(voice.enabled && voice.mode === 'dictation'))}
                  title="Dictate question by voice"
                  className={`rounded-xl border px-4 py-3 text-sm font-semibold transition ${
                    voice.enabled && voice.mode === 'dictation'
                      ? 'border-red-300 bg-red-50 text-red-700'
                      : 'border-line bg-white text-ink hover:bg-brand-soft'
                  }`}
                >
                  {voice.enabled && voice.mode === 'dictation' ? '⏹ Stop typing' : '🎤'}
                </button>
              )}
              <button
                disabled={loading || limitReached || !question.trim()}
                className="rounded-xl bg-brand px-6 py-3 text-sm font-semibold text-white hover:bg-brand-dark disabled:opacity-50"
              >
                Ask Tutor
              </button>
            </form>

            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted">
              {voice?.supported && (
                <label className="flex items-center gap-1.5">
                  <span>Mic language:</span>
                  <select
                    value={voice.voiceLang}
                    onChange={(e) => voice.setVoiceLang(e.target.value)}
                    className="rounded-lg border border-line bg-white px-2 py-1 text-xs text-ink outline-none focus:border-brand"
                  >
                    <option value="en-US">English (en-US)</option>
                    <option value="ur-PK">Urdu (ur-PK)</option>
                  </select>
                </label>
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
            {speechSynthSupported &&
              voices.length > 0 &&
              language === 'roman_urdu' &&
              !hasUrduCapableVoice(voices) && (
                <p className="mt-1.5 text-[11px] text-amber-800">
                  Tip: Open RecallAI in Microsoft Edge (built-in Urdu Pakistan voices) or Chrome with Google हिन्दी for the clearest Hindi/Urdu pronunciation.
                </p>
              )}
          </div>
        </section>
      </div>
    </AppShell>
  )
}
