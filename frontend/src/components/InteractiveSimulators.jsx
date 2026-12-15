import { useMemo, useState } from 'react'
import MiniVideoPlayer from './MiniVideoPlayer.jsx'

const MASTER_PRESETS = [
  { label: 'Merge Sort: 2T(n/2) + n', a: 2, b: 2, k: 1 },
  { label: 'Binary Search: T(n/2) + 1', a: 1, b: 2, k: 0 },
  { label: 'Strassen: 7T(n/2) + n²', a: 7, b: 2, k: 2 },
  { label: 'Karatsuba: 3T(n/2) + n', a: 3, b: 2, k: 1 },
  { label: 'Case 3: 2T(n/2) + n²', a: 2, b: 2, k: 2 },
]

function buildMasterTheoremStoryboard(a, b, k) {
  const safeA = Math.max(1, Number(a) || 1)
  const safeB = Math.max(2, Number(b) || 2)
  const safeK = Math.max(0, Number(k) || 0)
  const logba = Math.log(safeA) / Math.log(safeB)
  const logbaStr = Number.isInteger(Number(logba.toFixed(2)))
    ? String(Math.round(logba))
    : logba.toFixed(2)
  const fStr = safeK === 0 ? '1' : safeK === 1 ? 'n' : `n^${safeK}`
  const nLogStr = logba === 0 ? '1' : logba === 1 ? 'n' : `n^${logbaStr}`

  let caseName = ''
  let comparison = ''
  let finalAnswer = ''
  let whyText = ''

  if (Math.abs(safeK - logba) < 0.01) {
    caseName = 'Case 2 (Balanced Work)'
    comparison = `f(n) = Θ(${fStr})  ==  n^(log_b a) = ${nLogStr}`
    finalAnswer = logba === 0 ? 'Θ(log n)' : `Θ(${nLogStr} log n)`
    whyText = 'Work is equal at every recursion level, so multiply by log n levels.'
  } else if (safeK < logba) {
    caseName = 'Case 1 (Leaf-Heavy)'
    comparison = `f(n) = ${fStr}  <  n^(log_b a) = ${nLogStr}`
    finalAnswer = `Θ(${nLogStr})`
    whyText = 'Recursion leaves dominate total runtime, so n^(log_b a) wins.'
  } else {
    caseName = 'Case 3 (Root-Heavy)'
    comparison = `f(n) = ${fStr}  >  n^(log_b a) = ${nLogStr}`
    finalAnswer = `Θ(${fStr})`
    whyText = 'Combine work f(n) at the root dominates (regularity condition holds).'
  }

  return {
    title: `Master Theorem Exam Solution: T(n) = ${safeA}T(n/${safeB}) + Θ(${fStr})`,
    subtitle: `${caseName} → ${finalAnswer}`,
    language: 'english',
    scenes: [
      {
        step: 1,
        heading: 'Identify a, b, and f(n)',
        visual_type: 'formula_steps',
        visual_data: {
          steps: [
            { label: 'Given Recurrence', expr: `T(n) = ${safeA}·T(n / ${safeB}) + Θ(${fStr})`, highlight: true },
            { label: 'Parameters', expr: `a = ${safeA},   b = ${safeB},   f(n) = ${fStr}`, note: 'a ≥ 1, b > 1' },
          ],
        },
        caption: `Read off a = ${safeA} subproblems, each of size n/${safeB}, with combine cost f(n) = ${fStr}.`,
        narration: `Step 1. Look at the recurrence T of n equals ${safeA} T of n over ${safeB} plus ${fStr}. We have a equals ${safeA}, b equals ${safeB}, and f of n equals ${fStr}.`,
        duration_sec: 6,
      },
      {
        step: 2,
        heading: 'Compute Critical Exponent n^(log_b a)',
        visual_type: 'formula_steps',
        visual_data: {
          steps: [
            { label: 'Formula', expr: `log_b(a) = log_${safeB}(${safeA}) = ${logbaStr}` },
            { label: 'Critical Term', expr: `n^(log_${safeB} ${safeA}) = ${nLogStr}`, highlight: true, note: 'Leaf work' },
          ],
        },
        caption: `The watershed term n^(log_b a) evaluates to ${nLogStr}.`,
        narration: `Step 2. Compute log base ${safeB} of ${safeA}, which gives ${logbaStr}. So our critical watershed function is ${nLogStr}.`,
        duration_sec: 6,
      },
      {
        step: 3,
        heading: 'Compare f(n) vs n^(log_b a)',
        visual_type: 'formula_steps',
        visual_data: {
          steps: [
            { label: 'Compare Exponents', expr: comparison, highlight: true },
            { label: 'Matched Case', expr: caseName, note: whyText },
          ],
        },
        caption: `${comparison} → matches ${caseName}.`,
        narration: `Step 3. Compare f of n with ${nLogStr}. This matches ${caseName}. ${whyText}`,
        duration_sec: 7,
      },
      {
        step: 4,
        heading: 'Final Exam Answer',
        visual_type: 'formula_steps',
        visual_data: {
          steps: [
            { label: 'Recurrence', expr: `T(n) = ${safeA}T(n/${safeB}) + Θ(${fStr})` },
            { label: 'Final Complexity', expr: `T(n) = ${finalAnswer}`, highlight: true, note: 'Box this in exam!' },
          ],
        },
        caption: `Final Answer: T(n) = ${finalAnswer}. Always state a, b, log_b(a), and the Case for full marks!`,
        narration: `Final step. By Master Theorem ${caseName}, the time complexity is ${finalAnswer}. Write a, b, log base b of a, and the case clearly for full exam marks.`,
        duration_sec: 6,
      },
    ],
  }
}

