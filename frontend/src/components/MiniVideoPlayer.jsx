import { useEffect, useRef, useState } from 'react'
import { isSpeechSynthesisSupported, speakText, stopSpeaking } from '../lib/speech'

function SceneStage({ scene }) {
  const { visual_type: vtype, visual_data: vdata = {} } = scene

  if (vtype === 'formula_steps') {
    const steps = Array.isArray(vdata.steps) ? vdata.steps : []
    return (
      <div className="mx-auto w-full max-w-2xl space-y-3">
        {steps.map((s, idx) => (
          <div
            key={idx}
            className={`rounded-2xl border px-5 py-3.5 transition-all duration-300 ${
              s.highlight
                ? 'scale-[1.01] border-amber-300 bg-amber-400/15 shadow-lg shadow-amber-500/10'
                : 'border-white/15 bg-white/10'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-blue-200">
                {s.label || `Step ${idx + 1}`}
              </span>
              {s.note && (
                <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-semibold text-amber-200">
                  {s.note}
                </span>
              )}
            </div>
            <p className="mt-1.5 font-mono text-base font-extrabold text-white sm:text-lg">
              {s.expr}
            </p>
          </div>
        ))}
      </div>
    )
  }

  if (vtype === 'array_bars') {
    const values = Array.isArray(vdata.values) ? vdata.values : []
    const active = new Set(Array.isArray(vdata.active_indices) ? vdata.active_indices : [])
    const sorted = new Set(Array.isArray(vdata.sorted_indices) ? vdata.sorted_indices : [])
    const maxVal = Math.max(...values.map((v) => Math.abs(Number(v)) || 1), 1)
    return (
      <div className="w-full max-w-2xl">
        <div className="flex h-44 items-end justify-center gap-3 px-4">
          {values.map((val, idx) => {
            const num = Math.abs(Number(val)) || 1
            const heightPx = Math.max(32, Math.round((num / maxVal) * 140))
            const color = active.has(idx)
              ? 'bg-amber-400 text-[#000047] ring-2 ring-amber-200 scale-105'
              : sorted.has(idx)
                ? 'bg-emerald-400 text-[#000047]'
                : 'bg-blue-300/90 text-[#000047]'
            return (
              <div key={idx} className="flex flex-col items-center gap-1.5">
                <div
                  className={`flex w-12 items-start justify-center rounded-t-xl pt-2 text-xs font-extrabold transition-all duration-300 ${color}`}
                  style={{ height: `${heightPx}px` }}
                >
                  {val}
                </div>
                <span className="font-mono text-[10px] text-blue-200">[{idx}]</span>
              </div>
            )
          })}
        </div>
        {vdata.status && (
          <p className="mt-4 text-center text-sm font-bold text-amber-300">{vdata.status}</p>
        )}
      </div>
    )
  }

  if (vtype === 'stack_queue') {
    const isQueue = String(vdata.structure || '').toLowerCase() === 'queue'
    const items = Array.isArray(vdata.items) ? vdata.items : []
    const hi = vdata.highlight_index
    return (
      <div className="flex w-full max-w-2xl flex-col items-center">
        {vdata.operation && (
          <span className="mb-4 rounded-full bg-amber-400 px-4 py-1 text-xs font-extrabold text-[#000047]">
            {vdata.operation}
          </span>
        )}
        {isQueue ? (
          <div className="flex flex-wrap items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-white/30 bg-white/5 p-4">
            <span className="text-xs font-bold text-emerald-300">FRONT →</span>
            {items.map((item, idx) => (
              <div
                key={idx}
                className={`rounded-xl px-4 py-3 font-mono text-sm font-extrabold transition-all duration-300 ${
                  idx === hi
                    ? 'scale-105 bg-amber-400 text-[#000047] shadow-lg'
                    : 'bg-white text-[#000047]'
                }`}
              >
                {item}
              </div>
            ))}
            <span className="text-xs font-bold text-sky-300">← REAR</span>
          </div>
        ) : (
          <div className="flex w-52 flex-col-reverse gap-2 rounded-b-2xl border-x-4 border-b-4 border-white/40 bg-white/5 p-3">
            {items.map((item, idx) => (
              <div
                key={idx}
                className={`flex items-center justify-between rounded-xl px-4 py-2.5 font-mono text-sm font-extrabold transition-all duration-300 ${
                  idx === hi || idx === items.length - 1
                    ? 'bg-amber-400 text-[#000047] shadow-md'
                    : 'bg-white text-[#000047]'
                }`}
              >
                <span>{item}</span>
                {idx === items.length - 1 && (
                  <span className="text-[10px] font-black uppercase">← TOP</span>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    )
  }

  if (vtype === 'linked_list') {
    const nodes = Array.isArray(vdata.nodes) ? vdata.nodes : []
    const active = vdata.active_index
    return (
      <div className="flex w-full max-w-3xl flex-wrap items-center justify-center gap-2">
        <span className="rounded-lg bg-emerald-400 px-2.5 py-1 text-xs font-extrabold text-[#000047]">
          HEAD →
        </span>
        {nodes.map((val, idx) => (
          <div key={idx} className="flex items-center gap-2">
            <div
              className={`flex overflow-hidden rounded-xl border-2 transition-all duration-300 ${
                idx === active
                  ? 'scale-105 border-amber-300 bg-amber-400 text-[#000047] shadow-lg'
                  : 'border-white/30 bg-white text-[#000047]'
              }`}
            >
              <span className="px-3.5 py-2.5 font-mono text-sm font-extrabold">{val}</span>
              <span className="border-l border-[#000047]/20 bg-[#000047]/10 px-2 py-2.5 text-xs font-bold">
                •
              </span>
            </div>
            <span className="text-lg font-bold text-blue-200">→</span>
          </div>
        ))}
        <span className="rounded-lg border border-white/30 bg-white/10 px-3 py-2 font-mono text-xs font-bold text-blue-100">
          NULL
        </span>
        {vdata.pointer_label && (
          <p className="mt-3 w-full text-center text-xs font-bold text-amber-300">
            {vdata.pointer_label}
          </p>
        )}
      </div>
    )
  }

  // Default: concept_flow
  const boxes = Array.isArray(vdata.boxes) ? vdata.boxes : []
  return (
    <div className="flex w-full max-w-3xl flex-wrap items-center justify-center gap-3">
      {boxes.map((b, idx) => (
        <div key={idx} className="flex items-center gap-3">
          <div
            className={`w-48 rounded-2xl border p-4 text-left transition-all duration-300 ${
              b.active
                ? 'scale-105 border-amber-300 bg-amber-400/20 shadow-lg'
                : 'border-white/20 bg-white/10'
            }`}
          >
            <p className="text-sm font-extrabold text-white">{b.title}</p>
            <p className="mt-1 text-xs leading-relaxed text-blue-100/90">{b.detail}</p>
          </div>
          {idx < boxes.length - 1 && (
            <span className="hidden text-xl font-bold text-blue-200 sm:inline">→</span>
          )}
        </div>
      ))}
    </div>
  )
}

export default function MiniVideoPlayer({ storyboard }) {
  const scenes = storyboard?.scenes || []
  const [index, setIndex] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [narrate, setNarrate] = useState(true)
  const timerRef = useRef(null)
  const speechSupported = isSpeechSynthesisSupported()

  const scene = scenes[index]

  useEffect(() => {
    setIndex(0)
    setPlaying(false)
    stopSpeaking()
  }, [storyboard])

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current)
      stopSpeaking()
    }
  }, [])

  useEffect(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current)
      timerRef.current = null
    }
    stopSpeaking()

    if (!playing || !scene) return

    const advance = () => {
      if (index + 1 < scenes.length) {
        setIndex((i) => i + 1)
      } else {
        setPlaying(false)
      }
    }

    if (narrate && speechSupported && scene.narration) {
      const started = speakText(scene.narration, {
        language: storyboard.language || 'english',
        onEnd: () => {
          timerRef.current = setTimeout(advance, 900)
        },
        onError: () => {
          timerRef.current = setTimeout(advance, (scene.duration_sec || 7) * 1000)
        },
      })
      if (!started) {
        timerRef.current = setTimeout(advance, (scene.duration_sec || 7) * 1000)
      }
    } else {
      timerRef.current = setTimeout(advance, (scene.duration_sec || 7) * 1000)
    }

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current)
    }
  }, [playing, index, narrate, scene, scenes.length, speechSupported, storyboard?.language])

  if (!scene) return null

  const progressPct = Math.round(((index + 1) / scenes.length) * 100)

  return (
    <div className="overflow-hidden rounded-3xl border border-[#000075]/30 bg-[#000047] text-white shadow-xl">
      {/* Top Cinema Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-6 py-3.5">
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-blue-200">
            🎬 Animated Walkthrough · Scene {index + 1} of {scenes.length}
          </p>
          <h3 className="text-base font-extrabold text-white">{storyboard.title}</h3>
        </div>
        {storyboard.subtitle && (
          <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-blue-100">
            {storyboard.subtitle}
          </span>
        )}
      </div>

      {/* Main 16:9 Stage */}
      <div className="flex min-h-[21rem] flex-col items-center justify-between bg-gradient-to-br from-[#000047] via-[#000066] to-[#000075] px-6 py-7">
        <div className="text-center">
          <span className="inline-block rounded-full bg-white/15 px-3 py-0.5 text-xs font-bold text-amber-300">
            Step {scene.step}: {scene.heading}
          </span>
        </div>

        <div className="my-6 flex w-full flex-1 items-center justify-center">
          <SceneStage scene={scene} />
        </div>

        {/* Video Subtitle Caption Bar */}
        <div className="w-full max-w-3xl rounded-2xl border border-white/15 bg-black/35 px-5 py-3 text-center backdrop-blur-xs">
          <p dir="auto" className="text-sm font-bold text-white">
            {scene.caption}
          </p>
          {scene.narration && (
            <p dir="auto" className="mt-1 text-xs leading-relaxed text-blue-100/85">
              {scene.narration}
            </p>
          )}
        </div>
      </div>

      {/* Timeline Scrubber */}
      <div className="h-1.5 w-full bg-white/15">
        <div
          className="h-1.5 bg-amber-400 transition-all duration-300"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      {/* Player Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-[#000038] px-6 py-3.5">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              if (!playing && index === scenes.length - 1) setIndex(0)
              setPlaying((p) => !p)
            }}
            className="rounded-xl bg-amber-400 px-4 py-2 text-xs font-extrabold text-[#000047] hover:bg-amber-300"
          >
            {playing ? '⏸ Pause' : index === scenes.length - 1 ? '🔄 Replay' : '▶ Play Video'}
          </button>
          <button
            type="button"
            onClick={() => {
              setPlaying(false)
              setIndex((i) => Math.max(0, i - 1))
            }}
            disabled={index === 0}
            className="rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-xs font-semibold text-white hover:bg-white/20 disabled:opacity-40"
          >
            ⏮ Prev
          </button>
          <button
            type="button"
            onClick={() => {
              setPlaying(false)
              setIndex((i) => Math.min(scenes.length - 1, i + 1))
            }}
            disabled={index === scenes.length - 1}
            className="rounded-xl border border-white/20 bg-white/10 px-3 py-2 text-xs font-semibold text-white hover:bg-white/20 disabled:opacity-40"
          >
            Next ⏭
          </button>
        </div>

        {/* Scene dots */}
        <div className="flex items-center gap-1.5">
          {scenes.map((s, idx) => (
            <button
              key={idx}
              type="button"
              title={`Step ${s.step}: ${s.heading}`}
              onClick={() => {
                setPlaying(false)
                setIndex(idx)
              }}
              className={`h-2.5 rounded-full transition-all ${
                idx === index ? 'w-7 bg-amber-400' : 'w-2.5 bg-white/30 hover:bg-white/60'
              }`}
            />
          ))}
        </div>

        {speechSupported && (
          <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-blue-100">
            <input
              type="checkbox"
              checked={narrate}
              onChange={(e) => {
                setNarrate(e.target.checked)
                if (!e.target.checked) stopSpeaking()
              }}
            />
            🔊 Voice Narration
          </label>
        )}
      </div>
    </div>
  )
}
