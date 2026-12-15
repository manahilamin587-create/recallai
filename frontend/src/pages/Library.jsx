import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import AppShell from '../components/AppShell.jsx'
import { api } from '../lib/api'

const statusStyle = {
  ready: 'bg-brand-soft text-brand',
  processing: 'bg-amber-100 text-amber-800',
  failed: 'bg-red-100 text-red-700',
}

export default function Library() {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [uploading, setUploading] = useState(false)
  const [isPastPaper, setIsPastPaper] = useState(false)
  const [youtubeUrl, setYoutubeUrl] = useState('')
  const [addingVideo, setAddingVideo] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [search, setSearch] = useState('')
  const inputRef = useRef(null)

  async function load() {
    try {
      setData(await api.listDocuments())
    } catch (e) {
      setError(e.message)
    }
  }

  useEffect(() => {
    load()
  }, [])

  // While a document is being processed, check again every few seconds
  useEffect(() => {
    if (!data?.documents.some((d) => d.status === 'processing')) return
    const timer = setTimeout(load, 3000)
    return () => clearTimeout(timer)
  }, [data])

  async function handleFile(file) {
    if (!file) return
    setError('')
    setUploading(true)
    try {
      await api.uploadDocument(file, isPastPaper ? 'past_paper' : 'notes')
      await load()
    } catch (e) {
      setError(e.message)
    }
    setUploading(false)
  }

  async function handleYoutube(e) {
    e.preventDefault()
    const url = youtubeUrl.trim()
    if (!url || addingVideo) return
    setError('')
    setAddingVideo(true)
    try {
      await api.addYoutube(url)
      setYoutubeUrl('')
      await load()
    } catch (err) {
      setError(err.message)
    }
    setAddingVideo(false)
  }

  async function handleDelete(doc) {
    if (!window.confirm(`Delete "${doc.title}"?`)) return
    setError('')
    try {
      await api.deleteDocument(doc.id)
      await load()
    } catch (e) {
      setError(e.message)
    }
  }

  async function handleRetry(doc) {
    setError('')
    try {
      await api.reindex(doc.id)
      await load()
    } catch (e) {
      setError(e.message)
    }
  }

  const documents = (data?.documents || []).filter((d) =>
    d.title.toLowerCase().includes(search.toLowerCase())
  )
  const limit = data?.limit
  const usedPercent = limit ? Math.min(100, (data.count / limit) * 100) : 0

  return (
    <AppShell>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold">Your library</h1>
          <p className="mt-1 text-muted">Upload PDFs, notes, or YouTube lectures to study from.</p>
        </div>
        {data && (
          <div className="w-64 rounded-2xl border border-line bg-card p-4">
            <div className="flex justify-between text-sm font-semibold">
              <span>{data.plan === 'premium' ? 'Premium plan' : 'Free plan'}</span>
              <span>{data.count} / {limit ?? 'unlimited'} documents</span>
            </div>
            {limit && (
              <div className="mt-2 h-2 rounded-full bg-line">
                <div className="h-2 rounded-full bg-brand" style={{ width: `${usedPercent}%` }} />
              </div>
            )}
          </div>
        )}
      </div>

      <form
        onSubmit={handleYoutube}
        className="mt-8 flex flex-col gap-3 rounded-2xl border border-line bg-card p-5 sm:flex-row sm:items-center"
      >
        <div className="flex flex-1 items-center gap-3">
          <span className="text-2xl" aria-hidden="true">▶️</span>
          <input
            type="text"
            value={youtubeUrl}
            onChange={(e) => setYoutubeUrl(e.target.value)}
            placeholder="Paste a YouTube lecture link (the video needs captions)"
            disabled={addingVideo}
            className="w-full rounded-xl border border-line bg-white px-4 py-2.5 text-sm outline-none placeholder:text-muted focus:border-brand disabled:opacity-60"
          />
        </div>
        <button
          type="submit"
          disabled={addingVideo || !youtubeUrl.trim()}
          className="rounded-xl bg-brand px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-dark disabled:opacity-50"
        >
          {addingVideo ? 'Reading captions...' : 'Add video'}
        </button>
      </form>

      <div
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => {
          e.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault()
          setDragging(false)
          handleFile(e.dataTransfer.files[0])
        }}
        className={`mt-5 cursor-pointer rounded-3xl border-2 border-dashed p-10 text-center transition ${
          dragging ? 'border-brand bg-brand-soft' : 'border-line bg-card hover:bg-brand-soft'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept="application/pdf"
          className="hidden"
          onChange={(e) => {
            handleFile(e.target.files[0])
            e.target.value = ''
          }}
        />
        <div className="text-4xl">{uploading ? '⏳' : '📄'}</div>
        <p className="mt-3 font-bold">
          {uploading ? 'Uploading and reading your PDF...' : 'Drop a PDF here, or click to choose one'}
        </p>
        <p className="mt-1 text-sm text-muted">PDF files up to 20 MB with selectable text</p>
        <label
          onClick={(e) => e.stopPropagation()}
          className="mt-4 inline-flex cursor-pointer items-center gap-2 rounded-xl border border-line bg-page px-3.5 py-2 text-xs font-semibold text-ink"
        >
          <input
            type="checkbox"
            checked={isPastPaper}
            onChange={(e) => setIsPastPaper(e.target.checked)}
          />
          <span>This is a past exam paper</span>
        </label>
        <p onClick={(e) => e.stopPropagation()} className="mt-2 text-xs text-muted">
          Have a folder or ZIP of past paper photos?{' '}
          <Link to="/papers" className="font-semibold text-brand hover:underline">
            Upload them in Past Papers →
          </Link>
        </p>
      </div>

      {error && <p className="mt-4 rounded-xl bg-red-50 p-4 text-sm text-red-700">{error}</p>}

      <div className="mt-10 flex items-center justify-between gap-4">
        <h2 className="text-xl font-bold">Documents</h2>
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by title"
          className="w-60 rounded-xl border border-line bg-white px-4 py-2 text-sm outline-none placeholder:text-muted focus:border-brand"
        />
      </div>

      {!data && !error && <p className="mt-6 text-muted">Loading...</p>}
      {data && documents.length === 0 && (
        <div className="mt-6 rounded-2xl border border-line bg-card p-10 text-center text-muted">
          {data.documents.length === 0
            ? 'No documents yet. Upload your first PDF above.'
            : 'No documents match your search.'}
        </div>
      )}

      <div className="mt-6 grid gap-5 md:grid-cols-3">
        {documents.map((doc) => {
          const isVideo = doc.source_type === 'youtube'
          const isImages = doc.source_type === 'images'
          const isPaper = doc.doc_kind === 'past_paper'
          return (
          <div key={doc.id} className="rounded-2xl border border-line bg-card p-6 shadow-sm">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2">
                <span className="text-3xl">{isVideo ? '▶️' : isImages ? '🖼️' : '📄'}</span>
                {isPaper && (
                  <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-900">
                    📝 Past paper
                  </span>
                )}
              </div>
              <span className={`rounded-full px-3 py-1 text-xs font-semibold ${statusStyle[doc.status] || statusStyle.ready}`}>
                {doc.status}
              </span>
            </div>
            <h3 className="mt-3 break-words font-bold">{doc.title}</h3>
            <p className="mt-1 text-sm text-muted">
              {doc.page_count}{' '}
              {isVideo
                ? doc.page_count === 1
                  ? 'minute'
                  : 'minutes'
                : isImages
                  ? doc.page_count === 1
                    ? 'photo'
                    : 'photos'
                  : 'pages'}{' '}
              · {new Date(doc.created_at).toLocaleDateString()}
            </p>
            {doc.status === 'processing' && (
              <p className="mt-3 text-sm text-amber-800">
                {isVideo ? 'Indexing video captions...' : 'Reading and indexing your document...'}
              </p>
            )}
            <div className="mt-5 flex flex-wrap gap-2">
              {doc.status === 'ready' && (
                <>
                  <Link
                    to={`/chat?doc=${doc.id}`}
                    className="flex-1 rounded-xl bg-brand py-2 text-center text-sm font-semibold text-white hover:bg-brand-dark"
                  >
                    Ask
                  </Link>
                  {isPaper ? (
                    <Link
                      to={`/papers?doc=${doc.id}`}
                      className="rounded-xl border border-brand bg-brand-soft px-3 py-2 text-center text-sm font-semibold text-brand hover:bg-brand hover:text-white"
                    >
                      Analyze
                    </Link>
                  ) : (
                    <Link
                      to={`/documents/${doc.id}?tab=notes`}
                      className="rounded-xl border border-brand bg-brand-soft px-3 py-2 text-center text-sm font-semibold text-brand hover:bg-brand hover:text-white"
                    >
                      Summarize
                    </Link>
                  )}
                </>
              )}
              {doc.status === 'failed' && (
                <button
                  onClick={() => handleRetry(doc)}
                  className="flex-1 rounded-xl bg-brand py-2 text-center text-sm font-semibold text-white hover:bg-brand-dark"
                >
                  Retry
                </button>
              )}
              <Link
                to={`/documents/${doc.id}`}
                className="rounded-xl border border-line px-4 py-2 text-sm font-semibold hover:bg-brand-soft"
              >
                Open
              </Link>
              <button
                onClick={() => handleDelete(doc)}
                className="rounded-xl border border-line px-4 py-2 text-sm font-semibold hover:bg-red-50 hover:text-red-700"
              >
                Delete
              </button>
            </div>
          </div>
          )
        })}
      </div>
    </AppShell>
  )
}
