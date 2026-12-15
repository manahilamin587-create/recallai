import { Link } from 'react-router-dom'

const features = [
  ['📄', 'PDFs & YouTube Lectures', 'Upload notes or paste captioned YouTube lectures for grounded answers with page & timestamp links.'],
  ['📝', 'Past-Paper Priority Analyzer', 'Upload a folder or ZIP of past-paper photos to rank high-weightage topics and build priority study notes.'],
  ['🧠', 'Visual Learning Studio', 'Turn complex topics into colorful branching mind maps, flowcharts, memory hooks, and attention checks.'],
  ['🎙️', 'English, Roman Urdu & Voice', 'Switch between English and Roman Urdu anytime with Hindi/Urdu read-aloud and hands-free voice commands.'],
  ['✅', 'Exam-Style Practice & Quizzes', 'Generate realistic subjective, numerical, or interactive quizzes with step-by-step model solutions.'],
  ['📈', 'Progress & Weak-Topic Tracking', 'Track quiz trends, topic accuracy, difficult flashcards, and what to revise next in one dashboard.'],
]

const steps = [
  ['1', 'Upload', 'PDFs, YouTube lectures, or past-paper photo folders'],
  ['2', 'Prioritize', 'See topic weightage and study what matters most'],
  ['3', 'Visualize', 'Explore branching mind maps with focus checks'],
  ['4', 'Practice', 'Exam-style questions, quizzes & flashcards'],
  ['5', 'Master', 'Track scores and eliminate weak topics'],
]

