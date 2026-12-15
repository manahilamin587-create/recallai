import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import AppShell from '../components/AppShell.jsx'
import { api } from '../lib/api'
import { isSpeechSynthesisSupported, speakText, stopSpeaking } from '../lib/speech'

const COUNTRY_OPTIONS = [
  'USA',
  'UK',
  'Germany',
  'Europe (Erasmus+)',
  'Canada',
  'Turkey',
  'South Korea',
  'Malaysia',
  'Australia',
]

const PAKISTAN_CITIES = [
  'Lahore',
  'Islamabad / Rawalpindi',
  'Karachi',
  'Faisalabad',
  'Multan',
  'Peshawar',
  'Remote',
]

const INTERNSHIP_COUNTRIES = [
  'Pakistan',
  'Remote / Global',
  'UAE',
  'UK',
  'Germany',
  'USA',
  'Canada',
  'Saudi Arabia',
]

function googleSearchUrl(query) {
  return `https://www.google.com/search?q=${encodeURIComponent(query)}`
}

export default function Opportunities() {
  const [tab, setTab] = useState('universities') // 'universities' | 'internships' | 'prep' | 'history'
  const [profile, setProfile] = useState({ subjects: [], topics: [], saved: [] })
  const [loadingProfile, setLoadingProfile] = useState(true)

  // Shared student profile fields
  const [major, setMajor] = useState('')
  const [semester, setSemester] = useState('')
  const [interests, setInterests] = useState('')

  // Universities / Exchange filters
  const [selectedCountries, setSelectedCountries] = useState(['USA', 'Germany', 'Europe (Erasmus+)', 'Turkey'])
  const [customCountry, setCustomCountry] = useState('')
  const [programType, setProgramType] = useState('Semester Exchange & Scholarships')
  const [cgpa, setCgpa] = useState('')
  const [uniResult, setUniResult] = useState(null)
  const [loadingUnis, setLoadingUnis] = useState(false)

  // Internships / Jobs filters
  const [internCountry, setInternCountry] = useState('Pakistan')
  const [selectedCities, setSelectedCities] = useState(['Lahore', 'Islamabad / Rawalpindi', 'Karachi'])
  const [customCity, setCustomCity] = useState('')
  const [oppType, setOppType] = useState('Summer / Semester Internship')
  const [internResult, setInternResult] = useState(null)
  const [loadingInterns, setLoadingInterns] = useState(false)

  // Career & Program Prep Coach state
  const [prepTarget, setPrepTarget] = useState('')
  const [prepKind, setPrepKind] = useState('internship')
  const [prepRole, setPrepRole] = useState('')
  const [prepLocation, setPrepLocation] = useState('')
  const [prepLang, setPrepLang] = useState('english')
  const [prepGuide, setPrepGuide] = useState(null)
  const [loadingPrep, setLoadingPrep] = useState(false)
  const [questionFilter, setQuestionFilter] = useState('all')
  const [openAnswers, setOpenAnswers] = useState({})
  const [checkedSteps, setCheckedSteps] = useState({})
  const [speakingKey, setSpeakingKey] = useState(null)

  const [error, setError] = useState('')
  const speechSupported = isSpeechSynthesisSupported()

  useEffect(() => {
    return () => stopSpeaking()
  }, [])

  function loadProfile() {
    api
      .opportunityProfile()
      .then((res) => setProfile(res))
      .catch((e) => setError(e.message))
      .finally(() => setLoadingProfile(false))
  }

  useEffect(() => {
    loadProfile()
  }, [])

  function toggleItem(list, setList, value) {
    setList(list.includes(value) ? list.filter((x) => x !== value) : [...list, value])
  }

  function addCustomCountry() {
    const c = customCountry.trim()
    if (!c) return
    if (!selectedCountries.includes(c)) setSelectedCountries((prev) => [...prev, c])
    setCustomCountry('')
  }

  function addCustomCity() {
    const c = customCity.trim()
    if (!c) return
    if (!selectedCities.includes(c)) setSelectedCities((prev) => [...prev, c])
    setCustomCity('')
  }

  async function handleFindUniversities(e) {
    e.preventDefault()
    if (loadingUnis) return
    setError('')
    setLoadingUnis(true)
    try {
      const res = await api.recommendUniversities({
        major,
        semester,
        countries: selectedCountries,
        program_type: programType,
        cgpa,
        interests,
      })
      setUniResult(res)
      loadProfile()
    } catch (err) {
      setError(err.message)
    }
    setLoadingUnis(false)
  }

  async function handleFindInternships(e) {
    e.preventDefault()
    if (loadingInterns) return
    setError('')
    setLoadingInterns(true)
    try {
      const res = await api.recommendInternships({
        major,
        semester,
        country: internCountry,
        cities: selectedCities,
        opportunity_type: oppType,
        interests,
      })
      setInternResult(res)
      loadProfile()
    } catch (err) {
      setError(err.message)
    }
    setLoadingInterns(false)
  }

  async function runPrep({
    targetName = prepTarget,
    targetKind = prepKind,
    roleOrProgram = prepRole,
    countryCity = prepLocation,
    language = prepLang,
  } = {}) {
    const cleanTarget = String(targetName || '').trim()
    if (!cleanTarget || loadingPrep) return
    setError('')
    setLoadingPrep(true)
    setQuestionFilter('all')
    setOpenAnswers({})
    setCheckedSteps({})
    stopSpeaking()
    setSpeakingKey(null)
    try {
      const res = await api.prepareOpportunity({
        target_name: cleanTarget,
        target_kind: targetKind,
        role_or_program: roleOrProgram,
        country_city: countryCity,
        major,
        language,
      })
      setPrepGuide(res.prep)
      loadProfile()
    } catch (err) {
      setError(err.message)
    }
    setLoadingPrep(false)
  }

  function launchPrepFromUniversity(u) {
    setPrepTarget(u.name)
    setPrepKind('university')
    setPrepRole(u.program_type)
    setPrepLocation(u.country)
    setTab('prep')
    runPrep({
      targetName: u.name,
      targetKind: 'university',
      roleOrProgram: u.program_type,
      countryCity: u.country,
      language: prepLang,
    })
  }

  function launchPrepFromInternship(o) {
    setPrepTarget(o.company)
    setPrepKind('internship')
    setPrepRole(o.role)
    setPrepLocation(`${o.city}, ${o.country}`)
    setTab('prep')
    runPrep({
      targetName: o.company,
      targetKind: 'internship',
      roleOrProgram: o.role,
      countryCity: `${o.city}, ${o.country}`,
      language: prepLang,
    })
  }

  function handleSpeak(key, text, lang = 'english') {
    if (!speechSupported) return
    if (speakingKey === key) {
      stopSpeaking()
      setSpeakingKey(null)
      return
    }
    setSpeakingKey(key)
    const started = speakText(text, {
      language: lang,
      onEnd: () => setSpeakingKey((cur) => (cur === key ? null : cur)),
      onError: () => setSpeakingKey((cur) => (cur === key ? null : cur)),
    })
    if (!started) setSpeakingKey(null)
  }

  function reopenSaved(item) {
    if (item.kind === 'universities') {
      setUniResult(item.content)
      setTab('universities')
    } else if (item.kind === 'internships') {
      setInternResult(item.content)
      setTab('internships')
    } else if (item.kind === 'prep') {
      setPrepGuide(item.content)
      setTab('prep')
    }
  }

  async function removeSaved(item) {
    if (!window.confirm(`Delete "${item.title}" from history?`)) return
    try {
      await api.deleteSavedOpportunity(item.id)
      loadProfile()
    } catch (err) {
      setError(err.message)
    }
  }

  const tabClass = (name) =>
    `rounded-xl px-4 py-2.5 text-sm font-bold transition ${
      tab === name
        ? 'bg-brand text-white shadow-xs'
        : 'border border-line bg-card text-ink hover:border-brand hover:bg-brand-soft'
    }`

  return (
    <AppShell>
      <div>
        <h1 className="text-3xl font-extrabold text-[#000047]">
          Global Opportunities &amp; Career Prep
        </h1>
        <p className="mt-1 text-muted">
          Personalized international exchange programs, university scholarships, multi-city internships &amp; graduate jobs — plus interview &amp; concept prep matched to what you study.
        </p>
      </div>

      {/* Auto-Detected Study Profile Banner */}
      <div className="mt-6 rounded-3xl bg-gradient-to-r from-[#000047] via-[#000060] to-[#000075] p-6 text-white shadow-md">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="rounded-full bg-white/15 px-3 py-1 text-xs font-bold text-blue-100 ring-1 ring-white/20">
            🎯 Auto-Detected From Your RecallAI Studies
          </span>
          <span className="text-xs text-blue-200/85">
            Verify live deadlines &amp; openings on official portals
          </span>
        </div>

        {loadingProfile ? (
          <p className="mt-3 text-xs text-blue-100">Reading your study profile...</p>
        ) : (
          <div className="mt-3 flex flex-wrap gap-1.5">
            {profile.subjects.length === 0 && profile.topics.length === 0 ? (
              <span className="text-xs text-blue-100">
                Upload PDFs, past papers, or YouTube lectures so RecallAI auto-detects your subjects — or enter your major below.
              </span>
            ) : (
              [...profile.subjects.slice(0, 5), ...profile.topics.slice(0, 6)].map((tag, i) => (
                <span
                  key={`${tag}-${i}`}
                  className="rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-white"
                >
                  {tag}
                </span>
              ))
            )}
          </div>
        )}

        <div className="mt-4 grid gap-3 md:grid-cols-3">
          <input
            value={major}
            onChange={(e) => setMajor(e.target.value)}
            placeholder="Your degree / major (e.g. BS Software Engineering)"
            className="rounded-xl border border-white/20 bg-white/10 px-3.5 py-2.5 text-sm text-white placeholder:text-blue-200/70 outline-none focus:border-white"
          />
          <input
            value={semester}
            onChange={(e) => setSemester(e.target.value)}
            placeholder="Current semester (e.g. 4th Semester)"
            className="rounded-xl border border-white/20 bg-white/10 px-3.5 py-2.5 text-sm text-white placeholder:text-blue-200/70 outline-none focus:border-white"
          />
          <input
            value={interests}
            onChange={(e) => setInterests(e.target.value)}
            placeholder="Career / tech focus (e.g. Full-Stack, AI, Backend)"
            className="rounded-xl border border-white/20 bg-white/10 px-3.5 py-2.5 text-sm text-white placeholder:text-blue-200/70 outline-none focus:border-white"
          />
        </div>
      </div>

      {/* Section Tabs */}
      <div className="mt-6 flex flex-wrap gap-2.5">
        <button type="button" onClick={() => setTab('universities')} className={tabClass('universities')}>
          🎓 International Exchange &amp; Universities
        </button>
        <button type="button" onClick={() => setTab('internships')} className={tabClass('internships')}>
          💼 Internships &amp; Jobs (Multi-City)
        </button>
        <button type="button" onClick={() => setTab('prep')} className={tabClass('prep')}>
          🎯 Interview &amp; Program Prep Coach {prepGuide ? '✓' : ''}
        </button>
        <button type="button" onClick={() => setTab('history')} className={tabClass('history')}>
          🗂️ Saved History ({profile.saved?.length || 0})
        </button>
      </div>

      {error && <p className="mt-4 rounded-xl bg-red-50 p-4 text-sm text-red-700">{error}</p>}

      {/* TAB 1: INTERNATIONAL UNIVERSITIES & EXCHANGE */}
      {tab === 'universities' && (
        <div className="mt-6 space-y-6">
          <form onSubmit={handleFindUniversities} className="rounded-3xl border border-line bg-card p-6 shadow-xs">
            <h2 className="text-lg font-extrabold text-[#000047]">
              Find International Universities, Exchange Programs &amp; Scholarships
            </h2>
            <p className="mt-1 text-xs text-muted">
              Select one or more target countries/regions and your preferred program type.
            </p>

            <div className="mt-4">
              <p className="text-xs font-bold text-[#000047]">Target Countries / Regions (multi-select):</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {Array.from(new Set([...COUNTRY_OPTIONS, ...selectedCountries])).map((c) => {
                  const active = selectedCountries.includes(c)
                  return (
                    <button
                      key={c}
                      type="button"
                      onClick={() => toggleItem(selectedCountries, setSelectedCountries, c)}
                      className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                        active
                          ? 'bg-brand text-white'
                          : 'border border-line bg-page text-ink hover:border-brand'
                      }`}
                    >
                      {active ? '✓ ' : ''}
                      {c}
                    </button>
                  )
                })}
              </div>
              <div className="mt-2.5 flex max-w-sm gap-2">
                <input
                  value={customCountry}
                  onChange={(e) => setCustomCountry(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      addCustomCountry()
                    }
                  }}
                  placeholder="Add another country (e.g. Japan, Italy)..."
                  className="flex-1 rounded-xl border border-line bg-white px-3 py-1.5 text-xs outline-none focus:border-brand"
                />
                <button
                  type="button"
                  onClick={addCustomCountry}
                  className="rounded-xl border border-line bg-page px-3 py-1.5 text-xs font-bold text-ink hover:bg-brand-soft"
                >
                  + Add
                </button>
              </div>
            </div>

            <div className="mt-4 grid gap-4 md:grid-cols-3">
              <label className="text-sm font-semibold md:col-span-2">
                Program Type
                <select
                  value={programType}
                  onChange={(e) => setProgramType(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-line bg-white px-3 py-2.5 text-sm outline-none focus:border-brand"
                >
                  <option value="Semester Exchange & Scholarships">Semester Exchange &amp; Scholarships (UGRAD, Erasmus+, Mevlana...)</option>
                  <option value="Summer Research & International Fellowships">Summer Research &amp; International Fellowships</option>
                  <option value="Master's & Graduate Scholarships">Master&apos;s &amp; Graduate Scholarships (Fulbright, DAAD, Chevening...)</option>
                  <option value="Top International Universities for My Major">Top International Universities for My Major</option>
                </select>
              </label>
              <label className="text-sm font-semibold">
                CGPA (optional)
                <input
                  value={cgpa}
                  onChange={(e) => setCgpa(e.target.value)}
                  placeholder="e.g. 3.6 / 4.0"
                  className="mt-1 w-full rounded-xl border border-line bg-white px-3 py-2.5 text-sm outline-none focus:border-brand"
                />
              </label>
            </div>

            <button
              type="submit"
              disabled={loadingUnis}
              className="mt-5 rounded-xl bg-brand px-6 py-2.5 text-sm font-bold text-white hover:bg-brand-dark disabled:opacity-50"
            >
              {loadingUnis ? 'Finding best international matches...' : '🌍 Recommend International Programs'}
            </button>
          </form>

          {uniResult && (
            <div className="space-y-4">
              {uniResult.summary && (
                <p className="rounded-2xl border border-brand/20 bg-brand-soft/60 p-4 text-sm font-medium text-[#000047]">
                  {uniResult.summary}
                </p>
              )}
              <div className="grid gap-5 md:grid-cols-2">
                {(uniResult.recommendations || []).map((u, idx) => (
                  <div key={idx} className="flex flex-col justify-between rounded-2xl border border-line bg-card p-6 shadow-xs">
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
                        <span className="rounded-full bg-brand-soft px-3 py-1 text-brand">
                          🌍 {u.country}
                        </span>
                        <span className="rounded-full bg-emerald-100 px-3 py-1 text-emerald-800">
                          {u.funding}
                        </span>
                      </div>
                      <h3 className="mt-3 text-lg font-extrabold text-[#000047]">{u.name}</h3>
                      <p className="text-xs font-semibold text-muted">{u.program_type}</p>
                      <p className="mt-2.5 text-sm leading-relaxed text-ink">{u.match_reason}</p>

                      {u.requirements?.length > 0 && (
                        <div className="mt-3">
                          <p className="text-[11px] font-bold uppercase tracking-wide text-muted">
                            Key Requirements
                          </p>
                          <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs text-ink">
                            {u.requirements.map((r, i) => (
                              <li key={i}>{r}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                      <p className="mt-3 text-xs text-muted">
                        <strong>Typical Window:</strong> {u.typical_window}
                      </p>
                    </div>

                    <div className="mt-5 flex flex-wrap gap-2 border-t border-line pt-4">
                      <button
                        type="button"
                        onClick={() => launchPrepFromUniversity(u)}
                        className="flex-1 rounded-xl bg-brand px-4 py-2 text-xs font-bold text-white hover:bg-brand-dark"
                      >
                        🎯 Prepare for This Program →
                      </button>
                      <a
                        href={googleSearchUrl(u.search_query)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rounded-xl border border-line bg-page px-3.5 py-2 text-xs font-bold text-[#000047] hover:bg-brand-soft"
                      >
                        Official Portal ↗
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: INTERNSHIPS & JOB PROGRAMS (MULTI-CITY) */}
      {tab === 'internships' && (
        <div className="mt-6 space-y-6">
          <form onSubmit={handleFindInternships} className="rounded-3xl border border-line bg-card p-6 shadow-xs">
            <h2 className="text-lg font-extrabold text-[#000047]">
              Find Internships &amp; Job Programs (Choose Country &amp; Multiple Cities)
            </h2>
            <p className="mt-1 text-xs text-muted">
              Pick Pakistan (or another country) and select multiple cities to discover realistic companies, internship tracks, and graduate trainee programs for your field.
            </p>

            <div className="mt-4 grid gap-4 md:grid-cols-2">
              <label className="text-sm font-semibold">
                Country
                <select
                  value={internCountry}
                  onChange={(e) => {
                    const val = e.target.value
                    setInternCountry(val)
                    if (val === 'Pakistan') {
                      setSelectedCities(['Lahore', 'Islamabad / Rawalpindi', 'Karachi'])
                    } else if (val === 'Remote / Global') {
                      setSelectedCities(['Remote'])
                    } else {
                      setSelectedCities([])
                    }
                  }}
                  className="mt-1 w-full rounded-xl border border-line bg-white px-3 py-2.5 text-sm outline-none focus:border-brand"
                >
                  {INTERNSHIP_COUNTRIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>

              <label className="text-sm font-semibold">
                Opportunity Type
                <select
                  value={oppType}
                  onChange={(e) => setOppType(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-line bg-white px-3 py-2.5 text-sm outline-none focus:border-brand"
                >
                  <option value="Summer / Semester Internship">Summer / Semester Internship</option>
                  <option value="Graduate Trainee / MTO Program">Graduate Trainee / MTO Program</option>
                  <option value="Entry-Level / Junior Tech Role">Entry-Level / Junior Industry Role</option>
                  <option value="Internship & Graduate Trainee Programs">All Internships &amp; Graduate Programs</option>
                </select>
              </label>
            </div>

            <div className="mt-4">
              <p className="text-xs font-bold text-[#000047]">
                Select Cities (you can pick multiple cities):
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {Array.from(
                  new Set([
                    ...(internCountry === 'Pakistan' ? PAKISTAN_CITIES : ['Remote']),
                    ...selectedCities,
                  ])
                ).map((city) => {
                  const active = selectedCities.includes(city)
                  return (
                    <button
                      key={city}
                      type="button"
                      onClick={() => toggleItem(selectedCities, setSelectedCities, city)}
                      className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                        active
                          ? 'bg-brand text-white'
                          : 'border border-line bg-page text-ink hover:border-brand'
                      }`}
                    >
                      {active ? '✓ ' : ''}
                      {city}
                    </button>
                  )
                })}
              </div>
              <div className="mt-2.5 flex max-w-sm gap-2">
                <input
                  value={customCity}
                  onChange={(e) => setCustomCity(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      addCustomCity()
                    }
                  }}
                  placeholder="Add any city (e.g. Dubai, London, Berlin, Sialkot)..."
                  className="flex-1 rounded-xl border border-line bg-white px-3 py-1.5 text-xs outline-none focus:border-brand"
                />
                <button
                  type="button"
                  onClick={addCustomCity}
                  className="rounded-xl border border-line bg-page px-3 py-1.5 text-xs font-bold text-ink hover:bg-brand-soft"
                >
                  + Add City
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loadingInterns}
              className="mt-5 rounded-xl bg-brand px-6 py-2.5 text-sm font-bold text-white hover:bg-brand-dark disabled:opacity-50"
            >
              {loadingInterns ? 'Matching companies & programs...' : '💼 Find Internships & Job Programs'}
            </button>
          </form>

          {internResult && (
            <div className="space-y-4">
              {internResult.summary && (
                <p className="rounded-2xl border border-brand/20 bg-brand-soft/60 p-4 text-sm font-medium text-[#000047]">
                  {internResult.summary}
                </p>
              )}
              <div className="grid gap-5 md:grid-cols-2">
                {(internResult.opportunities || []).map((o, idx) => (
                  <div key={idx} className="flex flex-col justify-between rounded-2xl border border-line bg-card p-6 shadow-xs">
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
                        <span className="rounded-full bg-brand-soft px-3 py-1 text-brand">
                          📍 {o.city}, {o.country}
                        </span>
                        <span className="rounded-full bg-amber-100 px-3 py-1 text-amber-900">
                          {o.opportunity_type}
                        </span>
                      </div>
                      <h3 className="mt-3 text-lg font-extrabold text-[#000047]">{o.company}</h3>
                      <p className="text-sm font-bold text-brand">{o.role}</p>
                      <p className="mt-2 text-sm leading-relaxed text-ink">{o.match_reason}</p>

                      {o.skills_asked?.length > 0 && (
                        <div className="mt-3 flex flex-wrap gap-1.5">
                          {o.skills_asked.map((s, i) => (
                            <span
                              key={i}
                              className="rounded-full border border-line bg-page px-2.5 py-0.5 text-[11px] font-semibold text-[#000047]"
                            >
                              {s}
                            </span>
                          ))}
                        </div>
                      )}
                      <p className="mt-3 text-xs text-muted">
                        <strong>Hiring Season:</strong> {o.hiring_season}
                      </p>
                    </div>

                    <div className="mt-5 flex flex-wrap gap-2 border-t border-line pt-4">
                      <button
                        type="button"
                        onClick={() => launchPrepFromInternship(o)}
                        className="flex-1 rounded-xl bg-brand px-4 py-2 text-xs font-bold text-white hover:bg-brand-dark"
                      >
                        🚀 Prepare for Interview &amp; Concepts →
                      </button>
                      <a
                        href={googleSearchUrl(o.search_query)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="rounded-xl border border-line bg-page px-3.5 py-2 text-xs font-bold text-[#000047] hover:bg-brand-soft"
                      >
                        Careers Page ↗
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: INTERVIEW, TECHNICAL CONCEPTS & APPLICATION PREP COACH */}
      {tab === 'prep' && (
        <div className="mt-6 space-y-6">
          <form
            onSubmit={(e) => {
              e.preventDefault()
              runPrep()
            }}
            className="rounded-3xl border border-line bg-card p-6 shadow-xs"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-extrabold text-[#000047]">
                  🎯 Professional &amp; Program Preparation Coach
                </h2>
                <p className="mt-1 text-xs text-muted">
                  Master the exact professional concepts, technical interview questions, or scholarship/exchange panel questions for your target opportunity.
                </p>
              </div>
              <div className="inline-flex rounded-xl border border-line bg-page p-1 text-xs font-bold">
                <button
                  type="button"
                  onClick={() => setPrepLang('english')}
                  className={`rounded-lg px-3 py-1.5 ${
                    prepLang === 'english' ? 'bg-brand text-white' : 'text-ink'
                  }`}
                >
                  English
                </button>
                <button
                  type="button"
                  onClick={() => setPrepLang('roman_urdu')}
                  className={`rounded-lg px-3 py-1.5 ${
                    prepLang === 'roman_urdu' ? 'bg-brand text-white' : 'text-ink'
                  }`}
                >
                  Roman Urdu
                </button>
              </div>
            </div>

            <div className="mt-4 grid gap-3 md:grid-cols-4">
              <select
                value={prepKind}
                onChange={(e) => setPrepKind(e.target.value)}
                className="rounded-xl border border-line bg-white px-3 py-2.5 text-sm font-semibold outline-none focus:border-brand"
              >
                <option value="internship">💼 Internship / Job Interview</option>
                <option value="university">🎓 Foreign Exchange / University</option>
              </select>
              <input
                value={prepTarget}
                onChange={(e) => setPrepTarget(e.target.value)}
                placeholder="Company or Program (e.g. Arbisoft, Global UGRAD)"
                className="rounded-xl border border-line bg-white px-3.5 py-2.5 text-sm outline-none focus:border-brand md:col-span-2"
                required
              />
              <input
                value={prepRole}
                onChange={(e) => setPrepRole(e.target.value)}
                placeholder="Role / Track (e.g. Backend Intern)"
                className="rounded-xl border border-line bg-white px-3.5 py-2.5 text-sm outline-none focus:border-brand"
              />
            </div>

            <button
              type="submit"
              disabled={loadingPrep}
              className="mt-4 rounded-xl bg-brand px-6 py-2.5 text-sm font-bold text-white hover:bg-brand-dark disabled:opacity-50"
            >
              {loadingPrep ? 'Building personalized prep guide...' : '🚀 Build Preparation Guide'}
            </button>
          </form>

          {loadingPrep && (
            <div className="rounded-2xl border border-brand/30 bg-brand-soft/60 p-8 text-center text-sm font-semibold text-brand">
              Preparing real-world concepts, interview Q&amp;As, and your action checklist...
            </div>
          )}

          {prepGuide && !loadingPrep && (
            <div className="space-y-6">
              <div className="rounded-3xl bg-gradient-to-r from-[#000047] to-[#000075] p-6 text-white">
                <span className="rounded-full bg-amber-400 px-3 py-0.5 text-xs font-extrabold text-[#000047]">
                  {prepGuide.target_kind === 'university'
                    ? '🎓 Exchange / Scholarship Prep (Overall Syllabus)'
                    : '💼 Professional Field & Interview Prep (Overall Syllabus)'}
                </span>
                <h3 className="mt-2.5 text-2xl font-extrabold">{prepGuide.title}</h3>
                <p dir="auto" className="mt-2 text-sm leading-relaxed text-blue-100">
                  {prepGuide.overview}
                </p>
              </div>

              {/* Typical Screening / Interview Percentage Breakdown */}
              {prepGuide.test_breakdown && (
                <div className="rounded-2xl border border-line bg-card p-6 shadow-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-lg font-extrabold text-[#000047]">
                      📊 Typical Test &amp; Interview Breakdown
                    </h4>
                    <span className="text-xs text-muted">
                      Estimated mix — check official portal for exact format
                    </span>
                  </div>

                  <div className="mt-4 grid gap-4 sm:grid-cols-3">
                    <div className="rounded-2xl border border-brand/25 bg-brand-soft/70 p-4">
                      <p className="text-xs font-bold uppercase tracking-wide text-brand">
                        💻 Technical / Core Field
                      </p>
                      <p className="mt-1 text-3xl font-extrabold text-[#000047]">
                        {prepGuide.test_breakdown.technical_percent}%
                      </p>
                    </div>
                    <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
                      <p className="text-xs font-bold uppercase tracking-wide text-amber-900">
                        🌍 General Knowledge &amp; Aptitude
                      </p>
                      <p className="mt-1 text-3xl font-extrabold text-amber-950">
                        {prepGuide.test_breakdown.general_knowledge_percent}%
                      </p>
                    </div>
                    <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
                      <p className="text-xs font-bold uppercase tracking-wide text-emerald-900">
                        🗣️ Behavioral / Panel / SOP
                      </p>
                      <p className="mt-1 text-3xl font-extrabold text-emerald-950">
                        {prepGuide.test_breakdown.behavioral_percent}%
                      </p>
                    </div>
                  </div>

                  {/* Combined Proportion Bar */}
                  <div className="mt-4 flex h-3.5 overflow-hidden rounded-full bg-line">
                    <div
                      className="bg-brand"
                      style={{ width: `${prepGuide.test_breakdown.technical_percent}%` }}
                      title={`Technical: ${prepGuide.test_breakdown.technical_percent}%`}
                    />
                    <div
                      className="bg-amber-400"
                      style={{ width: `${prepGuide.test_breakdown.general_knowledge_percent}%` }}
                      title={`General Knowledge: ${prepGuide.test_breakdown.general_knowledge_percent}%`}
                    />
                    <div
                      className="bg-emerald-500"
                      style={{ width: `${prepGuide.test_breakdown.behavioral_percent}%` }}
                      title={`Behavioral / Panel: ${prepGuide.test_breakdown.behavioral_percent}%`}
                    />
                  </div>

                  {prepGuide.test_breakdown.pattern_summary && (
                    <p dir="auto" className="mt-3 text-sm text-muted">
                      {prepGuide.test_breakdown.pattern_summary}
                    </p>
                  )}
                </div>
              )}

              {/* Most Frequently Appearing Topics */}
              {prepGuide.most_tested_topics?.length > 0 && (
                <div className="rounded-2xl border border-line bg-card p-6 shadow-xs">
                  <h4 className="text-lg font-extrabold text-[#000047]">
                    🔥 Topics That Appear Most Often
                  </h4>
                  <p className="mt-0.5 text-xs text-muted">
                    Focus on the top topics first to maximize your score across technical, general knowledge, and interview rounds.
                  </p>
                  <div className="mt-4 space-y-3">
                    {prepGuide.most_tested_topics.map((mt, idx) => (
                      <div key={idx} className="rounded-xl border border-line bg-page/60 p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-brand text-xs font-bold text-white">
                              {idx + 1}
                            </span>
                            <span className="font-bold text-[#000047]">{mt.topic}</span>
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                                /general/i.test(mt.category)
                                  ? 'bg-amber-100 text-amber-900'
                                  : /behav|panel/i.test(mt.category)
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : 'bg-brand-soft text-brand'
                              }`}
                            >
                              {mt.category}
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="text-xs font-extrabold text-[#000047]">
                              ~{mt.weight_percent}%
                            </span>
                            <Link
                              to={`/visuals?topic=${encodeURIComponent(mt.topic)}&tab=diagrams&auto=1`}
                              className="rounded-lg border border-line bg-white px-2.5 py-1 text-xs font-bold text-[#000047] hover:border-brand hover:text-brand"
                            >
                              🗺️ Visualize
                            </Link>
                          </div>
                        </div>
                        <div className="mt-2 h-2 rounded-full bg-line">
                          <div
                            className={`h-2 rounded-full ${
                              /general/i.test(mt.category)
                                ? 'bg-amber-400'
                                : /behav|panel/i.test(mt.category)
                                  ? 'bg-emerald-500'
                                  : 'bg-brand'
                            }`}
                            style={{ width: `${Math.min(100, Math.max(8, mt.weight_percent * 2.5))}%` }}
                          />
                        </div>
                        {mt.why_common && (
                          <p dir="auto" className="mt-1.5 text-xs text-muted">
                            {mt.why_common}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Key Professional Concepts */}
              {prepGuide.key_concepts?.length > 0 && (
                <div className="rounded-2xl border border-line bg-card p-6 shadow-xs">
                  <h4 className="text-lg font-extrabold text-[#000047]">
                    🧠 Overall Conceptual Topics Asked in the Field
                  </h4>
                  <div className="mt-4 space-y-4">
                    {prepGuide.key_concepts.map((c, idx) => (
                      <div key={idx} className="rounded-2xl border border-line bg-page/60 p-5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <h5 className="text-base font-extrabold text-[#000047]">
                              {idx + 1}. {c.concept}
                            </h5>
                            {c.category && (
                              <span className="rounded-full bg-brand-soft px-2.5 py-0.5 text-[11px] font-bold text-brand">
                                {c.category}
                              </span>
                            )}
                          </div>
                          <div className="flex gap-2">
                            <Link
                              to={`/visuals?topic=${encodeURIComponent(c.concept)}&tab=diagrams&auto=1`}
                              className="rounded-lg border border-line bg-white px-2.5 py-1 text-xs font-bold text-[#000047] hover:border-brand hover:text-brand"
                            >
                              🗺️ Visualize
                            </Link>
                            <Link
                              to={`/visuals?topic=${encodeURIComponent(c.concept)}&tab=video&auto=1`}
                              className="rounded-lg border border-brand bg-brand-soft px-2.5 py-1 text-xs font-bold text-brand hover:bg-brand hover:text-white"
                            >
                              🎬 Mini-Video
                            </Link>
                          </div>
                        </div>
                        <p dir="auto" className="mt-1 text-xs font-semibold text-brand">
                          Why it&apos;s asked: {c.why_asked}
                        </p>
                        <p dir="auto" className="mt-2 text-sm leading-relaxed text-ink">
                          {c.explanation_with_example}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Realistic Interview / Panel Questions with Category Filter */}
              {prepGuide.interview_questions?.length > 0 && (
                <div className="rounded-2xl border border-line bg-card p-6 shadow-xs">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h4 className="text-lg font-extrabold text-[#000047]">
                      🎤 Overall Conceptual, GK &amp; Panel Questions
                    </h4>
                    <div className="flex flex-wrap gap-1.5 text-xs font-bold">
                      {['all', 'Technical', 'General Knowledge', 'Problem-Solving', 'Behavioral'].map(
                        (cat) => (
                          <button
                            key={cat}
                            type="button"
                            onClick={() => setQuestionFilter(cat)}
                            className={`rounded-full px-3 py-1 transition ${
                              questionFilter === cat
                                ? 'bg-brand text-white'
                                : 'border border-line bg-page text-ink hover:border-brand'
                            }`}
                          >
                            {cat === 'all' ? 'All' : cat}
                          </button>
                        )
                      )}
                    </div>
                  </div>
                  <div className="mt-4 space-y-3">
                    {prepGuide.interview_questions
                      .filter(
                        (iq) =>
                          questionFilter === 'all' ||
                          (iq.category || '').toLowerCase().includes(questionFilter.toLowerCase())
                      )
                      .map((iq, idx) => {
                        const key = `${questionFilter}-${idx}`
                        const isOpen = Boolean(openAnswers[key])
                        return (
                          <div key={key} className="rounded-2xl border border-line bg-page/50 p-4">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span
                                className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                                  /general/i.test(iq.category)
                                    ? 'bg-amber-100 text-amber-900'
                                    : /behav|panel/i.test(iq.category)
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : 'bg-brand-soft text-brand'
                                }`}
                              >
                                {iq.category}
                              </span>
                              <button
                                type="button"
                                onClick={() => setOpenAnswers((p) => ({ ...p, [key]: !p[key] }))}
                                className="text-xs font-bold text-brand hover:underline"
                              >
                                {isOpen ? 'Hide strong answer' : 'Show strong model answer'}
                              </button>
                            </div>
                            <p dir="auto" className="mt-2 font-bold text-[#000047]">
                              Q{idx + 1}. {iq.question}
                            </p>
                            {isOpen && (
                              <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-ink">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-xs font-bold text-emerald-900">Strong Answer</span>
                                  {speechSupported && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleSpeak(`iq-${key}`, iq.strong_answer, prepGuide.language)
                                      }
                                      className="rounded-lg border border-line bg-white px-2.5 py-0.5 text-xs font-semibold text-ink"
                                    >
                                      {speakingKey === `iq-${key}` ? '⏹ Stop' : '🔊 Listen'}
                                    </button>
                                  )}
                                </div>
                                <p dir="auto" className="mt-1.5 leading-relaxed">
                                  {iq.strong_answer}
                                </p>
                              </div>
                            )}
                          </div>
                        )
                      })}
                  </div>
                </div>
              )}

              {/* Project / SOP Blueprint + Checklist */}
              <div className="grid gap-6 md:grid-cols-2">
                {prepGuide.project_or_sop_tip?.details && (
                  <div className="rounded-2xl border border-line bg-card p-6 shadow-xs">
                    <h4 className="text-base font-extrabold text-[#000047]">
                      💡 {prepGuide.project_or_sop_tip.heading}
                    </h4>
                    <p dir="auto" className="mt-2.5 text-sm leading-relaxed text-ink">
                      {prepGuide.project_or_sop_tip.details}
                    </p>
                  </div>
                )}

                {prepGuide.prep_checklist?.length > 0 && (
                  <div className="rounded-2xl border border-line bg-card p-6 shadow-xs">
                    <h4 className="text-base font-extrabold text-[#000047]">✅ Action Checklist</h4>
                    <div className="mt-3 space-y-2">
                      {prepGuide.prep_checklist.map((step, idx) => (
                        <label
                          key={idx}
                          className="flex cursor-pointer items-start gap-2.5 rounded-xl bg-page p-3 text-sm"
                        >
                          <input
                            type="checkbox"
                            checked={Boolean(checkedSteps[idx])}
                            onChange={() =>
                              setCheckedSteps((p) => ({ ...p, [idx]: !p[idx] }))
                            }
                            className="mt-1 h-4 w-4 accent-brand"
                          />
                          <span
                            dir="auto"
                            className={checkedSteps[idx] ? 'text-muted line-through' : 'text-ink'}
                          >
                            {step}
                          </span>
                        </label>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: SAVED HISTORY */}
      {tab === 'history' && (
        <div className="mt-6">
          {(profile.saved || []).length === 0 ? (
            <div className="rounded-2xl border border-line bg-card p-10 text-center text-sm text-muted">
              No saved recommendations or prep guides yet. Search for universities, internships, or generate a prep guide above!
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {profile.saved.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-line bg-card p-5 shadow-xs"
                >
                  <div>
                    <span className="rounded-full bg-brand-soft px-2.5 py-0.5 text-[11px] font-bold uppercase text-brand">
                      {item.kind}
                    </span>
                    <h3 className="mt-1.5 font-bold text-[#000047]">{item.title}</h3>
                    <p className="text-xs text-muted">
                      {new Date(item.created_at).toLocaleString()}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => reopenSaved(item)}
                      className="rounded-xl bg-brand px-4 py-2 text-xs font-bold text-white hover:bg-brand-dark"
                    >
                      Open
                    </button>
                    <button
                      type="button"
                      onClick={() => removeSaved(item)}
                      className="rounded-xl border border-line px-3 py-2 text-xs font-semibold text-muted hover:text-red-700"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </AppShell>
  )
}