function MasterTheoremSim() {
  const [a, setA] = useState(2)
  const [b, setB] = useState(2)
  const [k, setK] = useState(1)

  const storyboard = useMemo(() => buildMasterTheoremStoryboard(a, b, k), [a, b, k])

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-line bg-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-extrabold text-[#000047]">
              📐 Master Theorem Live Video Solver
            </h3>
            <p className="text-xs text-muted">
              Pick a classic DAA recurrence or enter your own a, b, k — then hit Play Video!
            </p>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap gap-2">
          {MASTER_PRESETS.map((p) => (
            <button
              key={p.label}
              type="button"
              onClick={() => {
                setA(p.a)
                setB(p.b)
                setK(p.k)
              }}
              className="rounded-full border border-line bg-page px-3 py-1 text-xs font-semibold text-ink hover:border-brand hover:bg-brand-soft hover:text-brand"
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="mt-4 grid max-w-lg grid-cols-3 gap-3">
          <label className="text-xs font-bold text-[#000047]">
            a (subproblems)
            <input
              type="number"
              min="1"
              max="64"
              value={a}
              onChange={(e) => setA(Number(e.target.value) || 1)}
              className="mt-1 w-full rounded-xl border border-line bg-white px-3 py-2 text-sm outline-none focus:border-brand"
            />
          </label>
          <label className="text-xs font-bold text-[#000047]">
            b (divide factor)
            <input
              type="number"
              min="2"
              max="16"
              value={b}
              onChange={(e) => setB(Number(e.target.value) || 2)}
              className="mt-1 w-full rounded-xl border border-line bg-white px-3 py-2 text-sm outline-none focus:border-brand"
            />
          </label>
          <label className="text-xs font-bold text-[#000047]">
            k in f(n) = n^k
            <input
              type="number"
              min="0"
              max="6"
              step="0.5"
              value={k}
              onChange={(e) => setK(Number(e.target.value) || 0)}
              className="mt-1 w-full rounded-xl border border-line bg-white px-3 py-2 text-sm outline-none focus:border-brand"
            />
          </label>
        </div>
      </div>

      <MiniVideoPlayer storyboard={storyboard} />
    </div>
  )
}

function StackQueueSim() {
  const [kind, setKind] = useState('stack')
  const [items, setItems] = useState(['10', '25', '40'])
  const [val, setVal] = useState('')
  const [log, setLog] = useState('Ready! Try pushing or popping values to see how it works.')

  function addItem(e) {
    e?.preventDefault()
    const v = (val.trim() || String(Math.floor(Math.random() * 90) + 10)).slice(0, 12)
    if (items.length >= 8) {
      setLog('Overflow check: simulator holds up to 8 items so it stays easy to see.')
      return
    }
    setItems((prev) => [...prev, v])
    setVal('')
    setLog(
      kind === 'stack'
        ? `PUSH(${v}) → placed on TOP in O(1) time. Last In, First Out (LIFO).`
        : `ENQUEUE(${v}) → added at REAR in O(1) time. First In, First Out (FIFO).`
    )
  }

  function removeItem() {
    if (!items.length) {
      setLog('Underflow! The structure is empty.')
      return
    }
    if (kind === 'stack') {
      const removed = items[items.length - 1]
      setItems((prev) => prev.slice(0, -1))
      setLog(`POP() → removed "${removed}" from TOP in O(1) time.`)
    } else {
      const removed = items[0]
      setItems((prev) => prev.slice(1))
      setLog(`DEQUEUE() → removed "${removed}" from FRONT in O(1) time.`)
    }
  }

  return (
    <div className="rounded-3xl border border-line bg-card p-6 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-base font-extrabold text-[#000047]">
            🧱 Stack (LIFO) &amp; Queue (FIFO) Live Working
          </h3>
          <p className="text-xs text-muted">
            Don&apos;t read a long paragraph — push, pop, enqueue, and watch pointers move live.
          </p>
        </div>
        <div className="inline-flex rounded-xl border border-line bg-page p-1 text-xs font-bold">
          <button
            type="button"
            onClick={() => setKind('stack')}
            className={`rounded-lg px-3.5 py-1.5 ${
              kind === 'stack' ? 'bg-brand text-white' : 'text-ink'
            }`}
          >
            Stack (LIFO)
          </button>
          <button
            type="button"
            onClick={() => setKind('queue')}
            className={`rounded-lg px-3.5 py-1.5 ${
              kind === 'queue' ? 'bg-brand text-white' : 'text-ink'
            }`}
          >
            Queue (FIFO)
          </button>
        </div>
      </div>

      <form onSubmit={addItem} className="mt-4 flex flex-wrap gap-2">
        <input
          value={val}
          onChange={(e) => setVal(e.target.value)}
          placeholder="Value (or leave empty for random)"
          className="w-56 rounded-xl border border-line bg-white px-3.5 py-2 text-sm outline-none focus:border-brand"
        />
        <button
          type="submit"
          className="rounded-xl bg-brand px-4 py-2 text-xs font-bold text-white hover:bg-brand-dark"
        >
          {kind === 'stack' ? '+ Push (Top)' : '+ Enqueue (Rear)'}
        </button>
        <button
          type="button"
          onClick={removeItem}
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-2 text-xs font-bold text-red-700 hover:bg-red-100"
        >
          {kind === 'stack' ? '− Pop (Top)' : '− Dequeue (Front)'}
        </button>
        <button
          type="button"
          onClick={() => {
            setItems(['10', '25', '40'])
            setLog('Reset to [10, 25, 40].')
          }}
          className="rounded-xl border border-line bg-page px-3.5 py-2 text-xs font-semibold text-muted hover:text-ink"
        >
          Reset
        </button>
      </form>

      <div className="mt-6 flex min-h-[14rem] flex-col items-center justify-center rounded-2xl bg-gradient-to-br from-[#000047] to-[#000075] p-6 text-white">
        {items.length === 0 ? (
          <p className="text-sm font-semibold text-blue-200">Empty — add an element above!</p>
        ) : kind === 'stack' ? (
          <div className="flex w-56 flex-col-reverse gap-2 rounded-b-2xl border-x-4 border-b-4 border-white/40 bg-white/5 p-3">
            {items.map((item, idx) => (
              <div
                key={`${item}-${idx}`}
                className={`flex items-center justify-between rounded-xl px-4 py-2 font-mono text-sm font-extrabold transition-all ${
                  idx === items.length - 1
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
        ) : (
          <div className="flex flex-wrap items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-white/30 bg-white/5 p-4">
            <span className="text-xs font-bold text-emerald-300">FRONT →</span>
            {items.map((item, idx) => (
              <div
                key={`${item}-${idx}`}
                className={`rounded-xl px-4 py-3 font-mono text-sm font-extrabold ${
                  idx === 0
                    ? 'bg-emerald-400 text-[#000047]'
                    : idx === items.length - 1
                      ? 'bg-amber-400 text-[#000047]'
                      : 'bg-white text-[#000047]'
                }`}
              >
                {item}
              </div>
            ))}
            <span className="text-xs font-bold text-amber-300">← REAR</span>
          </div>
        )}
        <p className="mt-4 rounded-xl bg-black/30 px-4 py-2 text-center text-xs font-semibold text-blue-100">
          {log}
        </p>
      </div>
    </div>
  )
}

function SortingSim() {
  const initialArr = [42, 18, 65, 29, 11, 53]
  const steps = useMemo(() => {
    const a = [...initialArr]
    const frames = [
      {
        step: 1,
        heading: 'Starting Unsorted Array',
        visual_type: 'array_bars',
        visual_data: { values: [...a], active_indices: [], sorted_indices: [], status: 'Initial unsorted array' },
        caption: 'Bubble Sort compares adjacent elements and bubbles the largest value to the end each pass.',
        narration: 'Here is our unsorted array. Bubble Sort compares neighbors and swaps them if the left element is larger.',
        duration_sec: 4,
      },
    ]
    const sorted = []
    let stepNum = 2
    for (let i = 0; i < a.length - 1; i += 1) {
      for (let j = 0; j < a.length - 1 - i; j += 1) {
        const swapped = a[j] > a[j + 1]
        const beforeA = a[j]
        const beforeB = a[j + 1]
        if (swapped) {
          ;[a[j], a[j + 1]] = [a[j + 1], a[j]]
        }
        if (swapped || stepNum <= 4) {
          frames.push({
            step: stepNum,
            heading: swapped ? `Swap ${beforeA} and ${beforeB}` : `Keep ${beforeA} ≤ ${beforeB}`,
            visual_type: 'array_bars',
            visual_data: {
              values: [...a],
              active_indices: [j, j + 1],
              sorted_indices: [...sorted],
              status: swapped
                ? `${beforeA} > ${beforeB} → swapped!`
                : `${beforeA} ≤ ${beforeB} → already in order`,
            },
            caption: swapped
              ? `Swapped ${beforeA} and ${beforeB} so the larger value moves right.`
              : `${beforeA} is already less than or equal to ${beforeB}, no swap needed.`,
            narration: swapped
              ? `${beforeA} is greater than ${beforeB}, so we swap them.`
              : `${beforeA} is less than or equal to ${beforeB}, so we keep them in place.`,
            duration_sec: 3,
          })
          stepNum += 1
        }
      }
      sorted.push(a.length - 1 - i)
    }
    sorted.push(0)
    frames.push({
      step: stepNum,
      heading: 'Sorted! — O(n²) Worst Case',
      visual_type: 'array_bars',
      visual_data: {
        values: [...a],
        active_indices: [],
        sorted_indices: a.map((_, i) => i),
        status: 'All elements sorted in ascending order!',
      },
      caption: 'Every pass locked the next largest element into place. Time complexity: O(n²).',
      narration: 'All elements are now sorted in ascending order! Bubble sort takes big O of n squared time in the worst case.',
      duration_sec: 4,
    })
    return {
      title: 'Bubble Sort — Step-by-Step Animated Execution',
      subtitle: 'Watch adjacent comparisons & swaps live',
      language: 'english',
      scenes: frames.slice(0, 12),
    }
  }, [])

  return <MiniVideoPlayer storyboard={steps} />
}

export default function InteractiveSimulators() {
  const [sim, setSim] = useState('master')

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setSim('master')}
          className={`rounded-xl px-4 py-2 text-xs font-bold transition ${
            sim === 'master'
              ? 'bg-brand text-white'
              : 'border border-line bg-card text-ink hover:bg-brand-soft'
          }`}
        >
          📐 Master Theorem Video Solver
        </button>
        <button
          type="button"
          onClick={() => setSim('stack_queue')}
          className={`rounded-xl px-4 py-2 text-xs font-bold transition ${
            sim === 'stack_queue'
              ? 'bg-brand text-white'
              : 'border border-line bg-card text-ink hover:bg-brand-soft'
          }`}
        >
          🧱 Stack &amp; Queue Live Simulator
        </button>
        <button
          type="button"
          onClick={() => setSim('sorting')}
          className={`rounded-xl px-4 py-2 text-xs font-bold transition ${
            sim === 'sorting'
              ? 'bg-brand text-white'
              : 'border border-line bg-card text-ink hover:bg-brand-soft'
          }`}
        >
          📊 Sorting Algorithm Visualizer
        </button>
      </div>

      {sim === 'master' && <MasterTheoremSim />}
      {sim === 'stack_queue' && <StackQueueSim />}
      {sim === 'sorting' && <SortingSim />}
    </div>
  )
}
