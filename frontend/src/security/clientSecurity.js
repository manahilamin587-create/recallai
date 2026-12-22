/**
 * Client-Side Security Layers (Browser Defense-in-Depth)
 *
 * Layer 1 - Session & Token Guard: validates JWT structure/expiry and clears storage on logout.
 * Layer 2 - Input & Credential Policy: enforces email format, password complexity, and bounded inputs.
 * Layer 3 - XSS & Output Sanitization: blocks unsafe protocols (javascript:, data:) and sanitizes SVGs via DOMPurify.
 * Layer 4 - Safe Storage & Error Handling: guards localStorage against malformed JSON payloads.
 */

import { safeExternalUrl, sanitizeSvg } from '../lib/safeUrl'

export { safeExternalUrl, sanitizeSvg }

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

export function isValidEmail(email) {
  return EMAIL_RE.test(String(email || '').trim())
}

export function isJwtActive(token) {
  if (!token || typeof token !== 'string') return false
  const parts = token.split('.')
  if (parts.length !== 3) return false
  try {
    const payload = JSON.parse(atob(parts[1].replace(/-/g, '+').replace(/_/g, '/')))
    if (typeof payload.exp === 'number' && payload.exp * 1000 <= Date.now()) {
      return false
    }
    return Boolean(payload.sub)
  } catch {
    return false
  }
}

export function validatePasswordStrength(password) {
  const pw = String(password || '')
  if (pw.length < 8) {
    return { ok: false, message: 'Password must be at least 8 characters long.' }
  }
  if (!/[A-Za-z]/.test(pw) || !/\d/.test(pw)) {
    return {
      ok: false,
      message: 'Use at least one letter and one number for a stronger password.',
    }
  }
  return { ok: true, message: '' }
}

export function sanitizeTextInput(value, maxLen = 500) {
  let out = ''
  for (const ch of String(value || '')) {
    const code = ch.charCodeAt(0)
    if (code >= 32 && code !== 127) {
      out += ch
    } else if (code === 9 || code === 10 || code === 13) {
      out += ch
    }
    if (out.length >= maxLen) break
  }
  return out
}

export function clearClientSession() {
  try {
    localStorage.removeItem('recallai_tutor_history_v1')
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith('sb-') || key.includes('supabase.auth')) {
        localStorage.removeItem(key)
      }
    }
    sessionStorage.clear()
  } catch {
    // Ignore storage access errors
  }
}
