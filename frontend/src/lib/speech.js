const URDU_REGEX = /[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/

export function getSpeechRecognition() {
  if (typeof window === 'undefined') return null
  return window.SpeechRecognition || window.webkitSpeechRecognition || null
}

export function isSpeechRecognitionSupported() {
  return Boolean(getSpeechRecognition())
}

export function isSpeechSynthesisSupported() {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof window.SpeechSynthesisUtterance !== 'undefined'
  )
}

export function detectSpeechLang(text) {
  return URDU_REGEX.test(text || '') ? 'ur-PK' : 'en-US'
}

export function cleanForSpeech(text) {
  return String(text || '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/[#_`]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

export function stopSpeaking() {
  if (isSpeechSynthesisSupported()) {
    window.speechSynthesis.cancel()
  }
}

export function speakText(text, { onStart, onEnd, onError } = {}) {
  if (!isSpeechSynthesisSupported()) return false
  const cleaned = cleanForSpeech(text)
  if (!cleaned) return false

  window.speechSynthesis.cancel()

  const lang = detectSpeechLang(cleaned)
  const utterance = new window.SpeechSynthesisUtterance(cleaned)
  utterance.lang = lang

  const voices = window.speechSynthesis.getVoices?.() || []
  const prefix = lang.split('-')[0].toLowerCase()
  const voice =
    voices.find((v) => v.lang?.toLowerCase() === lang.toLowerCase()) ||
    voices.find((v) => v.lang?.toLowerCase().startsWith(prefix))
  if (voice) {
    utterance.voice = voice
  }

  utterance.onstart = () => onStart?.()
  utterance.onend = () => onEnd?.()
  utterance.onerror = () => onError?.()

  window.speechSynthesis.speak(utterance)
  return true
}

export function speechErrorMessage(errorCode) {
  switch (errorCode) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'Microphone permission was denied. Allow microphone access in your browser to use voice.'
    case 'no-speech':
      return 'No speech was detected. Please try speaking again.'
    case 'audio-capture':
      return 'No microphone was found on this device.'
    case 'network':
      return 'Speech recognition needs a working internet connection in your browser.'
    case 'aborted':
      return ''
    default:
      return 'Voice recognition stopped unexpectedly. Please try again.'
  }
}

export const VOICE_COMMANDS_HINT =
  'dashboard, library, ask AI, chat, quizzes, flashcards, plans'

export function matchNavCommand(rawTranscript) {
  const text = String(rawTranscript || '')
    .toLowerCase()
    .replace(/[^\w\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

  if (!text) return null

  const rules = [
    { match: /\b(dashboard|home)\b/, path: '/dashboard', label: 'Dashboard' },
    { match: /\b(library|documents|docs)\b/, path: '/library', label: 'Library' },
    { match: /\b(ask\s*ai|chat|ask)\b/, path: '/chat', label: 'Ask AI' },
    { match: /\b(quizzes|quiz)\b/, path: '/quizzes', label: 'Quizzes' },
    { match: /\b(flashcards|flashcard|cards)\b/, path: '/flashcards', label: 'Flashcards' },
    { match: /\b(plans|plan|pricing)\b/, path: '/plans', label: 'Plans' },
  ]

  for (const rule of rules) {
    if (rule.match.test(text)) {
      return { path: rule.path, label: rule.label }
    }
  }
  return null
}
