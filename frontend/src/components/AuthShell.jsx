import { Link } from 'react-router-dom'

export default function AuthShell({ title, subtitle, children }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-page px-4">
      <div className="w-full max-w-md rounded-3xl border border-line bg-card p-8 shadow-xl">
        <Link to="/" className="text-xl font-extrabold">
          📚 Recall<span className="text-brand">AI</span>
        </Link>
        <h1 className="mt-6 text-2xl font-bold">{title}</h1>
        <p className="mt-1 text-sm text-muted">{subtitle}</p>
        <div className="mt-6">{children}</div>
      </div>
    </div>
  )
}
