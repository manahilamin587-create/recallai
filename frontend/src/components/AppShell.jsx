import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext.jsx'
import {
  VOICE_COMMANDS_HINT,
  getSpeechRecognition,
  isSpeechRecognitionSupported,
  matchNavCommand,
  speechErrorMessage,
} from '../lib/speech'

const linkClass = ({ isActive }) =>
  `rounded-xl px-4 py-2 text-sm font-semibold ${
    isActive ? 'bg-brand-soft text-brand' : 'text-muted hover:bg-brand-soft'
  }`

export default function AppShell({ children }) {
  const navigate = useNavigate()
  const { session } = useAuth()
  const [listening, setListening] = useState(false)
  const [voiceFeedback, setVoiceFeedback] = useState(null) // { kind: 'info'|'success'|'warn', text: string }
  const recognitionRef = useRef(null)
  const clearTimerRef = useRef(null)
  const speechSupported = isSpeechRecognitionSupported()

  useEffect(() => {
    return () => {
      recognitionRef.current?.abort?.()
      if (clearTimerRef.current) clearTimeout(clearTimerRef.current)
    }
  }, [])

  function stopVoiceNav() {
    recognitionRef.current?.stop?.()
  }

  function startVoiceNav() {
    const Recognition = getSpeechRecognition()
    if (!Recognition) return
    if (clearTimerRef.current) clearTimeout(clearTimerRef.current)

    const recognition = new Recognition()
    recognition.lang = 'en-US'
    recognition.interimResults = false
    recognition.continuous = false
    recognitionRef.current = recognition

    let gotResult = false

    recognition.onstart = () => {
      setListening(true)
      setVoiceFeedback({
        kind: 'info',
        text: `Listening... Say: ${VOICE_COMMANDS_HINT}. (Speech is processed by your browser.)`,
      })
    }

    recognition.onresult = (event) => {
      gotResult = true
      const heard = event.results?.[0]?.[0]?.transcript?.trim() || ''
      const matched = matchNavCommand(heard)
      if (matched) {
        setVoiceFeedback({
          kind: 'success',
          text: `Heard "${heard}" — opening ${matched.label}.`,
        })
        navigate(matched.path)
        clearTimerRef.current = setTimeout(() => setVoiceFeedback(null), 3000)
      } else {
        setVoiceFeedback({
          kind: 'warn',
          text: `Heard "${heard || 'nothing'}" — command not recognized. Try: ${VOICE_COMMANDS_HINT}.`,
        })
      }
    }

    recognition.onerror = (event) => {
      const msg = speechErrorMessage(event.error)
      setVoiceFeedback(msg ? { kind: 'warn', text: msg } : null)
      setListening(false)
    }

    recognition.onend = () => {
      setListening(false)
      recognitionRef.current = null
      if (!gotResult) {
        setVoiceFeedback((cur) => (cur?.kind === 'info' ? null : cur))
      }
    }

    try {
      recognition.start()
    } catch {
      setListening(false)
      setVoiceFeedback({ kind: 'warn', text: 'Could not start voice navigation. Please try again.' })
    }
  }

  async function logout() {
    await supabase.auth.signOut()
    navigate('/')
  }

  return (
    <div className="min-h-screen bg-page">
      <nav className="border-b border-line bg-card">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-6">
            <Link to="/dashboard" className="text-xl font-extrabold">
              📚 Recall<span className="text-brand">AI</span>
            </Link>
            <div className="hidden gap-1 md:flex">
              <NavLink to="/dashboard" className={linkClass}>Dashboard</NavLink>
              <NavLink to="/library" className={linkClass}>Library</NavLink>
              <NavLink to="/chat" className={linkClass}>Ask AI</NavLink>
              <NavLink to="/quizzes" className={linkClass}>Quizzes</NavLink>
              <NavLink to="/flashcards" className={linkClass}>Flashcards</NavLink>
              <NavLink to="/papers" className={linkClass}>Past Papers</NavLink>
              <NavLink to="/visuals" className={linkClass}>Visuals</NavLink>
              <NavLink to="/plans" className={linkClass}>Plans</NavLink>
            </div>
          </div>
          <div className="flex items-center gap-3">
            {speechSupported ? (
              <button
                type="button"
                onClick={listening ? stopVoiceNav : startVoiceNav}
                title="Voice navigation commands (speech is processed by your browser)"
                className={`rounded-xl border px-3 py-2 text-sm font-semibold transition ${
                  listening
                    ? 'border-red-300 bg-red-50 text-red-700 hover:bg-red-100'
                    : 'border-line bg-card text-ink hover:bg-brand-soft'
                }`}
              >
                {listening ? '⏹ Stop' : '🎤 Voice'}
              </button>
            ) : (
              <span className="hidden text-xs text-muted lg:inline" title="Use Chrome for voice commands">
                Voice: Chrome recommended
              </span>
            )}
            <span className="hidden text-sm text-muted md:inline">{session?.user.email}</span>
            <button onClick={logout} className="rounded-xl border border-line px-4 py-2 text-sm font-semibold hover:bg-brand-soft">
              Log out
            </button>
          </div>
        </div>
        {voiceFeedback && (
          <div className="border-t border-line bg-page">
            <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-6 py-2 text-xs">
              <span
                className={
                  voiceFeedback.kind === 'warn'
                    ? 'font-medium text-amber-900'
                    : voiceFeedback.kind === 'success'
                      ? 'font-semibold text-brand'
                      : 'text-ink'
                }
              >
                {voiceFeedback.text}
              </span>
              <button
                type="button"
                onClick={() => {
                  if (listening) stopVoiceNav()
                  setVoiceFeedback(null)
                }}
                className="font-semibold text-muted hover:text-ink"
                aria-label="Dismiss voice banner"
              >
                ×
              </button>
            </div>
          </div>
        )}
      </nav>
      <main className="mx-auto max-w-6xl px-6 py-10">{children}</main>
    </div>
  )
}
