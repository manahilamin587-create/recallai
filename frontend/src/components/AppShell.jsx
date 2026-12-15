import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext.jsx'
import {
  VOICE_COMMANDS_HINT,
  getSpeechRecognition,
  isSpeechRecognitionSupported,
  matchNavCommand,
  speechErrorMessage,
} from '../lib/speech'

const NAV_GROUPS = [
  {
    label: 'Workspace',
    items: [
      { to: '/dashboard', icon: '📊', label: 'Dashboard' },
      { to: '/library', icon: '📚', label: 'Library' },
      { to: '/chat', icon: '💬', label: 'Ask AI' },
    ],
  },
  {
    label: 'Exam Prep',
    items: [
      { to: '/papers', icon: '📝', label: 'Past Papers' },
      { to: '/visuals', icon: '🧠', label: 'Visual Studio' },
      { to: '/quizzes', icon: '✅', label: 'Quizzes' },
      { to: '/flashcards', icon: '🗂️', label: 'Flashcards' },
    ],
  },
  {
    label: 'Account',
    items: [{ to: '/plans', icon: '⭐', label: 'Plans & Usage' }],
  },
]

const PAGE_TITLES = {
  '/dashboard': 'Dashboard',
  '/library': 'Study Library',
  '/chat': 'Ask AI Tutor',
  '/papers': 'Past Papers Analyzer',
  '/visuals': 'Visual Learning Studio',
  '/quizzes': 'Practice Quizzes',
  '/flashcards': 'Flashcards',
  '/plans': 'Plans & Usage',
}

function resolvePageTitle(pathname) {
  if (PAGE_TITLES[pathname]) return PAGE_TITLES[pathname]
  if (pathname.startsWith('/documents/')) return 'Document Viewer'
  if (pathname.startsWith('/quizzes/')) return 'Take Quiz'
  if (pathname.startsWith('/flashcards/')) return 'Flashcard Study'
  return 'RecallAI'
}

const navItemClass = ({ isActive }) =>
  `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition ${
    isActive
      ? 'bg-white text-[#000047] shadow-sm'
      : 'text-blue-100/85 hover:bg-white/10 hover:text-white'
  }`

export default function AppShell({ children }) {
  const navigate = useNavigate()
  const location = useLocation()
  const { session } = useAuth()
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [listening, setListening] = useState(false)
  const [voiceFeedback, setVoiceFeedback] = useState(null)
  const recognitionRef = useRef(null)
  const clearTimerRef = useRef(null)
  const speechSupported = isSpeechRecognitionSupported()

  useEffect(() => {
    setMobileMenuOpen(false)
  }, [location.pathname])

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

  const email = session?.user?.email || ''
  const initial = (email[0] || 'S').toUpperCase()
  const pageTitle = resolvePageTitle(location.pathname)

  const sidebarContent = (
    <div className="flex h-full flex-col bg-gradient-to-b from-[#000047] via-[#000060] to-[#000075] text-white">
      <div className="flex items-center justify-between border-b border-white/10 px-5 py-5">
        <Link to="/dashboard" className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15 text-lg ring-1 ring-white/20">
            📚
          </span>
          <div>
            <span className="block text-lg font-extrabold tracking-tight text-white leading-none">
              Recall<span className="text-blue-200">AI</span>
            </span>
            <span className="mt-0.5 block text-[11px] font-medium text-blue-200/80">
              AI Study Companion
            </span>
          </div>
        </Link>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="rounded-lg p-1.5 text-blue-100 hover:bg-white/10 lg:hidden"
          aria-label="Close navigation"
        >
          ✕
        </button>
      </div>

      <nav className="flex-1 space-y-6 overflow-y-auto px-3.5 py-5">
        {NAV_GROUPS.map((group) => (
          <div key={group.label}>
            <p className="px-3.5 text-[11px] font-bold uppercase tracking-wider text-blue-200/60">
              {group.label}
            </p>
            <div className="mt-2 space-y-1">
              {group.items.map((item) => (
                <NavLink key={item.to} to={item.to} className={navItemClass}>
                  <span className="text-base">{item.icon}</span>
                  <span>{item.label}</span>
                </NavLink>
              ))}
            </div>
          </div>
        ))}
      </nav>

      <div className="border-t border-white/10 p-4">
        <div className="flex items-center gap-3 rounded-xl bg-white/10 px-3 py-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white text-xs font-extrabold text-[#000047]">
            {initial}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold text-white" title={email}>
              {email}
            </p>
            <p className="text-[10px] text-blue-200/80">Signed in</p>
          </div>
        </div>
        <button
          type="button"
          onClick={logout}
          className="mt-2.5 w-full rounded-xl border border-white/20 bg-white/5 px-3 py-2 text-xs font-semibold text-blue-100 transition hover:bg-white/15 hover:text-white"
        >
          Log out
        </button>
      </div>
    </div>
  )

  return (
    <div className="flex min-h-screen bg-page text-ink">
      {/* Desktop Sidebar */}
      <aside className="hidden w-64 shrink-0 lg:sticky lg:top-0 lg:block lg:h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-[#000047]/60 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative z-10 h-full w-64 shadow-2xl">{sidebarContent}</div>
        </div>
      )}

      {/* Main Content Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-line bg-white/95 backdrop-blur">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-3.5 sm:px-8">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="rounded-xl border border-line bg-page px-3 py-2 text-sm font-bold text-[#000047] hover:bg-brand-soft lg:hidden"
                aria-label="Open menu"
              >
                ☰
              </button>
              <div>
                <p className="text-sm font-extrabold text-[#000047] sm:text-base">{pageTitle}</p>
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              {speechSupported ? (
                <button
                  type="button"
                  onClick={listening ? stopVoiceNav : startVoiceNav}
                  title="Voice navigation commands (speech is processed by your browser)"
                  className={`rounded-xl border px-3.5 py-2 text-xs font-semibold transition sm:text-sm ${
                    listening
                      ? 'border-red-300 bg-red-50 text-red-700 hover:bg-red-100'
                      : 'border-line bg-page text-ink hover:border-brand hover:bg-brand-soft hover:text-brand'
                  }`}
                >
                  {listening ? '⏹ Stop' : '🎤 Voice'}
                </button>
              ) : (
                <span className="hidden text-xs text-muted md:inline" title="Use Chrome for voice commands">
                  Voice: Chrome recommended
                </span>
              )}
              <Link
                to="/chat?general=1"
                className="hidden rounded-xl bg-brand px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-brand-dark sm:inline-flex sm:items-center sm:gap-1.5 sm:text-sm"
              >
                ✨ Ask AI
              </Link>
            </div>
          </div>

          {voiceFeedback && (
            <div className="border-t border-line bg-brand-soft/70">
              <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-2 text-xs sm:px-8">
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
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-5 py-8 sm:px-8">{children}</main>
      </div>
    </div>
  )
}
