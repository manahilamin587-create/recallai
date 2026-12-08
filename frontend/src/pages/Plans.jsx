import { useEffect, useState } from 'react'
import AppShell from '../components/AppShell.jsx'
import { api } from '../lib/api'

export default function Plans() {
  const [data, setData] = useState(null)
  const [usage, setUsage] = useState(null)
  const [docCount, setDocCount] = useState(null)
  const [confirm, setConfirm] = useState(null)
  const [busy, setBusy] = useState(false)
  const [toast, setToast] = useState(null)
  const [dialogError, setDialogError] = useState('')
  const [loadError, setLoadError] = useState('')

  function load() {
    api.listPlans().then(setData).catch((e) => setLoadError(e.message))
    api.usage().then(setUsage).catch(() => {})
    api.listDocuments().then((d) => setDocCount(d.count)).catch(() => {})
  }

  useEffect(() => {
    load()
  }, [])

  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(null), 6000)
    return () => clearTimeout(timer)
  }, [toast])

  function openConfirm(plan) {
    setDialogError('')
    setConfirm(plan)
  }

  async function apply(plan) {
    setBusy(true)
    setDialogError('')
    try {
      await api.changePlan(plan)
      setConfirm(null)
      setToast({
        type: 'ok',
        text:
          plan === 'premium'
            ? 'You are now on Premium. This was a demo, so no payment was taken.'
            : 'You are back on the Free plan.',
      })
      load()
    } catch (e) {
      setDialogError(e.message || 'Something went wrong.')
    }
    setBusy(false)
  }

  const premium = data?.plans.find((p) => p.id === 'premium')
  const current = data ? data.plans.find((p) => p.id === data.current) : null

  return (
    <AppShell>
      {toast && (
        <div
          className={`fixed right-4 top-20 z-50 max-w-sm rounded-xl p-4 text-sm font-semibold text-white shadow-lg ${
            toast.type === 'ok' ? 'bg-emerald-600' : 'bg-red-600'
          }`}
        >
          {toast.text}
        </div>
      )}

      <h1 className="text-3xl font-extrabold">Plans</h1>
      <p className="mt-1 text-muted">Choose the plan that fits how much you study.</p>

      {loadError && <p className="mt-4 rounded-xl bg-red-50 p-4 text-sm text-red-700">{loadError}</p>}
      {!data && !loadError && <p className="mt-6 text-muted">Loading...</p>}

      {data && current && (
        <>
          <div className="mt-6 rounded-2xl border border-line bg-card p-6">
            <h2 className="font-bold">Your usage on the {current.name} plan</h2>
            <div className="mt-4 grid gap-5 md:grid-cols-2">
              <div>
                <div className="flex justify-between text-sm font-semibold">
                  <span>AI requests this month</span>
                  <span>{usage ? `${usage.ai_used} / ${usage.ai_limit}` : '...'}</span>
                </div>
                <div className="mt-2 h-2 rounded-full bg-line">
                  <div
                    className="h-2 rounded-full bg-brand"
                    style={{ width: `${usage ? Math.min(100, (usage.ai_used / usage.ai_limit) * 100) : 0}%` }}
                  />
                </div>
              </div>
              <div>
                <div className="flex justify-between text-sm font-semibold">
                  <span>Documents</span>
                  <span>{docCount ?? '...'} / {current.max_documents ?? 'unlimited'}</span>
                </div>
                <div className="mt-2 h-2 rounded-full bg-line">
                  <div
                    className="h-2 rounded-full bg-brand"
                    style={{
                      width: `${
                        current.max_documents && docCount !== null
                          ? Math.min(100, (docCount / current.max_documents) * 100)
                          : 0
                      }%`,
                    }}
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="mt-6 grid gap-6 md:grid-cols-2">
            {data.plans.map((p) => {
              const isCurrent = p.id === data.current
              return (
                <div
                  key={p.id}
                  className={`rounded-3xl border-2 bg-card p-8 ${
                    p.id === 'premium' ? 'border-brand shadow-lg' : 'border-line'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <h2 className="text-xl font-extrabold">{p.name}</h2>
                    {isCurrent && (
                      <span className="rounded-full bg-brand-soft px-3 py-1 text-xs font-semibold text-brand">
                        Current plan
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-sm text-muted">{p.tagline}</p>
                  <p className="mt-4 text-4xl font-extrabold">
                    ${p.price_usd}
                    <span className="text-base font-medium text-muted"> / month</span>
                  </p>
                  <ul className="mt-6 space-y-2 text-sm">
                    <li>✓ {p.max_documents ?? 'Unlimited'} documents</li>
                    <li>✓ {p.ai_requests_per_month} AI requests a month</li>
                    <li>✓ Answers with page references</li>
                    <li>✓ Quizzes, flashcards and progress dashboard</li>
                    {p.id === 'premium' && (
                      <li className="text-muted">○ Revision planner and diagrams (coming soon)</li>
                    )}
                  </ul>
                  {isCurrent ? (
                    <button disabled className="mt-8 w-full rounded-xl border border-line py-3 text-sm font-semibold text-muted">
                      Your current plan
                    </button>
                  ) : (
                    <button
                      onClick={() => openConfirm(p.id)}
                      disabled={!data.demo_checkout}
                      className={`mt-8 w-full rounded-xl py-3 text-sm font-semibold disabled:opacity-50 ${
                        p.id === 'premium'
                          ? 'bg-brand text-white hover:bg-brand-dark'
                          : 'border border-line hover:bg-brand-soft'
                      }`}
                    >
                      {p.id === 'premium' ? 'Upgrade to Premium' : 'Switch to Free'}
                    </button>
                  )}
                </div>
              )
            })}
          </div>

          <p className="mt-6 text-xs text-muted">
            Real payment integration is planned as a future enhancement. In this version, plan changes are a demo.
          </p>
        </>
      )}

      {confirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <h3 className="text-lg font-bold">
              {confirm === 'premium'
                ? 'Demo checkout: Premium, $' + (premium?.price_usd ?? 9) + ' / month'
                : 'Switch to the Free plan'}
            </h3>
            <p className="mt-2 text-sm text-muted">
              {confirm === 'premium'
                ? 'This is a demonstration. No real payment is taken and you do not need to enter any card details.'
                : 'Your documents, quizzes and flashcards stay. You just cannot add more documents than the Free limit allows.'}
            </p>
            {dialogError && (
              <p className="mt-4 rounded-xl bg-red-50 p-3 text-sm text-red-700">{dialogError}</p>
            )}
            <div className="mt-5 flex gap-3">
              <button
                onClick={() => apply(confirm)}
                disabled={busy}
                className="rounded-xl bg-brand px-5 py-2 text-sm font-semibold text-white hover:bg-brand-dark disabled:opacity-50"
              >
                {busy ? 'Working...' : confirm === 'premium' ? 'Confirm upgrade' : 'Confirm switch'}
              </button>
              <button
                onClick={() => setConfirm(null)}
                className="rounded-xl border border-line px-5 py-2 text-sm font-semibold hover:bg-brand-soft"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  )
}
