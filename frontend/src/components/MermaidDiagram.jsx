import { useEffect, useId, useState } from 'react'
import mermaid from 'mermaid'
import { sanitizeSvg } from '../lib/safeUrl'

let initialized = false

function ensureMermaidInit() {
  if (initialized) return
  mermaid.initialize({
    startOnLoad: false,
    securityLevel: 'strict',
    theme: 'base',
    themeVariables: {
      primaryColor: '#e3e9f7',
      primaryTextColor: '#060d26',
      primaryBorderColor: '#081448',
      lineColor: '#081448',
      secondaryColor: '#fff4d6',
      tertiaryColor: '#e6f7f5',
      fontFamily: 'Inter, ui-sans-serif, system-ui, -apple-system, Segoe UI, Roboto, sans-serif',
    },
  })
  initialized = true
}

export default function MermaidDiagram({ code, title = 'diagram', onRegenerate, regenerating = false }) {
  const reactId = useId().replace(/[^a-zA-Z0-9]/g, '')
  const [svg, setSvg] = useState('')
  const [renderError, setRenderError] = useState(false)
  const [zoom, setZoom] = useState(1)
  const [showCode, setShowCode] = useState(false)

  useEffect(() => {
    let cancelled = false
    if (!code) {
      setSvg('')
      setRenderError(true)
      return
    }
    ensureMermaidInit()
    setRenderError(false)

    const id = `mmd_${reactId}_${Date.now()}`
    mermaid
      .render(id, code)
      .then((res) => {
        if (!cancelled) {
          setSvg(sanitizeSvg(res.svg || ''))
          setRenderError(false)
        }
      })
      .catch(() => {
        if (!cancelled) {
          setSvg('')
          setRenderError(true)
        }
        // Clean up any temporary mermaid error container in DOM
        const orphan = document.getElementById(`d${id}`) || document.getElementById(id)
        orphan?.remove?.()
      })

    return () => {
      cancelled = true
    }
  }, [code, reactId])

  function downloadSvg() {
    if (!svg) return
    const slug = title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${slug || 'diagram'}.svg`
    a.click()
    URL.revokeObjectURL(url)
  }

  if (renderError) {
    return (
      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-center">
        <p className="text-sm font-bold text-amber-900">This diagram could not be drawn.</p>
        <p className="mt-1 text-xs text-amber-800">
          The diagram syntax had a formatting glitch, but you can still study the interactive branch cards below or regenerate the drawing.
        </p>
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          {onRegenerate && (
            <button
              type="button"
              onClick={onRegenerate}
              disabled={regenerating}
              className="rounded-xl bg-brand px-4 py-2 text-xs font-semibold text-white hover:bg-brand-dark disabled:opacity-50"
            >
              {regenerating ? 'Regenerating...' : '🔄 Regenerate diagram'}
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowCode((v) => !v)}
            className="rounded-xl border border-line bg-white px-3 py-2 text-xs font-semibold text-ink hover:bg-page"
          >
            {showCode ? 'Hide code' : 'View Mermaid code'}
          </button>
        </div>
        {showCode && (
          <pre className="mt-4 overflow-x-auto rounded-xl bg-white p-3 text-left text-xs text-ink">
            {code}
          </pre>
        )}
      </div>
    )
  }

  return (
    <div className="rounded-2xl border border-line bg-white">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-page/70 px-4 py-2 text-xs">
        <div className="flex items-center gap-1.5">
          <span className="font-semibold text-muted">Zoom:</span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.6, Number((z - 0.15).toFixed(2))))}
            className="rounded-lg border border-line bg-white px-2 py-1 font-bold hover:bg-brand-soft"
          >
            −
          </button>
          <span className="w-11 text-center font-semibold">{Math.round(zoom * 100)}%</span>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(2.0, Number((z + 0.15).toFixed(2))))}
            className="rounded-lg border border-line bg-white px-2 py-1 font-bold hover:bg-brand-soft"
          >
            +
          </button>
          {zoom !== 1 && (
            <button
              type="button"
              onClick={() => setZoom(1)}
              className="rounded-lg border border-line bg-white px-2 py-1 text-muted hover:text-ink"
            >
              Reset
            </button>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowCode((v) => !v)}
            className="rounded-lg border border-line bg-white px-2.5 py-1 font-semibold text-muted hover:text-ink"
          >
            {showCode ? 'Hide code' : 'Code'}
          </button>
          <button
            type="button"
            onClick={downloadSvg}
            disabled={!svg}
            className="rounded-lg border border-brand bg-brand-soft px-3 py-1 font-semibold text-brand hover:bg-brand hover:text-white disabled:opacity-40"
          >
            ⬇ Download SVG
          </button>
        </div>
      </div>

      <div className="overflow-auto p-5">
        {!svg ? (
          <p className="py-10 text-center text-sm text-muted">Drawing visual diagram...</p>
        ) : (
          <div
            className="flex justify-center transition-transform"
            style={{ transform: `scale(${zoom})`, transformOrigin: 'top center' }}
            dangerouslySetInnerHTML={{ __html: svg }}
          />
        )}
      </div>

      {showCode && (
        <pre className="border-t border-line bg-page p-4 text-xs overflow-x-auto text-ink">
          {code}
        </pre>
      )}
    </div>
  )
}
