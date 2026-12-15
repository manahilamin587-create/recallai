import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import {
  VOICE_COMMANDS_HINT,
  getSpeechRecognition,
  isSpeechRecognitionSupported,
  matchNavCommand,
  speechErrorMessage,
  stopSpeaking,
} from '../lib/speech'

const VoiceContext = createContext(null)

const STOP_VOICE_RE = /\b(stop\s*voice|voice\s*off|turn\s*off\s*voice|exit\s*voice)\b/i
const START_TYPING_RE = /\b(start\s*typing|start\s*dictating|type\s*now|dictate|start\s*writing)\b/i
const STOP_TYPING_RE = /\b(stop\s*typing|stop\s*dictating|exit\s*typing|cancel\s*typing)\b/i
const CLEAR_TEXT_RE = /^(clear|clear\s*text|erase)$/i
const SEND_END_RE = /\b(send\s*now|ask\s*now|submit\s*now|send|submit|ask\s*it)\s*$/i
const ROMAN_URDU_RE = /\b(roman\s*urdu|urdu\s*mode|switch\s*to\s*urdu)\b/i
const ENGLISH_RE = /\b(english\s*mode|switch\s*to\s*english|reply\s*in\s*english)\b/i

export function VoiceProvider({ children }) {
  const navigate = useNavigate()
  const location = useLocation()
  const supported = isSpeechRecognitionSupported()

  const [enabled, setEnabled] = useState(false)
  const [mode, setMode] = useState('command') // 'command' | 'dictation'
  const [voiceLang, setVoiceLang] = useState('en-US')
  const [feedback, setFeedback] = useState(null) // { kind: 'info'|'success'|'warn', text: string }

  const enabledRef = useRef(false)
  const modeRef = useRef('command')
  const langRef = useRef('en-US')
  const recognitionRef = useRef(null)
  const restartTimerRef = useRef(null)
  const dictationTargetRef = useRef(null)
  const pendingDictationRef = useRef(false)
  const baseTextRef = useRef('')

  useEffect(() => {
    enabledRef.current = enabled
  }, [enabled])

  useEffect(() => {
    modeRef.current = mode
  }, [mode])

  useEffect(() => {
    langRef.current = voiceLang
  }, [voiceLang])

  const registerDictationTarget = useCallback((target) => {
    dictationTargetRef.current = target
    if (target && pendingDictationRef.current && enabledRef.current) {
      pendingDictationRef.current = false
      baseTextRef.current = (target.getText?.() || '').trim()
      target.focusInput?.()
      setMode('dictation')
      modeRef.current = 'dictation'
      setFeedback({
        kind: 'info',
        text: 'Dictation active — speak your question, then say "send" (or "stop typing").',
      })
    }
    return () => {
      if (dictationTargetRef.current === target) {
        dictationTargetRef.current = null
        if (modeRef.current === 'dictation') {
          setMode('command')
          modeRef.current = 'command'
        }
      }
    }
  }, [])

  const stopVoice = useCallback(() => {
    enabledRef.current = false
    setEnabled(false)
    modeRef.current = 'command'
    setMode('command')
    pendingDictationRef.current = false
    if (restartTimerRef.current) {
      clearTimeout(restartTimerRef.current)
      restartTimerRef.current = null
    }
    try {
      recognitionRef.current?.abort?.()
    } catch {
      // Ignore abort errors
    }
    recognitionRef.current = null
    setFeedback(null)
  }, [])

  const startRecognitionCycle = useCallback(() => {
    const Recognition = getSpeechRecognition()
    if (!Recognition || !enabledRef.current) return

    if (restartTimerRef.current) {
      clearTimeout(restartTimerRef.current)
      restartTimerRef.current = null
    }

    const recognition = new Recognition()
    recognition.lang = modeRef.current === 'dictation' ? langRef.current : 'en-US'
    recognition.continuous = false
    recognition.interimResults = true
    recognitionRef.current = recognition

    recognition.onresult = (event) => {
      let finalChunk = ''
      let interimChunk = ''
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const piece = event.results[i][0]?.transcript || ''
        if (event.results[i].isFinal) {
          finalChunk += `${piece} `
        } else {
          interimChunk += `${piece} `
        }
      }

      const live = `${finalChunk}${interimChunk}`.replace(/\s+/g, ' ').trim()
      const finalText = finalChunk.replace(/\s+/g, ' ').trim()

      // Live typing preview while in dictation mode
      if (modeRef.current === 'dictation' && dictationTargetRef.current && live && !finalText) {
        const preview = [baseTextRef.current, live].filter(Boolean).join(' ').trim()
        dictationTargetRef.current.setText(preview)
        return
      }

      if (!finalText) return

      // Global stop voice
      if (STOP_VOICE_RE.test(finalText)) {
        setFeedback({ kind: 'info', text: 'Hands-free voice turned off.' })
        stopVoice()
        return
      }

      // Dictation mode handling
      if (modeRef.current === 'dictation') {
        const target = dictationTargetRef.current
        if (!target) {
          modeRef.current = 'command'
          setMode('command')
          return
        }

        if (STOP_TYPING_RE.test(finalText)) {
          modeRef.current = 'command'
          setMode('command')
          setFeedback({
            kind: 'info',
            text: 'Stopped typing. Back in voice command mode.',
          })
          return
        }

        if (CLEAR_TEXT_RE.test(finalText)) {
          baseTextRef.current = ''
          target.setText('')
          setFeedback({ kind: 'info', text: 'Cleared input box. Keep speaking or say "stop typing".' })
          return
        }

        const wantsSend = SEND_END_RE.test(finalText)
        const cleanedSpeech = wantsSend ? finalText.replace(SEND_END_RE, '').trim() : finalText
        const combined = [baseTextRef.current, cleanedSpeech].filter(Boolean).join(' ').trim()

        if (wantsSend) {
          baseTextRef.current = ''
          target.setText(combined)
          modeRef.current = 'command'
          setMode('command')
          if (combined.length >= 2) {
            setFeedback({ kind: 'success', text: `Sent: "${combined}" — still listening for commands.` })
            target.submit(combined)
          } else {
            setFeedback({ kind: 'warn', text: 'Nothing to send yet. Say "start typing" to dictate.' })
          }
          return
        }

        baseTextRef.current = combined
        target.setText(combined)
        setFeedback({
          kind: 'info',
          text: `Typed "${cleanedSpeech}". Keep speaking, or say "send" to ask.`,
        })
        return
      }

      // Command mode handling
      if (START_TYPING_RE.test(finalText)) {
        if (dictationTargetRef.current) {
          baseTextRef.current = (dictationTargetRef.current.getText?.() || '').trim()
          dictationTargetRef.current.focusInput?.()
          modeRef.current = 'dictation'
          setMode('dictation')
          setFeedback({
            kind: 'success',
            text: 'Typing mode ON — speak your question, then say "send".',
          })
        } else {
          pendingDictationRef.current = true
          setFeedback({
            kind: 'success',
            text: 'Opening Ask From Sources and starting dictation...',
          })
          navigate('/chat')
        }
        return
      }

      if (ROMAN_URDU_RE.test(finalText) && dictationTargetRef.current?.setLanguage) {
        dictationTargetRef.current.setLanguage('roman_urdu')
        setFeedback({ kind: 'success', text: 'Switched reply language to Roman Urdu.' })
        return
      }

      if (ENGLISH_RE.test(finalText) && dictationTargetRef.current?.setLanguage) {
        dictationTargetRef.current.setLanguage('english')
        setFeedback({ kind: 'success', text: 'Switched reply language to English.' })
        return
      }

      const nav = matchNavCommand(finalText)
      if (nav) {
        setFeedback({
          kind: 'success',
          text: `Heard "${finalText}" → ${nav.label}. Still listening (say "start typing" or another page).`,
        })
        if (location.pathname !== nav.path) {
          navigate(nav.path)
        }
        return
      }

      setFeedback({
        kind: 'warn',
        text: `Heard "${finalText}" — not recognized. Try: ${VOICE_COMMANDS_HINT}`,
      })
    }

    recognition.onerror = (event) => {
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed' || event.error === 'audio-capture') {
        const msg = speechErrorMessage(event.error)
        stopVoice()
        setFeedback({ kind: 'warn', text: msg })
        return
      }
      // For no-speech / aborted / network hiccup while enabled, onend will auto-restart gently
    }

    recognition.onend = () => {
      recognitionRef.current = null
      if (enabledRef.current) {
        restartTimerRef.current = setTimeout(() => {
          startRecognitionCycle()
        }, 250)
      }
    }

    try {
      recognition.start()
    } catch {
      restartTimerRef.current = setTimeout(() => {
        if (enabledRef.current) startRecognitionCycle()
      }, 600)
    }
  }, [location.pathname, navigate, stopVoice])

  const startVoice = useCallback(() => {
    if (!supported) return
    stopSpeaking()
    enabledRef.current = true
    setEnabled(true)
    modeRef.current = 'command'
    setMode('command')
    setFeedback({
      kind: 'info',
      text: `Hands-free Voice ON — say a page (e.g. "library", "ask ai", "general ai", "past papers"), "start typing", or "stop voice".`,
    })
    startRecognitionCycle()
  }, [supported, startRecognitionCycle])

  const toggleVoice = useCallback(() => {
    if (enabledRef.current) stopVoice()
    else startVoice()
  }, [startVoice, stopVoice])

  // Restart cycle immediately if mode or language switches while voice is enabled
  useEffect(() => {
    if (!enabledRef.current || !recognitionRef.current) return
    try {
      recognitionRef.current.stop()
    } catch {
      // Ignore
    }
  }, [mode, voiceLang])

  useEffect(() => {
    return () => {
      enabledRef.current = false
      if (restartTimerRef.current) clearTimeout(restartTimerRef.current)
      try {
        recognitionRef.current?.abort?.()
      } catch {
        // Ignore
      }
    }
  }, [])

  return (
    <VoiceContext.Provider
      value={{
        supported,
        enabled,
        mode,
        voiceLang,
        setVoiceLang,
        feedback,
        clearFeedback: () => setFeedback(null),
        startVoice,
        stopVoice,
        toggleVoice,
        registerDictationTarget,
        setDictationMode: (active) => {
          if (!enabledRef.current && active) startVoice()
          if (active && dictationTargetRef.current) {
            baseTextRef.current = (dictationTargetRef.current.getText?.() || '').trim()
            dictationTargetRef.current.focusInput?.()
          }
          modeRef.current = active ? 'dictation' : 'command'
          setMode(modeRef.current)
        },
      }}
    >
      {children}
    </VoiceContext.Provider>
  )
}

export const useVoice = () => useContext(VoiceContext)
