import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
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
  const [feedback, setFeedback] = useState(null)
  const [speaking, setSpeaking] = useState(false)
  const [liveTranscript, setLiveTranscript] = useState('')

  const enabledRef = useRef(false)
  const modeRef = useRef('command')
  const langRef = useRef('en-US')
  const recognitionRef = useRef(null)
  const activeLangRef = useRef('en-US')
  const restartTimerRef = useRef(null)
  const speakingTimerRef = useRef(null)
  const dictationTargetRef = useRef(null)
  const pendingDictationRef = useRef(false)
  const baseTextRef = useRef('')
  const pathnameRef = useRef(location.pathname)

  useEffect(() => {
    pathnameRef.current = location.pathname
  }, [location.pathname])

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
      modeRef.current = 'dictation'
      setMode('dictation')
      setFeedback({
        kind: 'success',
        text: 'Typing mode ON — speak your question, then say "send" (or "stop typing").',
      })
    }
    return () => {
      if (dictationTargetRef.current === target) {
        dictationTargetRef.current = null
        if (modeRef.current === 'dictation') {
          modeRef.current = 'command'
          setMode('command')
        }
      }
    }
  }, [])

  const pulseSpeaking = useCallback((transcript = '') => {
    setSpeaking(true)
    if (transcript) setLiveTranscript(transcript)
    if (speakingTimerRef.current) clearTimeout(speakingTimerRef.current)
    speakingTimerRef.current = setTimeout(() => {
      setSpeaking(false)
      setLiveTranscript('')
    }, 950)
  }, [])

  const stopVoice = useCallback(() => {
    enabledRef.current = false
    setEnabled(false)
    setSpeaking(false)
    setLiveTranscript('')
    modeRef.current = 'command'
    setMode('command')
    pendingDictationRef.current = false
    if (restartTimerRef.current) {
      clearTimeout(restartTimerRef.current)
      restartTimerRef.current = null
    }
    if (speakingTimerRef.current) {
      clearTimeout(speakingTimerRef.current)
      speakingTimerRef.current = null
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

    const desiredLang = modeRef.current === 'dictation' ? langRef.current : 'en-US'
    const recognition = new Recognition()
    recognition.lang = desiredLang
    recognition.continuous = true
    recognition.interimResults = true
    recognitionRef.current = recognition
    activeLangRef.current = desiredLang

    let lastFinalIdx = -1

    recognition.onspeechstart = () => {
      pulseSpeaking()
    }

    recognition.onspeechend = () => {
      setSpeaking(false)
    }

    recognition.onresult = (event) => {
      let finalChunk = ''
      let interimChunk = ''

      for (let i = 0; i < event.results.length; i += 1) {
        const res = event.results[i]
        const piece = res[0]?.transcript || ''
        if (res.isFinal) {
          if (i > lastFinalIdx) {
            finalChunk += `${piece} `
            lastFinalIdx = i
          }
        } else {
          interimChunk += `${piece} `
        }
      }

      const interimText = interimChunk.replace(/\s+/g, ' ').trim()
      const finalText = finalChunk.replace(/\s+/g, ' ').trim()
      if (interimText || finalText) {
        pulseSpeaking(interimText || finalText)
      }

      // Live typing preview while speaking in dictation mode
      if (modeRef.current === 'dictation' && dictationTargetRef.current && interimText && !finalText) {
        const preview = [baseTextRef.current, interimText].filter(Boolean).join(' ').trim()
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
      const startMatch = START_TYPING_RE.exec(finalText)
      if (startMatch) {
        const trailingSpeech = finalText.slice(startMatch.index + startMatch[0].length).trim()
        if (dictationTargetRef.current) {
          const existing = (dictationTargetRef.current.getText?.() || '').trim()
          const nextCombined = [existing, trailingSpeech].filter(Boolean).join(' ').trim()
          baseTextRef.current = nextCombined
          if (trailingSpeech) {
            dictationTargetRef.current.setText(nextCombined)
          }
          dictationTargetRef.current.focusInput?.()
          modeRef.current = 'dictation'
          setMode('dictation')
          setFeedback({
            kind: 'success',
            text: trailingSpeech
              ? `Typing mode ON — typed "${trailingSpeech}". Keep speaking, then say "send".`
              : 'Typing mode ON — speak your question, then say "send".',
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
        if (pathnameRef.current !== nav.path) {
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
      }
    }

    recognition.onend = () => {
      recognitionRef.current = null
      setSpeaking(false)
      if (enabledRef.current) {
        restartTimerRef.current = setTimeout(() => {
          startRecognitionCycle()
        }, 180)
      }
    }

    try {
      recognition.start()
    } catch {
      restartTimerRef.current = setTimeout(() => {
        if (enabledRef.current) startRecognitionCycle()
      }, 450)
    }
  }, [navigate, pulseSpeaking, stopVoice])

  const startVoice = useCallback(() => {
    if (!supported) return
    stopSpeaking()
    enabledRef.current = true
    setEnabled(true)
    modeRef.current = 'command'
    setMode('command')
    setFeedback({
      kind: 'info',
      text: 'Hands-free Voice ON — say a page (e.g. "general ai", "library", "past papers"), "start typing", or "stop voice".',
    })
    startRecognitionCycle()
  }, [supported, startRecognitionCycle])

  const toggleVoice = useCallback(() => {
    if (enabledRef.current) stopVoice()
    else startVoice()
  }, [startVoice, stopVoice])

  const setDictationMode = useCallback(
    (active) => {
      if (!enabledRef.current && active) {
        startVoice()
      }
      if (active && dictationTargetRef.current) {
        baseTextRef.current = (dictationTargetRef.current.getText?.() || '').trim()
        dictationTargetRef.current.focusInput?.()
      }
      modeRef.current = active ? 'dictation' : 'command'
      setMode(modeRef.current)
      if (active) {
        setFeedback({
          kind: 'success',
          text: 'Typing mode ON — speak your question, then say "send" (or "stop typing").',
        })
      }
    },
    [startVoice]
  )

  // Only restart recognition when the active mic language actually needs to change (e.g. en-US <-> ur-PK)
  useEffect(() => {
    if (!enabledRef.current || !recognitionRef.current) return
    const desiredLang = mode === 'dictation' ? voiceLang : 'en-US'
    if (activeLangRef.current !== desiredLang) {
      try {
        recognitionRef.current.stop()
      } catch {
        // Ignore
      }
    }
  }, [mode, voiceLang])

  useEffect(() => {
    return () => {
      enabledRef.current = false
      if (restartTimerRef.current) clearTimeout(restartTimerRef.current)
      if (speakingTimerRef.current) clearTimeout(speakingTimerRef.current)
      try {
        recognitionRef.current?.abort?.()
      } catch {
        // Ignore
      }
    }
  }, [])

  const clearFeedback = useCallback(() => setFeedback(null), [])

  const value = useMemo(
    () => ({
      supported,
      enabled,
      mode,
      speaking,
      liveTranscript,
      voiceLang,
      setVoiceLang,
      feedback,
      clearFeedback,
      startVoice,
      stopVoice,
      toggleVoice,
      registerDictationTarget,
      setDictationMode,
    }),
    [
      supported,
      enabled,
      mode,
      speaking,
      liveTranscript,
      voiceLang,
      feedback,
      clearFeedback,
      startVoice,
      stopVoice,
      toggleVoice,
      registerDictationTarget,
      setDictationMode,
    ]
  )

  return <VoiceContext.Provider value={value}>{children}</VoiceContext.Provider>
}

export const useVoice = () => useContext(VoiceContext)
