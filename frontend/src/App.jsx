const features = [
  ['Grounded answers', 'Ask questions and get answers from your own PDFs, with page references.'],
  ['Quizzes', 'Turn any document into MCQs, true/false and short-answer practice.'],
  ['Flashcards', 'Generate, edit and mark difficult cards for faster revision.'],
  ['Study library', 'Keep documents, notes and summaries in one private workspace.'],
  ['Progress dashboard', 'See weak topics and quiz scores at a glance.'],
  ['Your style', 'Beginner, simple English, detailed, example-based or exam-oriented.'],
]

const steps = ['Upload', 'Understand', 'Practice', 'Revise', 'Track']

export default function App() {
  return (
    <div className="min-h-screen bg-[#0B0B12] text-slate-200">
      <nav className="flex items-center justify-between px-8 py-5">
        <span className="text-xl font-bold text-white">Recall<span className="text-violet-400">AI</span></span>
        <div className="flex gap-3">
          <button className="rounded-lg px-4 py-2 text-sm hover:text-white">Log in</button>
          <button className="rounded-lg bg-violet-500 px-4 py-2 text-sm font-medium text-white hover:bg-violet-400">Get started</button>
        </div>
      </nav>

      <header className="relative overflow-hidden px-8 py-24 text-center">
        <div className="pointer-events-none absolute left-1/2 top-0 h-96 w-[40rem] -translate-x-1/2 rounded-full bg-violet-600/30 blur-3xl" />
        <h1 className="relative mx-auto max-w-3xl text-5xl font-bold leading-tight text-white md:text-6xl">
          Study smarter from{' '}
          <span className="bg-gradient-to-r from-violet-400 to-cyan-400 bg-clip-text text-transparent">your own material</span>
        </h1>
        <p className="relative mx-auto mt-6 max-w-xl text-slate-400">
          Upload your PDFs and notes. Get grounded answers, quizzes, flashcards and a revision plan in one private workspace.
        </p>
        <button className="relative mt-8 rounded-xl bg-violet-500 px-7 py-3 font-medium text-white shadow-lg shadow-violet-500/30 hover:bg-violet-400">
          Start for free
        </button>
      </header>

      <section className="mx-auto flex max-w-4xl flex-wrap items-center justify-center gap-3 px-8 pb-16">
        {steps.map((s, i) => (
          <div key={s} className="flex items-center gap-3">
            <span className="rounded-full border border-white/10 bg-white/5 px-4 py-2 text-sm">{s}</span>
            {i < steps.length - 1 && <span className="text-violet-400">→</span>}
          </div>
        ))}
      </section>

      <section className="mx-auto grid max-w-6xl gap-5 px-8 pb-20 md:grid-cols-3">
        {features.map(([title, text]) => (
          <div key={title} className="rounded-2xl border border-white/10 bg-white/5 p-6 transition hover:border-violet-400/50 hover:bg-white/10">
            <h3 className="font-semibold text-white">{title}</h3>
            <p className="mt-2 text-sm text-slate-400">{text}</p>
          </div>
        ))}
      </section>

      <section className="mx-auto grid max-w-3xl gap-5 px-8 pb-24 md:grid-cols-2">
        <div className="rounded-2xl border border-white/10 bg-white/5 p-6">
          <h3 className="text-lg font-semibold text-white">Free</h3>
          <p className="mt-1 text-3xl font-bold text-white">$0</p>
          <ul className="mt-4 space-y-2 text-sm text-slate-400">
            <li>5 documents</li>
            <li>30 AI requests a month</li>
            <li>Quizzes and flashcards</li>
          </ul>
        </div>
        <div className="rounded-2xl border border-violet-400/50 bg-violet-500/10 p-6">
          <h3 className="text-lg font-semibold text-white">Premium</h3>
          <p className="mt-1 text-3xl font-bold text-white">$9<span className="text-base font-normal text-slate-400">/mo</span></p>
          <ul className="mt-4 space-y-2 text-sm text-slate-300">
            <li>Unlimited documents</li>
            <li>500 AI requests a month</li>
            <li>Revision planner and diagrams</li>
          </ul>
        </div>
      </section>
    </div>
  )
}