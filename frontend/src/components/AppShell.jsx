import { useEffect, useState } from 'react'
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext.jsx'
import { COLOR_THEMES, useTheme } from '../context/ThemeContext.jsx'
import { useVoice } from '../context/VoiceContext.jsx'
import { clearClientSession } from '../security/clientSecurity'
import { BrandMark, NavIcon } from './NavIcons.jsx'

const NAV_GROUPS = [
  {
    label: 'Workspace',
    items: [
      { to: '/dashboard', label: 'Dashboard' },
      { to: '/library', label: 'Library' },
      { to: '/chat', label: 'Ask From Sources' },
      { to: '/tutor', label: 'General AI Tutor' },
    ],
  },
  {
    label: 'Exam Prep',
    items: [
      { to: '/papers', label: 'Past Papers' },
      { to: '/planner', label: 'Planner & Calendar' },
      { to: '/visuals', label: 'Visual Studio' },
      { to: '/quizzes', label: 'Quizzes' },
      { to: '/flashcards', label: 'Flashcards' },
    ],
  },
  {
    label: 'Career & Global',
    items: [{ to: '/opportunities', label: 'Opportunities & Prep' }],
  },
  {
    label: 'Account',
    items: [{ to: '/plans', label: 'Plans & Usage' }],
  },
]

