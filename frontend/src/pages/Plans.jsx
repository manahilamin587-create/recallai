import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import AppShell from '../components/AppShell.jsx'
import { useAuth } from '../context/AuthContext.jsx'
import { api } from '../lib/api'

const PAYMENT_METHODS = [
  { id: 'card', label: 'Credit / Debit Card', sub: 'Visa, Mastercard, UnionPay' },
  { id: 'jazzcash', label: 'JazzCash', sub: 'Mobile Wallet' },
  { id: 'easypaisa', label: 'EasyPaisa', sub: 'Mobile Wallet' },
  { id: 'bank', label: 'Bank Transfer (IBFT)', sub: 'Direct Account' },
]

const PROMOS = {
  STUDENT50: 0.5,
  CAMPUS20: 0.2,
}

function formatCardNumber(raw) {
  const digits = raw.replace(/\D/g, '').slice(0, 16)
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ')
}

function formatExpiry(raw) {
  const digits = raw.replace(/\D/g, '').slice(0, 4)
  if (digits.length >= 3) return `${digits.slice(0, 2)}/${digits.slice(2)}`
  return digits
}

export default function Plans() {
  const { session } = useAuth()
  const [screen, setScreen] = useState('plans') // 'plans' | 'checkout' | 'receipt' | 'history'
  const [billingCycle, setBillingCycle] = useState('monthly') // 'monthly' | 'yearly'
  const [data, setData] = useState(null)
  const [usage, setUsage] = useState(null)
  const [docCount, setDocCount] = useState(null)
  const [invoices, setInvoices] = useState([])
  const [loadError, setLoadError] = useState('')

  // Checkout state
  const [paymentMethod, setPaymentMethod] = useState('card')
  const [cardholderName, setCardholderName] = useState('')
  const [cardNumber, setCardNumber] = useState('')
  const [cardExpiry, setCardExpiry] = useState('')
  const [cardCvv, setCardCvv] = useState('')
  const [walletPhone, setWalletPhone] = useState('')
  const [bankRef, setBankRef] = useState('')
  const [promoInput, setPromoInput] = useState('')
  const [appliedPromo, setAppliedPromo] = useState('')
  const [billingEmail, setBillingEmail] = useState(session?.user?.email || '')
  const [checkoutError, setCheckoutError] = useState('')
  const [busy, setBusy] = useState(false)
  const [receipt, setReceipt] = useState(null)
  const [downgradeConfirm, setDowngradeConfirm] = useState(false)

  function load() {
    api.listPlans().then(setData).catch((e) => setLoadError(e.message))
    api.usage().then(setUsage).catch(() => {})
    api.listDocuments().then((d) => setDocCount(d.count)).catch(() => {})
    api.listInvoices().then((r) => setInvoices(r.invoices || [])).catch(() => {})
  }

  useEffect(() => {
    load()
  }, [])

  const premiumPlan = data?.plans.find((p) => p.id === 'premium')
  const currentPlan = data ? data.plans.find((p) => p.id === data.current) : null
  const basePrice =
    billingCycle === 'yearly'
      ? premiumPlan?.yearly_usd ?? 79
      : premiumPlan?.price_usd ?? 9
  const discountRate = PROMOS[appliedPromo] || 0
  const discountAmount = Number((basePrice * discountRate).toFixed(2))
  const totalAmount = Number(Math.max(0, basePrice - discountAmount).toFixed(2))

  function startCheckout() {
    setCheckoutError('')
    setScreen('checkout')
  }

  function applyPromo() {
    const code = promoInput.trim().toUpperCase()
    if (!code) {
      setAppliedPromo('')
      return
    }
    if (!PROMOS[code]) {
      setCheckoutError('Invalid promo code. Try STUDENT50 or CAMPUS20.')
      return
    }
    setCheckoutError('')
    setAppliedPromo(code)
  }

  async function handleCheckoutSubmit(e) {
    e.preventDefault()
    setCheckoutError('')

    const cleanDigits = cardNumber.replace(/\D/g, '')
    if (paymentMethod === 'card') {
      if (!cardholderName.trim()) return setCheckoutError('Please enter cardholder name.')
      if (cleanDigits.length < 13) return setCheckoutError('Please enter a valid 16-digit card number.')
      if (!/^\d{2}\/\d{2}$/.test(cardExpiry)) return setCheckoutError('Please enter expiry as MM/YY.')
      if (cardCvv.replace(/\D/g, '').length < 3) return setCheckoutError('Please enter a valid 3-4 digit CVV.')
    } else if (paymentMethod === 'jazzcash' || paymentMethod === 'easypaisa') {
      if (walletPhone.replace(/\D/g, '').length < 10) {
        return setCheckoutError('Please enter a valid 11-digit mobile wallet number.')
      }
    } else if (paymentMethod === 'bank') {
      if (bankRef.trim().length < 4) {
        return setCheckoutError('Please enter your bank transfer reference number.')
      }
    }

    setBusy(true)
    try {
      // Security: never send full PAN or CVV to backend — only masked last4
      const res = await api.checkoutPlan({
        plan: 'premium',
        billing_cycle: billingCycle,
        payment_method: paymentMethod,
        cardholder_name: cardholderName.trim(),
        card_last4: cleanDigits.slice(-4),
        wallet_phone: walletPhone.trim(),
        bank_ref: bankRef.trim(),
        promo_code: appliedPromo,
        billing_email: billingEmail.trim(),
      })
      setReceipt(res.invoice)
      setCardCvv('')
      setCardNumber('')
      load()
      setScreen('receipt')
    } catch (err) {
      setCheckoutError(err.message || 'Payment could not be processed.')
    }
    setBusy(false)
  }

  async function confirmDowngrade() {
    setBusy(true)
    setCheckoutError('')
    try {
      await api.changePlan('free')
      setDowngradeConfirm(false)
      load()
    } catch (err) {
      setCheckoutError(err.message || 'Could not switch plan.')
    }
    setBusy(false)
  }

  const cardPreviewNumber = (() => {
    const d = cardNumber.replace(/\D/g, '')
    if (!d) return '••••  ••••  ••••  4242'
    return d.padEnd(16, '•').replace(/(.{4})/g, '$1  ').trim()
  })()

  return (
    <AppShell>
      {/* Top Bar & Multi-Screen Navigation */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold text-brand-dark">Plans &amp; Subscription</h1>
          <p className="mt-1 text-sm text-muted">
            Manage your study quota, upgrade to Premium, or view payment receipts.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setScreen('plans')}
            className={`rounded-xl px-4 py-2 text-xs font-bold transition ${
              screen === 'plans'
                ? 'bg-brand text-white'
                : 'border border-line bg-card text-ink hover:bg-brand-soft'
            }`}
          >
            Plans Overview
          </button>
          {data?.current !== 'premium' && (
            <button
              type="button"
              onClick={startCheckout}
              className={`rounded-xl px-4 py-2 text-xs font-bold transition ${
                screen === 'checkout'
                  ? 'bg-brand text-white'
                  : 'border border-line bg-card text-ink hover:bg-brand-soft'
              }`}
            >
              Checkout
            </button>
          )}
          <button
            type="button"
            onClick={() => setScreen('history')}
            className={`rounded-xl px-4 py-2 text-xs font-bold transition ${
              screen === 'history'
                ? 'bg-brand text-white'
                : 'border border-line bg-card text-ink hover:bg-brand-soft'
            }`}
          >
            Billing History ({invoices.length})
          </button>
        </div>
      </div>

      {loadError && <p className="mt-4 rounded-xl bg-red-50 p-4 text-sm text-red-700">{loadError}</p>}
      {!data && !loadError && <p className="mt-6 text-sm text-muted">Loading subscription details...</p>}

      {/* SCREEN 1: PLANS OVERVIEW */}
      {data && currentPlan && screen === 'plans' && (
        <div className="mt-6 space-y-6">
          {/* Usage Card */}
          <div className="rounded-3xl border border-line bg-card p-6 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-extrabold text-brand-dark">
                Current Workspace Usage ({currentPlan.name} Plan)
              </h2>
              <span className="rounded-full bg-brand-soft px-3 py-1 text-xs font-bold text-brand">
                {data.current === 'premium' ? 'Premium Active' : 'Free Tier'}
              </span>
            </div>
            <div className="mt-4 grid gap-5 md:grid-cols-2">
              <div>
                <div className="flex justify-between text-sm font-semibold">
                  <span>AI requests this month</span>
                  <span>{usage ? `${usage.ai_used} / ${usage.ai_limit}` : '...'}</span>
                </div>
                <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-brand-soft">
                  <div
                    className="h-full rounded-full bg-brand transition-all"
                    style={{
                      width: `${usage ? Math.min(100, (usage.ai_used / usage.ai_limit) * 100) : 0}%`,
                    }}
                  />
                </div>
              </div>
              <div>
                <div className="flex justify-between text-sm font-semibold">
                  <span>Study sources uploaded</span>
                  <span>
                    {docCount ?? '...'} / {currentPlan.max_documents ?? 'Unlimited'}
                  </span>
                </div>
                <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-brand-soft">
                  <div
                    className="h-full rounded-full bg-brand transition-all"
                    style={{
                      width: `${
                        currentPlan.max_documents && docCount !== null
                          ? Math.min(100, (docCount / currentPlan.max_documents) * 100)
                          : 100
                      }%`,
                    }}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Monthly / Yearly Toggle */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-extrabold text-brand-dark">Choose Your Plan</h2>
            <div className="inline-flex items-center gap-1 rounded-full border border-line bg-card p-1 text-xs font-bold">
              <button
                type="button"
                onClick={() => setBillingCycle('monthly')}
                className={`rounded-full px-4 py-1.5 transition ${
                  billingCycle === 'monthly' ? 'bg-brand text-white' : 'text-muted'
                }`}
              >
                Monthly
              </button>
              <button
                type="button"
                onClick={() => setBillingCycle('yearly')}
                className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 transition ${
                  billingCycle === 'yearly' ? 'bg-brand text-white' : 'text-muted'
                }`}
              >
                <span>Yearly</span>
                <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-extrabold text-emerald-800">
                  Save 27%
                </span>
              </button>
            </div>
          </div>

          {/* Plan Cards */}
          <div className="grid gap-6 md:grid-cols-2">
            {data.plans.map((p) => {
              const isCurrent = p.id === data.current
              const displayPrice =
                p.id === 'free'
                  ? 0
                  : billingCycle === 'yearly'
                    ? p.yearly_usd
                    : p.price_usd
              return (
                <div
                  key={p.id}
                  className={`flex flex-col justify-between rounded-3xl border-2 bg-card p-7 shadow-xs ${
                    p.id === 'premium' ? 'border-brand shadow-md' : 'border-line'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <h3 className="text-xl font-extrabold text-brand-dark">{p.name}</h3>
                      {isCurrent && (
                        <span className="rounded-full bg-brand-soft px-3 py-1 text-xs font-bold text-brand">
                          Current plan
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-sm text-muted">{p.tagline}</p>
                    <p className="mt-5 text-4xl font-extrabold text-brand-dark">
                      ${displayPrice}
                      <span className="text-sm font-medium text-muted">
                        {' '}
                        / {billingCycle === 'yearly' && p.id === 'premium' ? 'year' : 'month'}
                      </span>
                    </p>
                    {p.id === 'premium' && (
                      <p className="mt-1 text-xs font-semibold text-emerald-700">
                        Use promo code <code className="rounded bg-brand-soft px-1.5 py-0.5 text-brand">STUDENT50</code> for 50% off
                      </p>
                    )}

                    <ul className="mt-6 space-y-2.5 text-sm text-ink">
                      <li>✓ {p.max_documents ?? 'Unlimited'} study documents &amp; past papers</li>
                      <li>✓ {p.ai_requests_per_month} AI requests per month</li>
                      <li>✓ Cited Q&amp;A, Visual Studio &amp; Mock Exams</li>
                      <li>✓ Career Prep &amp; Interactive Syllabus</li>
                      {p.id === 'premium' && (
                        <li>✓ Priority AI processing &amp; downloadable invoices</li>
                      )}
                    </ul>
                  </div>

                  {isCurrent ? (
                    <button
                      disabled
                      className="mt-8 w-full rounded-xl border border-line bg-page py-3 text-sm font-bold text-muted"
                    >
                      Your current plan
                    </button>
                  ) : p.id === 'premium' ? (
                    <button
                      type="button"
                      onClick={startCheckout}
                      disabled={!data.demo_checkout}
                      className="mt-8 w-full rounded-xl bg-brand py-3 text-sm font-bold text-white shadow-xs transition hover:bg-brand-dark disabled:opacity-50"
                    >
                      Proceed to Payment Checkout →
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setDowngradeConfirm(true)}
                      disabled={!data.demo_checkout}
                      className="mt-8 w-full rounded-xl border border-line bg-page py-3 text-sm font-bold text-ink transition hover:bg-brand-soft disabled:opacity-50"
                    >
                      Switch to Free Plan
                    </button>
                  )}
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* SCREEN 2: PAYMENT CHECKOUT */}
      {data && screen === 'checkout' && (
        <div className="mt-6 space-y-6">
          {/* Checkout Stepper */}
          <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-card px-5 py-3.5 text-xs font-bold">
            <button type="button" onClick={() => setScreen('plans')} className="text-muted hover:text-brand">
              1. Choose Plan ✓
            </button>
            <span className="text-muted">→</span>
            <span className="rounded-full bg-brand px-3 py-1 text-white">2. Payment Details</span>
            <span className="text-muted">→</span>
            <span className="text-muted">3. Invoice Receipt</span>
          </div>

          <form onSubmit={handleCheckoutSubmit} className="grid gap-6 lg:grid-cols-12">
            {/* Left Payment Form */}
            <div className="space-y-5 rounded-3xl border border-line bg-card p-6 shadow-xs lg:col-span-7">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-extrabold text-brand-dark">Payment Method</h2>
                <span className="rounded-full bg-emerald-100 px-3 py-1 text-[11px] font-bold text-emerald-800">
                  Encrypted Checkout
                </span>
              </div>

              <div className="grid gap-2 sm:grid-cols-2">
                {PAYMENT_METHODS.map((pm) => {
                  const active = paymentMethod === pm.id
                  return (
                    <button
                      key={pm.id}
                      type="button"
                      onClick={() => {
                        setPaymentMethod(pm.id)
                        setCheckoutError('')
                      }}
                      className={`rounded-2xl border p-3.5 text-left transition ${
                        active
                          ? 'border-brand bg-brand-soft text-brand-dark'
                          : 'border-line bg-page text-ink hover:border-brand/50'
                      }`}
                    >
                      <p className="text-xs font-extrabold">{pm.label}</p>
                      <p className="mt-0.5 text-[11px] text-muted">{pm.sub}</p>
                    </button>
                  )
                })}
              </div>

              {paymentMethod === 'card' && (
                <div className="space-y-4">
                  {/* Live Virtual Card Preview */}
                  <div
                    className="rounded-2xl p-5 text-white shadow-md"
                    style={{ background: 'var(--season-hero)' }}
                  >
                    <div className="flex items-center justify-between text-xs text-white/75">
                      <span className="font-bold uppercase tracking-widest">RecallAI Pay</span>
                      <span className="font-mono font-bold">VISA / MC</span>
                    </div>
                    <p className="mt-5 font-mono text-lg font-bold tracking-widest">
                      {cardPreviewNumber}
                    </p>
                    <div className="mt-5 flex items-center justify-between text-xs">
                      <div>
                        <p className="text-[10px] uppercase text-white/60">Cardholder</p>
                        <p className="font-bold uppercase">
                          {cardholderName.trim() || 'STUDENT NAME'}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-[10px] uppercase text-white/60">Expires</p>
                        <p className="font-mono font-bold">{cardExpiry || 'MM/YY'}</p>
                      </div>
                    </div>
                  </div>

                  <label className="block text-xs font-bold text-ink">
                    Cardholder Name
                    <input
                      value={cardholderName}
                      onChange={(e) => setCardholderName(e.target.value)}
                      placeholder="e.g. Minahil Amin"
                      className="mt-1 w-full rounded-xl border border-line bg-page px-3.5 py-2.5 text-sm outline-none focus:border-brand"
                      required
                    />
                  </label>
                  <label className="block text-xs font-bold text-ink">
                    Card Number
                    <input
                      value={cardNumber}
                      onChange={(e) => setCardNumber(formatCardNumber(e.target.value))}
                      placeholder="4242 4242 4242 4242"
                      inputMode="numeric"
                      className="mt-1 w-full rounded-xl border border-line bg-page px-3.5 py-2.5 font-mono text-sm outline-none focus:border-brand"
                      required
                    />
                  </label>
                  <div className="grid grid-cols-2 gap-3">
                    <label className="block text-xs font-bold text-ink">
                      Expiry (MM/YY)
                      <input
                        value={cardExpiry}
                        onChange={(e) => setCardExpiry(formatExpiry(e.target.value))}
                        placeholder="08/28"
                        inputMode="numeric"
                        className="mt-1 w-full rounded-xl border border-line bg-page px-3.5 py-2.5 font-mono text-sm outline-none focus:border-brand"
                        required
                      />
                    </label>
                    <label className="block text-xs font-bold text-ink">
                      Security Code (CVV)
                      <input
                        type="password"
                        value={cardCvv}
                        onChange={(e) => setCardCvv(e.target.value.replace(/\D/g, '').slice(0, 4))}
                        placeholder="•••"
                        inputMode="numeric"
                        className="mt-1 w-full rounded-xl border border-line bg-page px-3.5 py-2.5 font-mono text-sm outline-none focus:border-brand"
                        required
                      />
                    </label>
                  </div>
                </div>
              )}

              {(paymentMethod === 'jazzcash' || paymentMethod === 'easypaisa') && (
                <div className="space-y-3 rounded-2xl border border-line bg-page p-4">
                  <label className="block text-xs font-bold text-ink">
                    {paymentMethod === 'jazzcash' ? 'JazzCash' : 'EasyPaisa'} Mobile Account Number
                    <input
                      value={walletPhone}
                      onChange={(e) => setWalletPhone(e.target.value)}
                      placeholder="03XX-XXXXXXX"
                      className="mt-1 w-full rounded-xl border border-line bg-card px-3.5 py-2.5 text-sm outline-none focus:border-brand"
                      required
                    />
                  </label>
                  <p className="text-[11px] text-muted">
                    You will receive an instant demo confirmation for this mobile wallet account.
                  </p>
                </div>
              )}

              {paymentMethod === 'bank' && (
                <div className="space-y-3 rounded-2xl border border-line bg-page p-4">
                  <div className="text-xs text-ink">
                    <p className="font-bold">Bank IBFT Details (Demo)</p>
                    <p className="mt-1 text-muted">Account: RecallAI Education Technologies · IBAN PK00RECALL00001234</p>
                  </div>
                  <label className="block text-xs font-bold text-ink">
                    Transaction / IBFT Reference Number
                    <input
                      value={bankRef}
                      onChange={(e) => setBankRef(e.target.value)}
                      placeholder="e.g. IBFT-884920"
                      className="mt-1 w-full rounded-xl border border-line bg-card px-3.5 py-2.5 text-sm outline-none focus:border-brand"
                      required
                    />
                  </label>
                </div>
              )}

              <label className="block text-xs font-bold text-ink">
                Receipt Email
                <input
                  type="email"
                  value={billingEmail}
                  onChange={(e) => setBillingEmail(e.target.value)}
                  placeholder="you@university.edu"
                  className="mt-1 w-full rounded-xl border border-line bg-page px-3.5 py-2.5 text-sm outline-none focus:border-brand"
                  required
                />
              </label>

              {checkoutError && (
                <p className="rounded-xl bg-red-50 p-3 text-xs font-semibold text-red-700">
                  {checkoutError}
                </p>
              )}
            </div>

            {/* Right Order Summary */}
            <div className="flex flex-col justify-between rounded-3xl border border-line bg-card p-6 shadow-xs lg:col-span-5">
              <div className="space-y-4">
                <h2 className="text-lg font-extrabold text-brand-dark">Order Summary</h2>
                <div className="rounded-2xl border border-line bg-page p-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-extrabold text-brand-dark">RecallAI Premium</p>
                      <p className="text-xs capitalize text-muted">{billingCycle} billing</p>
                    </div>
                    <p className="text-base font-extrabold text-brand-dark">${basePrice.toFixed(2)}</p>
                  </div>
                  <div className="mt-3 flex gap-1.5">
                    {['monthly', 'yearly'].map((cycle) => (
                      <button
                        key={cycle}
                        type="button"
                        onClick={() => setBillingCycle(cycle)}
                        className={`flex-1 rounded-lg py-1.5 text-xs font-bold capitalize transition ${
                          billingCycle === cycle
                            ? 'bg-brand text-white'
                            : 'bg-card text-muted hover:text-ink'
                        }`}
                      >
                        {cycle}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Promo Code */}
                <div>
                  <p className="text-xs font-bold text-ink">Student Promo Code</p>
                  <div className="mt-1.5 flex gap-2">
                    <input
                      value={promoInput}
                      onChange={(e) => setPromoInput(e.target.value)}
                      placeholder="STUDENT50 or CAMPUS20"
                      className="flex-1 rounded-xl border border-line bg-page px-3 py-2 text-xs uppercase outline-none focus:border-brand"
                    />
                    <button
                      type="button"
                      onClick={applyPromo}
                      className="rounded-xl border border-line bg-page px-3.5 py-2 text-xs font-bold text-brand hover:bg-brand-soft"
                    >
                      Apply
                    </button>
                  </div>
                  {appliedPromo && (
                    <p className="mt-1.5 text-xs font-semibold text-emerald-700">
                      Applied {appliedPromo} ({Math.round(discountRate * 100)}% discount)
                    </p>
                  )}
                </div>

                <div className="space-y-2 border-t border-line pt-4 text-sm">
                  <div className="flex justify-between text-muted">
                    <span>Subtotal</span>
                    <span>${basePrice.toFixed(2)}</span>
                  </div>
                  {discountAmount > 0 && (
                    <div className="flex justify-between font-semibold text-emerald-700">
                      <span>Discount ({appliedPromo})</span>
                      <span>-${discountAmount.toFixed(2)}</span>
                    </div>
                  )}
                  <div className="flex justify-between border-t border-line pt-2 text-base font-extrabold text-brand-dark">
                    <span>Total Due Now</span>
                    <span>${totalAmount.toFixed(2)}</span>
                  </div>
                </div>
              </div>

              <div className="mt-6 space-y-2.5">
                <button
                  type="submit"
                  disabled={busy}
                  className="w-full rounded-xl bg-brand py-3 text-sm font-extrabold text-white shadow-xs transition hover:bg-brand-dark disabled:opacity-50"
                >
                  {busy ? 'Processing payment...' : `Pay $${totalAmount.toFixed(2)} & Activate Premium`}
                </button>
                <button
                  type="button"
                  onClick={() => setScreen('plans')}
                  className="w-full rounded-xl border border-line bg-page py-2.5 text-xs font-bold text-muted hover:text-ink"
                >
                  ← Back to Plans
                </button>
                <p className="text-center text-[11px] text-muted">
                  Demo checkout: card numbers &amp; CVV are masked in browser and never stored on the server.
                </p>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* SCREEN 3: PAYMENT RECEIPT & CONFIRMATION */}
      {screen === 'receipt' && receipt && (
        <div className="mx-auto mt-6 max-w-2xl rounded-3xl border border-line bg-card p-8 shadow-sm">
          <div className="flex flex-col items-center text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-2xl font-extrabold text-emerald-700">
              ✓
            </div>
            <span className="mt-3 rounded-full bg-emerald-100 px-3 py-1 text-xs font-bold text-emerald-800">
              Payment Successful · Premium Activated
            </span>
            <h2 className="mt-3 text-2xl font-extrabold text-brand-dark">
              Thank you for upgrading to {receipt.plan}!
            </h2>
            <p className="mt-1 text-xs text-muted">
              Confirmation sent to {receipt.billing_email}
            </p>
          </div>

          <div className="mt-6 rounded-2xl border border-line bg-page p-5 text-sm">
            <div className="flex justify-between border-b border-line pb-3">
              <span className="text-muted">Invoice ID</span>
              <span className="font-mono font-bold text-brand-dark">{receipt.invoice_id}</span>
            </div>
            <div className="mt-3 space-y-2.5">
              <div className="flex justify-between">
                <span className="text-muted">Plan &amp; Billing</span>
                <span className="font-bold capitalize text-ink">
                  {receipt.plan} ({receipt.billing_cycle})
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted">Payment Method</span>
                <span className="font-semibold text-ink">{receipt.masked_account}</span>
              </div>
              {receipt.promo_code && (
                <div className="flex justify-between text-emerald-700">
                  <span>Promo ({receipt.promo_code})</span>
                  <span className="font-semibold">-${Number(receipt.discount_usd).toFixed(2)}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-line pt-2.5 text-base font-extrabold text-brand-dark">
                <span>Amount Paid</span>
                <span>${Number(receipt.total_usd).toFixed(2)}</span>
              </div>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => window.print()}
              className="rounded-xl border border-line bg-page px-5 py-2.5 text-xs font-bold text-ink hover:bg-brand-soft"
            >
              Print / Save Receipt
            </button>
            <button
              type="button"
              onClick={() => setScreen('history')}
              className="rounded-xl border border-line bg-page px-5 py-2.5 text-xs font-bold text-ink hover:bg-brand-soft"
            >
              View Billing History
            </button>
            <Link
              to="/dashboard"
              className="rounded-xl bg-brand px-6 py-2.5 text-xs font-bold text-white hover:bg-brand-dark"
            >
              Go to Dashboard →
            </Link>
          </div>
        </div>
      )}

      {/* SCREEN 4: BILLING HISTORY & INVOICES */}
      {screen === 'history' && (
        <div className="mt-6 rounded-3xl border border-line bg-card p-6 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-extrabold text-brand-dark">Billing &amp; Plan History</h2>
              <p className="text-xs text-muted">Recent subscription upgrades and plan updates.</p>
            </div>
            <button
              type="button"
              onClick={() => setScreen('plans')}
              className="rounded-xl border border-line bg-page px-3.5 py-2 text-xs font-bold text-brand hover:bg-brand-soft"
            >
              ← Back to Plans
            </button>
          </div>

          {invoices.length === 0 ? (
            <p className="mt-6 rounded-2xl border border-dashed border-line bg-page p-8 text-center text-sm text-muted">
              No transactions yet. Upgrade to Premium to generate your first invoice.
            </p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-line text-xs uppercase text-muted">
                    <th className="py-2.5 pr-4">Invoice</th>
                    <th className="py-2.5 pr-4">Plan</th>
                    <th className="py-2.5 pr-4">Cycle</th>
                    <th className="py-2.5 pr-4">Amount</th>
                    <th className="py-2.5 pr-4">Status</th>
                    <th className="py-2.5">Date</th>
                  </tr>
                </thead>
                <tbody>
                  {invoices.map((inv) => (
                    <tr key={inv.id} className="border-b border-line/60 last:border-0">
                      <td className="py-3 pr-4 font-mono text-xs font-bold text-brand-dark">{inv.id}</td>
                      <td className="py-3 pr-4 font-semibold">{inv.plan}</td>
                      <td className="py-3 pr-4 text-muted">{inv.billing_cycle}</td>
                      <td className="py-3 pr-4 font-bold">${inv.amount_usd}.00</td>
                      <td className="py-3 pr-4">
                        <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                          {inv.status}
                        </span>
                      </td>
                      <td className="py-3 text-xs text-muted">
                        {new Date(inv.created_at).toLocaleDateString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Downgrade Confirmation Modal */}
      {downgradeConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
          <div className="w-full max-w-md rounded-2xl border border-line bg-card p-6 shadow-xl">
            <h3 className="text-lg font-extrabold text-brand-dark">Switch to Free Plan?</h3>
            <p className="mt-2 text-sm text-muted">
              Your documents, quizzes, and flashcards stay safe. Free plan limits apply to new uploads and monthly AI requests.
            </p>
            {checkoutError && (
              <p className="mt-3 rounded-xl bg-red-50 p-3 text-xs text-red-700">{checkoutError}</p>
            )}
            <div className="mt-5 flex gap-3">
              <button
                type="button"
                onClick={confirmDowngrade}
                disabled={busy}
                className="rounded-xl bg-brand px-5 py-2 text-xs font-bold text-white hover:bg-brand-dark disabled:opacity-50"
              >
                {busy ? 'Switching...' : 'Confirm Switch'}
              </button>
              <button
                type="button"
                onClick={() => setDowngradeConfirm(false)}
                className="rounded-xl border border-line bg-page px-5 py-2 text-xs font-bold text-ink hover:bg-brand-soft"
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
