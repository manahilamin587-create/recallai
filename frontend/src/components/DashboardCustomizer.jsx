import { ALL_TOOLS, COLOR_THEMES, useTheme } from '../context/ThemeContext.jsx'

const WIDGET_OPTIONS = [
  { key: 'activityChart', label: 'Study Activity & Quiz Chart', desc: 'Capsule bar chart & score trend' },
  { key: 'masteryCard', label: 'Mastery Rank & Streak', desc: 'Overall rank progress & cards mastered' },
  { key: 'todayTasks', label: "Today's Tasks & Checklist", desc: 'Planner tasks + personal checklist' },
  { key: 'miniCalendar', label: 'Month Calendar & Exams', desc: 'Current month grid with exam markers' },
  { key: 'aiTutorNudge', label: 'AI Tutor Spotlight', desc: 'Personalized weak-topic coaching card' },
  { key: 'focusTimer', label: 'Pomodoro Focus Timer', desc: '15m / 25m / 45m study countdown' },
  { key: 'quickLinks', label: 'Pinned Quick Tools', desc: '2×2 shortcut grid (4 pinned tools)' },
  { key: 'topicAccuracy', label: 'Topic Accuracy & Hard Cards', desc: 'Quiz accuracy bars & flagged flashcards' },
  { key: 'planUsage', label: 'Plan & Monthly Usage', desc: 'Documents and AI requests tracker' },
]