const PAGE_TITLES = {
  '/dashboard': 'Dashboard',
  '/library': 'Study Library',
  '/chat': 'Ask From Sources',
  '/tutor': 'General AI Tutor',
  '/papers': 'Past Papers Analyzer',
  '/planner': 'Revision Planner & Calendar',
  '/opportunities': 'Global Opportunities & Career Prep',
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
  `flex items-center gap-3 rounded-xl px-3 py-2 text-[13px] font-semibold transition ${
    isActive
      ? 'bg-card text-brand-dark shadow-sm'
      : 'text-white/75 hover:bg-white/10 hover:text-white'
  }`

export default function AppShell({ children }) {
  const navigate = useNavigate()
  const location = useLocation()
  const { session } = useAuth()
  const theme = useTheme()
  const voice = useVoice()
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)

  useEffect(() => {
    setMobileMenuOpen(false)
  }, [location.pathname])

  async function logout() {
    voice?.stopVoice?.()
    await supabase.auth.signOut().catch(() => {})
    clearClientSession()
    navigate('/login', { replace: true })
  }

  const email = session?.user?.email || ''
  const displayName = theme?.prefs?.displayName?.trim() || email.split('@')[0] || 'Student'
  const initial = (displayName[0] || email[0] || 'S').toUpperCase()
  const pageTitle = resolvePageTitle(location.pathname)

  const sidebarContent = (
    <div
      className="flex h-full flex-col text-white"
      style={{ background: 'var(--season-sidebar)' }}
    >
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-4">
        <Link to="/dashboard" className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-white/15 text-white ring-1 ring-white/20">
            <BrandMark />
          </span>
          <div>
            <span className="block text-base font-extrabold leading-none tracking-tight text-white">
              Recall<span className="text-blue-200/85">AI</span>
            </span>
            <span className="mt-0.5 block text-[10px] font-medium text-white/60">
              AI Study Companion
            </span>
          </div>
        </Link>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="rounded-lg p-1.5 text-white/80 hover:bg-white/10 lg:hidden"
          aria-label="Close navigation"
        >
          ✕
        </button>
      </div>

      <nav className="flex-1 space-y-4 overflow-y-auto px-3 py-4">
        {NAV_GROUPS.map((group) => (
          <div key={group.label}>
            <p className="px-3 text-[10px] font-bold uppercase tracking-wider text-white/45">
              {group.label}
            </p>
            <div className="mt-1.5 space-y-0.5">
              {group.items.map((item) => (
                <NavLink key={item.to} to={item.to} className={navItemClass}>
                  <NavIcon name={item.to} />
                  <span>{item.label}</span>
                </NavLink>
              ))}
            </div>
          </div>
        ))}
      </nav>

      <div className="border-t border-white/10 p-3">
        <div className="flex items-center gap-2.5 rounded-xl bg-white/10 px-2.5 py-2">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white text-xs font-extrabold text-brand-dark">
            {initial}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-bold text-white" title={email}>
              {displayName}
            </p>
            <p className="truncate text-[10px] text-white/60" title={email}>
              {email}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={logout}
          className="mt-2 w-full rounded-xl border border-white/15 bg-white/5 px-3 py-1.5 text-xs font-semibold text-white/80 transition hover:bg-white/15 hover:text-white"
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
            className="fixed inset-0 bg-brand-dark/60 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative z-10 h-full w-64 shadow-2xl">{sidebarContent}</div>
        </div>
      )}

      {/* Main Content Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-line bg-card/95 backdrop-blur">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-3.5 sm:px-8">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="rounded-xl border border-line bg-page px-3 py-2 text-sm font-bold text-brand-dark hover:bg-brand-soft lg:hidden"
                aria-label="Open menu"
              >
                ☰
              </button>
              <p className="text-sm font-extrabold text-brand-dark sm:text-base">{pageTitle}</p>
            </div>

            <div className="flex items-center gap-2">
              {/* Light / Dark Mode Toggle */}
              {theme && (
                <button
                  type="button"
                  onClick={theme.toggleAppearance}
                  title={
                    theme.prefs.appearanceMode === 'dark'
                      ? 'Switch to Light Mode'
                      : 'Switch to Dark Mode'
                  }
                  aria-label="Toggle light and dark mode"
                  className="inline-flex items-center gap-1.5 rounded-full border border-line bg-page px-3 py-1.5 text-xs font-bold text-ink transition hover:border-brand hover:bg-brand-soft"
                >
                  {theme.prefs.appearanceMode === 'dark' ? (
                    <>
                      <svg className="h-3.5 w-3.5 text-amber-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                        <circle cx="12" cy="12" r="4" />
                        <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" strokeLinecap="round" />
                      </svg>
                      <span className="hidden sm:inline">Light</span>
                    </>
                  ) : (
                    <>
                      <svg className="h-3.5 w-3.5 text-brand" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2}>
                        <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                      <span className="hidden sm:inline">Dark</span>
                    </>
                  )}
                </button>
              )}

              {/* University Portal-Style Color Swatches */}
              {theme && (
                <div
                  className="hidden items-center gap-1.5 rounded-full border border-line bg-page px-2.5 py-1.5 sm:flex"
                  title="Choose portal color theme"
                >
                  {COLOR_THEMES.map((ct) => {
                    const active = theme.prefs.colorTheme === ct.id
                    return (
                      <button
                        key={ct.id}
                        type="button"
                        onClick={() => theme.updatePrefs({ colorTheme: ct.id })}
                        title={ct.label}
                        aria-label={`Switch theme to ${ct.label}`}
                        className={`h-5 w-5 rounded-full border transition-transform hover:scale-110 ${
                          active
                            ? 'scale-110 border-brand ring-2 ring-brand/30'
                            : 'border-black/15'
                        }`}
                        style={{
                          background: `linear-gradient(180deg, ${ct.top} 52%, ${ct.bottom} 52%)`,
                        }}
                      />
                    )
                  })}
                  <label
                    title="Pick any custom color"
                    className={`relative flex h-5 w-5 cursor-pointer items-center justify-center rounded-full border text-[10px] font-extrabold transition-transform hover:scale-110 ${
                      theme.prefs.colorTheme === 'custom'
                        ? 'scale-110 border-brand ring-2 ring-brand/30'
                        : 'border-line bg-card text-ink'
                    }`}
                    style={
                      theme.prefs.colorTheme === 'custom'
                        ? { background: theme.prefs.customColor, color: '#fff' }
                        : undefined
                    }
                  >
                    +
                    <input
                      type="color"
                      value={theme.prefs.customColor || '#081448'}
                      onChange={(e) =>
                        theme.updatePrefs({ colorTheme: 'custom', customColor: e.target.value })
                      }
                      className="sr-only"
                      aria-label="Choose custom color"
                    />
                  </label>
                </div>
              )}

              {voice?.supported ? (
                <button
                  type="button"
                  onClick={voice.toggleVoice}
                  title="Hands-free voice control stays active across all pages until you say 'stop voice' or click stop"
                  className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition sm:text-sm ${
                    voice.enabled
                      ? voice.speaking
                        ? 'border-red-500 bg-red-600 text-white shadow-sm shadow-red-500/30'
                        : 'border-red-300 bg-red-50 text-red-700 hover:bg-red-100'
                      : 'border-line bg-page text-ink hover:border-brand hover:bg-brand-soft hover:text-brand'
                  }`}
                >
                  <span className="relative flex h-4 w-4 items-center justify-center">
                    {voice.enabled && (
                      <span
                        className={`absolute inline-flex h-full w-full rounded-full opacity-75 ${
                          voice.speaking ? 'animate-ping bg-white' : 'animate-ping bg-red-500'
                        }`}
                      />
                    )}
                    <svg
                      className={`relative h-3.5 w-3.5 ${voice.enabled && !voice.speaking ? 'animate-pulse' : ''}`}
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth={2.2}
                    >
                      <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z" />
                      <path d="M19 10v2a7 7 0 0 1-14 0v-2" strokeLinecap="round" />
                      <line x1="12" y1="19" x2="12" y2="22" strokeLinecap="round" />
                    </svg>
                  </span>

                  {voice.enabled && voice.speaking && (
                    <span className="flex h-3 items-end gap-0.5" aria-hidden="true">
                      <span className="voice-bar h-3 w-0.5 rounded-full bg-current" style={{ animationDelay: '0ms' }} />
                      <span className="voice-bar h-3 w-0.5 rounded-full bg-current" style={{ animationDelay: '150ms' }} />
                      <span className="voice-bar h-3 w-0.5 rounded-full bg-current" style={{ animationDelay: '300ms' }} />
                    </span>
                  )}

                  <span>
                    {voice.enabled
                      ? voice.mode === 'dictation'
                        ? voice.speaking
                          ? 'Typing...'
                          : 'Listening · Stop'
                        : voice.speaking
                          ? 'Hearing...'
                          : 'Voice ON · Stop'
                      : 'Hands-Free Voice'}
                  </span>
                </button>
              ) : (
                <span className="hidden text-xs text-muted md:inline" title="Use Chrome for voice commands">
                  Voice: Chrome recommended
                </span>
              )}
              <Link
                to="/tutor"
                className="hidden rounded-xl bg-brand px-4 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-brand-dark sm:inline-flex sm:items-center sm:gap-1.5 sm:text-sm"
              >
                General AI
              </Link>
            </div>
          </div>

          {(voice?.feedback || (voice?.enabled && voice?.liveTranscript)) && (
            <div className="border-t border-line bg-brand-soft/80">
              <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-5 py-2 text-xs sm:px-8">
                <div className="flex min-w-0 items-center gap-2.5">
                  {voice.enabled && (
                    <span className="relative flex h-2.5 w-2.5 shrink-0">
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-500 opacity-75" />
                      <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-red-600" />
                    </span>
                  )}
                  <span
                    className={`truncate ${
                      voice.feedback?.kind === 'warn'
                        ? 'font-medium text-amber-900'
                        : voice.feedback?.kind === 'success'
                          ? 'font-semibold text-brand'
                          : 'text-ink'
                    }`}
                  >
                    {voice.liveTranscript
                      ? `Hearing: "${voice.liveTranscript}"`
                      : voice.feedback?.text}
                  </span>
                </div>
                {voice.feedback && (
                  <button
                    type="button"
                    onClick={voice.clearFeedback}
                    className="font-semibold text-muted hover:text-ink"
                    aria-label="Dismiss voice banner"
                  >
                    ×
                  </button>
                )}
              </div>
            </div>
          )}
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-5 py-8 sm:px-8">{children}</main>
      </div>
    </div>
  )
}
