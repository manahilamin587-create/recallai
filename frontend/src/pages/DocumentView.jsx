import { useEffect, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import AppShell from '../components/AppShell.jsx'
import { api } from '../lib/api'

export default function DocumentView() {
  const { id } = useParams()
  const [searchParams] = useSearchParams()
  const [data, setData] = useState(null)
  const [page, setPage] = useState(Number(searchParams.get('page')) || 1)
  const [error, setError] = useState('')

  useEffect(() => {
    api.getPages(id).then(setData).catch((e) => setError(e.message))
  }, [id])

  const total = data?.pages.length || 0
  const current = data?.pages.find((p) => p.page_number === page)

  function go(n) {
    setPage(Math.min(Math.max(1, n), total))
  }

  return (
    <AppShell>
      <Link to="/library" className="text-sm font-semibold text-brand hover:underline">
        ← Back to library
      </Link>
      {error && <p className="mt-4 rounded-xl bg-red-50 p-4 text-sm text-red-700">{error}</p>}
      {!data && !error && <p className="mt-6 text-muted">Loading...</p>}
      {data && (
        <>
          <h1 className="mt-4 break-words text-3xl font-extrabold">{data.document.title}</h1>
          <p className="mt-1 text-muted">{total} pages · text extracted from your PDF</p>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <button
              onClick={() => go(page - 1)}
              disabled={page <= 1}
              className="rounded-xl border border-line bg-card px-4 py-2 text-sm font-semibold disabled:opacity-40"
            >
              ← Previous
            </button>
            <span className="text-sm font-semibold">Page</span>
            <input
              type="number"
              min="1"
              max={total}
              value={page}
              onChange={(e) => go(Number(e.target.value) || 1)}
              className="w-20 rounded-xl border border-line bg-white px-3 py-2 text-sm outline-none focus:border-brand"
            />
            <span className="text-sm text-muted">of {total}</span>
            <button
              onClick={() => go(page + 1)}
              disabled={page >= total}
              className="rounded-xl border border-line bg-card px-4 py-2 text-sm font-semibold disabled:opacity-40"
            >
              Next →
            </button>
          </div>

          <div className="mt-6 rounded-2xl border border-line bg-card p-8 shadow-sm">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted">Page {page}</p>
            <p className="mt-3 whitespace-pre-wrap leading-relaxed">
              {current?.text || 'No text was found on this page.'}
            </p>
          </div>
        </>
      )}
    </AppShell>
  )
}
