import { Link } from 'react-router-dom'

const features = [
  ['📄', 'Grounded answers', 'Ask questions and get answers from your own PDFs, with page references.'],
  ['📝', 'Practice quizzes', 'MCQs, true/false and short-answer questions with explanations.'],
  ['🗂️', 'Flashcards', 'Generate, edit and mark difficult cards for faster revision.'],
  ['📚', 'Study library', 'Keep documents, notes and summaries in one private workspace.'],
  ['📈', 'Progress dashboard', 'See your weak topics and quiz scores at a glance.'],
  ['🎯', 'Your explanation style', 'Beginner, simple English, detailed, example-based or exam-oriented.'],
]

const steps = [
  ['1', 'Upload', 'Add your PDFs and notes'],
  ['2', 'Understand', 'Get answers with page references'],
  ['3', 'Practice', 'Quizzes and flashcards'],
  ['4', 'Revise', 'A plan that targets weak topics'],
  ['5', 'Track', 'Watch your progress grow'],
]

export default function Landing() {
  return (
    <div className="min-h-screen bg-page">
      <nav className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
        <span className="text-xl font-extrabold">📚 Recall<span className="text-brand">AI</span></span>
        <div className="flex items-center gap-2">
          <Link to="/login" className="rounded-xl px-4 py-2 text-sm font-semibold hover:bg-brand-soft">Log in</Link>
          <Link to="/register" className="rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-dark">Get started</Link>
        </div>
      </nav>

      <header className="mx-auto grid max-w-6xl items-center gap-12 px-6 py-14 md:grid-cols-2 md:py-20">
        <div>
          <span className="rounded-full bg-brand-soft px-3 py-1 text-xs font-semibold text-brand">Your personal study companion</span>
          <h1 className="mt-5 text-4xl font-extrabold leading-tight md:text-5xl">
            Turn your notes into answers, quizzes and flashcards
          </h1>
          <p className="mt-5 max-w-lg text-lg text-muted">
            Upload your own PDFs and lecture notes. RecallAI answers from your material, with page references,
            and helps you revise what you find hardest.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link to="/register" className="rounded-xl bg-brand px-6 py-3 font-semibold text-white shadow-lg shadow-brand/30 hover:bg-brand-dark">
              Start for free
            </Link>
            <a href="#how" className="rounded-xl border border-line bg-card px-6 py-3 font-semibold hover:bg-brand-soft">
              See how it works
            </a>
          </div>
        </div>

        <div>
          <div className="rounded-3xl border border-line bg-card p-6 shadow-xl">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">Flashcard · Operating Systems</p>
            <p className="mt-3 text-xl font-bold">What is a deadlock?</p>
            <p className="mt-3 rounded-xl bg-brand-soft p-4 text-sm">
              A state where processes wait for each other forever, so none of them can continue.
            </p>
            <span className="mt-3 inline-block rounded-full bg-accent/20 px-3 py-1 text-xs font-semibold">📄 Page 12</span>
          </div>
          <div className="ml-8 mt-4 rounded-2xl border border-line bg-card p-5 shadow-lg">
            <div className="flex items-center justify-between text-sm font-semibold">
              <span>Quiz · Question 3 of 10</span>
              <span className="text-success">2 correct ✓</span>
            </div>
            <div className="mt-3 h-2 rounded-full bg-line">
              <div className="h-2 rounded-full bg-brand" style={{ width: '30%' }} />
            </div>
          </div>
        </div>
      </header>

      <section id="how" className="mx-auto max-w-6xl px-6 py-14">
        <h2 className="text-center text-3xl font-extrabold">How it works</h2>
        <div className="mt-10 grid gap-4 md:grid-cols-5">
          {steps.map(([n, title, text]) => (
            <div key={title} className="rounded-2xl border border-line bg-card p-5 text-center">
              <div className="mx-auto flex h-9 w-9 items-center justify-center rounded-full bg-brand text-sm font-bold text-white">{n}</div>
              <h3 className="mt-3 font-bold">{title}</h3>
              <p className="mt-1 text-sm text-muted">{text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-6 py-14">
        <h2 className="text-center text-3xl font-extrabold">Everything you need to revise</h2>
        <div className="mt-10 grid gap-5 md:grid-cols-3">
          {features.map(([icon, title, text]) => (
            <div key={title} className="rounded-2xl border border-line bg-card p-6 shadow-sm transition hover:-translate-y-1 hover:shadow-lg">
              <div className="text-3xl">{icon}</div>
              <h3 className="mt-3 font-bold">{title}</h3>
              <p className="mt-1 text-sm text-muted">{text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-3xl px-6 py-14">
        <h2 className="text-center text-3xl font-extrabold">Simple pricing</h2>
        <div className="mt-10 grid gap-5 md:grid-cols-2">
          <div className="rounded-2xl border border-line bg-card p-6">
            <h3 className="text-lg font-bold">Free</h3>
            <p className="mt-1 text-4xl font-extrabold">$0</p>
            <ul className="mt-4 space-y-2 text-sm text-muted">
              <li>✓ 5 documents</li>
              <li>✓ 30 AI requests a month</li>
              <li>✓ Quizzes and flashcards</li>
            </ul>
            <Link to="/register" className="mt-6 block rounded-xl border border-line py-2.5 text-center text-sm font-semibold hover:bg-brand-soft">Get started</Link>
          </div>
          <div className="rounded-2xl border-2 border-brand bg-card p-6 shadow-lg">
            <h3 className="text-lg font-bold">Premium</h3>
            <p className="mt-1 text-4xl font-extrabold">$9<span className="text-base font-medium text-muted">/month</span></p>
            <ul className="mt-4 space-y-2 text-sm text-muted">
              <li>✓ Unlimited documents</li>
              <li>✓ 500 AI requests a month</li>
              <li>✓ Revision planner and diagrams (coming soon)</li>
            </ul>
            <Link to="/register" className="mt-6 block rounded-xl bg-brand py-2.5 text-center text-sm font-semibold text-white hover:bg-brand-dark">Go Premium</Link>
          </div>
        </div>
      </section>

      <footer className="px-6 py-10 text-center text-sm text-muted">
        RecallAI · A Web Technologies project
      </footer>
    </div>
  )
}
