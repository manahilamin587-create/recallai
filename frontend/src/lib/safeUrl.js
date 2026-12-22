import DOMPurify from 'dompurify'

export function safeExternalUrl(rawUrl) {
  const value = String(rawUrl || '').trim()
  if (!value) return null
  try {
    const parsed = new URL(value)
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString()
    }
    return null
  } catch {
    return null
  }
}

export function sanitizeSvg(rawSvg) {
  const source = String(rawSvg || '').trim()
  if (!source) return ''
  try {
    const clean = DOMPurify.sanitize(source, {
      USE_PROFILES: { svg: true, svgFilters: true },
      FORBID_TAGS: ['script', 'iframe', 'object', 'embed', 'foreignObject'],
      FORBID_ATTR: ['onload', 'onerror', 'onclick', 'onmouseover', 'onfocus'],
    })
    return typeof clean === 'string' ? clean : ''
  } catch {
    return ''
  }
}