export default function DashboardCustomizer({ open, onClose }) {
  const { prefs, updatePrefs, toggleWidget, resetPrefs } = useTheme()

  if (!open) return null

  function togglePinnedTool(path) {
    const exists = prefs.pinnedTools.includes(path)
    if (exists) {
      if (prefs.pinnedTools.length <= 1) return
      updatePrefs({ pinnedTools: prefs.pinnedTools.filter((p) => p !== path) })
    } else {
      const next = [...prefs.pinnedTools, path].slice(-4)
      updatePrefs({ pinnedTools: next })
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-brand-dark/50 backdrop-blur-xs"
        onClick={onClose}
      />
      <div className="relative z-10 flex h-full w-full max-w-md flex-col bg-card text-ink shadow-2xl">
        <div className="flex items-center justify-between border-b border-line px-6 py-4">
          <div>
            <h2 className="text-lg font-extrabold text-brand-dark">Customize Dashboard</h2>
            <p className="text-xs text-muted">
              Personalize your student workspace &amp; dashboard widgets
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-line bg-page px-3 py-1.5 text-xs font-bold text-ink hover:bg-brand-soft"
          >
            Done ✕
          </button>
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
          {/* Student Profile & Goal */}
          <section>
            <h3 className="text-xs font-bold uppercase tracking-wider text-muted">
              Student Profile
            </h3>
            <div className="mt-2.5 space-y-3">
              <label className="block text-xs font-semibold text-ink">
                Display Name
                <input
                  value={prefs.displayName}
                  onChange={(e) => updatePrefs({ displayName: e.target.value })}
                  placeholder="e.g. Minahil"
                  className="mt-1 w-full rounded-xl border border-line bg-page px-3.5 py-2 text-sm outline-none focus:border-brand"
                />
              </label>
              <label className="block text-xs font-semibold text-ink">
                Study Motto / Goal
                <input
                  value={prefs.studyGoal}
                  onChange={(e) => updatePrefs({ studyGoal: e.target.value })}
                  placeholder="e.g. Stay consistent & master weak topics"
                  className="mt-1 w-full rounded-xl border border-line bg-page px-3.5 py-2 text-sm outline-none focus:border-brand"
                />
              </label>
              <div className="flex items-center justify-between rounded-xl border border-line bg-page px-3.5 py-2.5">
                <span className="text-xs font-semibold text-ink">Layout Spacing</span>
                <div className="flex gap-1.5">
                  {['cozy', 'compact'].map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => updatePrefs({ density: mode })}
                      className={`rounded-lg px-2.5 py-1 text-xs font-bold capitalize transition ${
                        prefs.density === mode
                          ? 'bg-brand text-white'
                          : 'bg-card text-muted hover:text-ink'
                      }`}
                    >
                      {mode}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </section>

          {/* Appearance Mode: Light / Dark */}
          <section>
            <h3 className="text-xs font-bold uppercase tracking-wider text-muted">
              Appearance Mode
            </h3>
            <div className="mt-2.5 grid grid-cols-2 gap-2">
              {[
                { id: 'light', label: 'Light Mode' },
                { id: 'dark', label: 'Dark Mode' },
              ].map((m) => {
                const active = (prefs.appearanceMode || 'light') === m.id
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => updatePrefs({ appearanceMode: m.id })}
                    className={`rounded-xl border px-3 py-2.5 text-xs font-bold transition ${
                      active
                        ? 'border-brand bg-brand text-white'
                        : 'border-line bg-page text-ink hover:border-brand/50'
                    }`}
                  >
                    {m.label}
                  </button>
                )
              })}
            </div>
          </section>

          {/* Portal Color Theme */}
          <section>
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-muted">
                Portal Color Theme
              </h3>
              <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-bold text-brand hover:underline">
                <span>Custom Color</span>
                <input
                  type="color"
                  value={prefs.customColor || '#081448'}
                  onChange={(e) =>
                    updatePrefs({ colorTheme: 'custom', customColor: e.target.value })
                  }
                  className="h-5 w-5 cursor-pointer rounded-full border border-line bg-transparent p-0"
                />
              </label>
            </div>
            <div className="mt-2.5 grid grid-cols-3 gap-2">
              {COLOR_THEMES.map((ct) => {
                const active = prefs.colorTheme === ct.id
                return (
                  <button
                    key={ct.id}
                    type="button"
                    onClick={() => updatePrefs({ colorTheme: ct.id })}
                    className={`flex items-center gap-2 rounded-xl border p-2.5 text-left text-xs font-bold transition ${
                      active
                        ? 'border-brand bg-brand-soft text-brand-dark'
                        : 'border-line bg-page text-ink hover:border-brand/50'
                    }`}
                  >
                    <span
                      className="h-4 w-4 shrink-0 rounded-full border border-black/15"
                      style={{
                        background: `linear-gradient(180deg, ${ct.top} 52%, ${ct.bottom} 52%)`,
                      }}
                    />
                    <span className="truncate text-[11px]">{ct.label}</span>
                  </button>
                )
              })}
            </div>
          </section>

          {/* Pinned Quick Links (up to 4) */}
          <section>
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider text-muted">
                Pinned Quick Links (max 4)
              </h3>
              <span className="text-[11px] text-muted">{prefs.pinnedTools.length}/4 selected</span>
            </div>
            <div className="mt-2.5 grid grid-cols-3 gap-2">
              {ALL_TOOLS.map((tool) => {
                const active = prefs.pinnedTools.includes(tool.to)
                return (
                  <button
                    key={tool.to}
                    type="button"
                    onClick={() => togglePinnedTool(tool.to)}
                    className={`rounded-xl border px-2.5 py-2.5 text-center text-[11px] font-bold transition ${
                      active
                        ? 'border-brand bg-brand text-white'
                        : 'border-line bg-page text-ink hover:border-brand/60'
                    }`}
                  >
                    <span className="block truncate">{tool.label}</span>
                  </button>
                )
              })}
            </div>
          </section>

          {/* Dashboard Widgets Toggle */}
          <section>
            <h3 className="text-xs font-bold uppercase tracking-wider text-muted">
              Dashboard Widgets
            </h3>
            <div className="mt-2.5 space-y-2">
              {WIDGET_OPTIONS.map((w) => {
                const enabled = prefs.widgets[w.key] !== false
                return (
                  <label
                    key={w.key}
                    className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-line bg-page px-3.5 py-2.5 transition hover:border-brand/50"
                  >
                    <div>
                      <p className="text-xs font-bold text-ink">{w.label}</p>
                      <p className="text-[11px] text-muted">{w.desc}</p>
                    </div>
                    <input
                      type="checkbox"
                      checked={enabled}
                      onChange={() => toggleWidget(w.key)}
                      className="h-4 w-4 accent-brand"
                    />
                  </label>
                )
              })}
            </div>
          </section>
        </div>

        <div className="flex items-center justify-between border-t border-line px-6 py-3.5">
          <button
            type="button"
            onClick={resetPrefs}
            className="text-xs font-bold text-muted hover:text-red-600"
          >
            Reset to Defaults
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-brand px-5 py-2 text-xs font-bold text-white hover:bg-brand-dark"
          >
            Save &amp; Close
          </button>
        </div>
      </div>
    </div>
  )
}
