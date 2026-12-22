import { createContext, useContext, useEffect, useMemo, useState } from 'react'

const STORAGE_KEY = 'recallai_student_prefs_v2'

export const COLOR_THEMES = [
  { id: 'navy', label: 'Deep Navy', top: '#081448', bottom: '#e3e9f7' },
  { id: 'teal', label: 'Emerald Teal', top: '#0b5d50', bottom: '#e4f2ef' },
  { id: 'maroon', label: 'Royal Maroon', top: '#631d24', bottom: '#f6ebe9' },
  { id: 'forest', label: 'Sage Forest', top: '#2d5a3c', bottom: '#e7f1ea' },
  { id: 'indigo', label: 'Royal Indigo', top: '#312e81', bottom: '#e0e7ff' },
  { id: 'amber', label: 'Charcoal Gold', top: '#1e2028', bottom: '#d97706' },
]

export const ALL_TOOLS = [
  { to: '/library', label: 'Library', desc: 'PDFs & YouTube' },
  { to: '/chat', label: 'Ask Sources', desc: 'Cited Q&A' },
  { to: '/tutor', label: 'AI Tutor', desc: 'Concept coach' },
  { to: '/papers', label: 'Past Papers', desc: 'Exam analysis' },
  { to: '/planner', label: 'Planner', desc: 'Study schedule' },
  { to: '/visuals', label: 'Visual Studio', desc: 'Mind maps & sims' },
  { to: '/quizzes', label: 'Quizzes', desc: 'Practice & mocks' },
  { to: '/flashcards', label: 'Flashcards', desc: 'Spaced review' },
  { to: '/opportunities', label: 'Opportunities', desc: 'Exchange & jobs' },
]

export const DEFAULT_PREFS = {
  appearanceMode: 'light', // 'light' | 'dark'
  colorTheme: 'navy', // 'navy' | 'teal' | 'maroon' | 'forest' | 'indigo' | 'amber' | 'custom'
  customColor: '#081448',
  displayName: '',
  studyGoal: 'Stay consistent & master weak topics before exams',
  dailyMinutesGoal: 60,
  density: 'cozy', // 'cozy' | 'compact'
  pinnedTools: ['/chat', '/quizzes', '/visuals', '/papers'],
  widgets: {
    quickLinks: true,
    activityChart: true,
    masteryCard: true,
    todayTasks: true,
    miniCalendar: true,
    aiTutorNudge: true,
    topicAccuracy: true,
    focusTimer: true,
    planUsage: true,
  },
  personalChecklist: [],
}

const ThemeContext = createContext(null)

function loadPrefs() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return DEFAULT_PREFS
    const parsed = JSON.parse(raw)
    let colorTheme = parsed.colorTheme || DEFAULT_PREFS.colorTheme
    let appearanceMode = parsed.appearanceMode || DEFAULT_PREFS.appearanceMode
    if (colorTheme === 'midnight') {
      colorTheme = 'indigo'
      appearanceMode = 'dark'
    }
    return {
      ...DEFAULT_PREFS,
      ...parsed,
      colorTheme,
      appearanceMode,
      widgets: { ...DEFAULT_PREFS.widgets, ...(parsed.widgets || {}) },
      pinnedTools:
        Array.isArray(parsed.pinnedTools) && parsed.pinnedTools.length > 0
          ? parsed.pinnedTools
          : DEFAULT_PREFS.pinnedTools,
      personalChecklist: Array.isArray(parsed.personalChecklist) ? parsed.personalChecklist : [],
    }
  } catch {
    return DEFAULT_PREFS
  }
}

function adjustHex(hex, amount) {
  const clean = (hex || '#081448').replace('#', '')
  if (clean.length !== 6) return '#081448'
  const num = parseInt(clean, 16)
  const r = Math.min(255, Math.max(0, ((num >> 16) & 255) + amount))
  const g = Math.min(255, Math.max(0, ((num >> 8) & 255) + amount))
  const b = Math.min(255, Math.max(0, (num & 255) + amount))
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`
}

export function ThemeProvider({ children }) {
  const [prefs, setPrefs] = useState(loadPrefs)

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs))
    } catch {
      // Ignore quota errors
    }
  }, [prefs])

  useEffect(() => {
    const root = document.documentElement
    const themeId = prefs.colorTheme || 'navy'
    const mode = prefs.appearanceMode === 'dark' ? 'dark' : 'light'
    root.dataset.theme = themeId
    root.dataset.mode = mode

    if (themeId === 'custom' && prefs.customColor) {
      const base = prefs.customColor
      const darker = adjustHex(base, -28)
      const darkest = adjustHex(base, -50)
      const lighter = adjustHex(base, 36)
      root.style.setProperty('--t-brand', mode === 'dark' ? lighter : base)
      root.style.setProperty('--t-brand-dark', mode === 'dark' ? '#e6ecff' : darker)
      root.style.setProperty('--t-brand-mid', lighter)
      root.style.setProperty('--t-brand-soft', `${base}24`)
      root.style.setProperty('--season-chart-bar', mode === 'dark' ? lighter : base)
      root.style.setProperty(
        '--season-sidebar',
        `linear-gradient(180deg, ${darkest} 0%, ${darker} 55%, ${base} 100%)`
      )
      root.style.setProperty(
        '--season-hero',
        `linear-gradient(135deg, ${darkest} 0%, ${darker} 55%, ${base} 100%)`
      )
    } else {
      root.style.removeProperty('--t-brand')
      root.style.removeProperty('--t-brand-dark')
      root.style.removeProperty('--t-brand-mid')
      root.style.removeProperty('--t-brand-soft')
      root.style.removeProperty('--season-chart-bar')
      root.style.removeProperty('--season-sidebar')
      root.style.removeProperty('--season-hero')
    }
  }, [prefs.colorTheme, prefs.customColor, prefs.appearanceMode])

  const value = useMemo(
    () => ({
      prefs,
      updatePrefs: (patch) =>
        setPrefs((prev) => ({
          ...prev,
          ...(typeof patch === 'function' ? patch(prev) : patch),
        })),
      toggleAppearance: () =>
        setPrefs((prev) => ({
          ...prev,
          appearanceMode: prev.appearanceMode === 'dark' ? 'light' : 'dark',
        })),
      toggleWidget: (key) =>
        setPrefs((prev) => ({
          ...prev,
          widgets: { ...prev.widgets, [key]: !prev.widgets[key] },
        })),
      resetPrefs: () => setPrefs(DEFAULT_PREFS),
    }),
    [prefs]
  )

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

export function useTheme() {
  return useContext(ThemeContext)
}