export default function Landing() {
  return (
    <div className="min-h-screen bg-page text-ink">
      {/* Deep Navy Header & Hero */}
      <div className="bg-gradient-to-br from-[#000047] via-[#000060] to-[#000075] text-white">
        <nav className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
          <span className="flex items-center gap-2.5 text-xl font-extrabold tracking-tight">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/15 text-lg ring-1 ring-white/20">
              📚
            </span>
            <span>
              Recall<span className="text-blue-200">AI</span>
            </span>
          </span>
          <div className="flex items-center gap-2.5">
            <Link
              to="/login"
              className="rounded-xl px-4 py-2 text-sm font-semibold text-blue-100 transition hover:bg-white/10 hover:text-white"
            >
              Log in
            </Link>
            <Link
              to="/register"
              className="rounded-xl bg-white px-4 py-2 text-sm font-bold text-[#000047] shadow-sm transition hover:bg-blue-50"
            >
              Get started
            </Link>
          </div>
        </nav>

        <header className="mx-auto grid max-w-6xl items-center gap-12 px-6 py-14 md:grid-cols-2 md:py-20">
          <div>
            <span className="inline-block rounded-full bg-white/15 px-3.5 py-1 text-xs font-semibold text-blue-100 ring-1 ring-white/20">
              AI-Powered Exam Preparation Platform
            </span>
            <h1 className="mt-5 text-4xl font-extrabold leading-tight tracking-tight md:text-5xl">
              Study smarter from your notes, lectures, and past papers
            </h1>
            <p className="mt-5 max-w-lg text-base leading-relaxed text-blue-100/85 md:text-lg">
              RecallAI combines grounded Q&amp;A, YouTube lecture summaries, past-paper weightage analysis, visual mind maps, and English / Roman Urdu tutoring in one organized workspace.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                to="/register"
                className="rounded-xl bg-white px-6 py-3 text-sm font-bold text-[#000047] shadow-lg transition hover:bg-blue-50"
              >
                Start for free
              </Link>
              <a
                href="#how"
                className="rounded-xl border border-white/25 bg-white/10 px-6 py-3 text-sm font-semibold text-white transition hover:bg-white/20"
              >
                See how it works
              </a>
            </div>
          </div>

          <div className="space-y-4">
            <div className="rounded-3xl border border-white/15 bg-white p-6 text-ink shadow-2xl">
              <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wide text-muted">
                <span>Past Papers · DAA Exam Priority</span>
                <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-red-700">Study First</span>
              </div>
              <p className="mt-3 text-lg font-extrabold text-[#000047]">
                #1 Dynamic Programming — 34% Weightage
              </p>
              <div className="mt-2.5 h-2.5 rounded-full bg-line">
                <div className="h-2.5 w-4/5 rounded-full bg-[#000075]" />
              </div>
              <p className="mt-3 rounded-xl bg-brand-soft p-3.5 text-xs leading-relaxed text-ink">
                Includes priority-wise notes with examples, exam-style practice problems, and interactive visual branches.
              </p>
            </div>
            <div className="ml-6 rounded-2xl border border-white/15 bg-white/10 p-5 text-white backdrop-blur-xs">
              <div className="flex items-center justify-between text-sm font-bold">
                <span>🧠 Visual Mind Map · Active Focus Check</span>
                <span className="text-amber-300">🔥 4/4 nailed</span>
              </div>
              <p className="mt-1.5 text-xs text-blue-100/80">
                Sub-topic branches with concrete examples, memory hooks, and English / Roman Urdu read-aloud.
              </p>
            </div>
          </div>
        </header>
      </div>

      {/* How It Works */}
      <section id="how" className="mx-auto max-w-6xl px-6 py-16">
        <div className="text-center">
          <p className="text-xs font-bold uppercase tracking-widest text-brand">Workflow</p>
          <h2 className="mt-2 text-3xl font-extrabold text-[#000047]">How RecallAI works</h2>
        </div>
        <div className="mt-10 grid gap-4 md:grid-cols-5">
          {steps.map(([n, title, text]) => (
            <div key={title} className="rounded-2xl border border-line bg-card p-5 text-center shadow-xs">
              <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#000047] to-[#000075] text-sm font-extrabold text-white">
                {n}
              </div>
              <h3 className="mt-3.5 font-extrabold text-[#000047]">{title}</h3>
              <p className="mt-1 text-xs leading-relaxed text-muted">{text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Feature Grid */}
      <section className="mx-auto max-w-6xl px-6 py-14">
        <div className="text-center">
          <p className="text-xs font-bold uppercase tracking-widest text-brand">Capabilities</p>
          <h2 className="mt-2 text-3xl font-extrabold text-[#000047]">
            Everything you need to prepare with confidence
          </h2>
        </div>
        <div className="mt-10 grid gap-5 md:grid-cols-3">
          {features.map(([icon, title, text]) => (
            <div
              key={title}
              className="rounded-2xl border border-line bg-card p-6 shadow-xs transition hover:-translate-y-1 hover:border-brand hover:shadow-md"
            >
              <span className="inline-flex h-12 w-12 items-center justify-center rounded-xl bg-brand-soft text-2xl">
                {icon}
              </span>
              <h3 className="mt-4 text-base font-extrabold text-[#000047]">{title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-muted">{text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Pricing */}
      <section className="mx-auto max-w-3xl px-6 py-16">
        <div className="text-center">
          <p className="text-xs font-bold uppercase tracking-widest text-brand">Plans</p>
          <h2 className="mt-2 text-3xl font-extrabold text-[#000047]">Simple pricing</h2>
        </div>
        <div className="mt-10 grid gap-6 md:grid-cols-2">
          <div className="rounded-2xl border border-line bg-card p-7 shadow-xs">
            <h3 className="text-lg font-extrabold text-[#000047]">Free</h3>
            <p className="mt-1 text-4xl font-extrabold text-[#000047]">$0</p>
            <ul className="mt-5 space-y-2.5 text-sm text-muted">
              <li>✓ 5 documents / videos / paper packs</li>
              <li>✓ 30 AI requests a month</li>
              <li>✓ Past Papers, Visuals, Quizzes &amp; Flashcards</li>
            </ul>
            <Link
              to="/register"
              className="mt-7 block rounded-xl border border-line py-2.5 text-center text-sm font-bold text-[#000047] hover:bg-brand-soft"
            >
              Get started
            </Link>
          </div>
          <div className="rounded-2xl border-2 border-brand bg-gradient-to-b from-white to-brand-soft/40 p-7 shadow-lg">
            <span className="rounded-full bg-brand px-2.5 py-0.5 text-[11px] font-bold text-white">
              Most Popular
            </span>
            <h3 className="mt-2 text-lg font-extrabold text-[#000047]">Premium</h3>
            <p className="mt-1 text-4xl font-extrabold text-[#000047]">
              $9<span className="text-base font-medium text-muted">/month</span>
            </p>
            <ul className="mt-5 space-y-2.5 text-sm text-muted">
              <li>✓ Unlimited documents &amp; past papers</li>
              <li>✓ 500 AI requests a month</li>
              <li>✓ Full Visual Studio, Priority Notes &amp; Exam Tutor</li>
            </ul>
            <Link
              to="/register"
              className="mt-7 block rounded-xl bg-brand py-2.5 text-center text-sm font-bold text-white hover:bg-brand-dark"
            >
              Go Premium
            </Link>
          </div>
        </div>
      </section>

      <footer className="border-t border-line bg-[#000047] px-6 py-10 text-center text-sm text-blue-200/80">
        RecallAI · AI-Powered Study Companion · Web Technologies Project
      </footer>
    </div>
  )
}
