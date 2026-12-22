import { Link } from 'react-router-dom'

const HIGHLIGHTS = [
  ['📄', 'PDFs & YouTube Lectures', 'Turn lecture notes and captioned videos into grounded answers & summaries.'],
  ['📝', 'Past-Paper Priority Analyzer', 'Upload exam photo folders or ZIPs to rank high-weightage topics first.'],
  ['🧠', 'Visual Mind Maps & Focus Checks', 'Break big topics into visual branches with memory hooks and recall checks.'],
  ['🎙️', 'English, Roman Urdu & Voice', 'Switch reply language anytime with Hindi/Urdu read-aloud and voice control.'],
]

export default function AuthShell({ title, subtitle, children }) {
  return (
    <div className="grid min-h-screen bg-page lg:grid-cols-2">
      {/* Left Deep Midnight Navy Brand Panel */}
      <div
        className="hidden flex-col justify-between p-12 text-white lg:flex"
        style={{ background: 'var(--season-hero)' }}
      >
        <div>
          <Link to="/" className="inline-flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/15 text-xl ring-1 ring-white/20">
              📚
            </span>
            <span className="text-2xl font-extrabold tracking-tight">
              Recall<span className="text-blue-200">AI</span>
            </span>
          </Link>

          <h2 className="mt-12 max-w-md text-4xl font-extrabold leading-tight">
            Master every exam with clarity and focus.
          </h2>
          <p className="mt-4 max-w-md text-base text-blue-100/85">
            Your organized AI workspace for lecture notes, YouTube videos, past-paper priority analysis, and visual mind maps.
          </p>

          <div className="mt-10 space-y-4">
            {HIGHLIGHTS.map(([icon, heading, desc]) => (
              <div
                key={heading}
                className="flex items-start gap-3.5 rounded-2xl border border-white/10 bg-white/5 p-4 backdrop-blur-xs"
              >
                <span className="text-xl">{icon}</span>
                <div>
                  <p className="text-sm font-bold text-white">{heading}</p>
                  <p className="mt-0.5 text-xs text-blue-100/75">{desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <p className="text-xs text-blue-200/70">RecallAI · Intelligent Exam Preparation Platform</p>
      </div>

      {/* Right Auth Card */}
      <div className="flex items-center justify-center px-5 py-12">
        <div className="w-full max-w-md rounded-3xl border border-line bg-card p-8 shadow-xl shadow-brand-dark/5 sm:p-10">
          <Link to="/" className="inline-flex items-center gap-2 text-xl font-extrabold text-brand-dark lg:hidden">
            Recall<span className="text-brand">AI</span>
          </Link>
          <h1 className="mt-4 text-2xl font-extrabold text-brand-dark lg:mt-0">{title}</h1>
          <p className="mt-1.5 text-sm text-muted">{subtitle}</p>
          <div className="mt-7">{children}</div>
        </div>
      </div>
    </div>
  )
}
