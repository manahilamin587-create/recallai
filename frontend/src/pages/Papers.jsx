import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import AppShell from '../components/AppShell.jsx'
import SafeMarkdown from '../components/SafeMarkdown.jsx'
import { api } from '../lib/api'
import { isSpeechSynthesisSupported, speakText, stopSpeaking } from '../lib/speech'

const PRIORITY_BADGE = {
  high: 'bg-red-100 text-red-800',
  medium: 'bg-amber-100 text-amber-900',
  low: 'bg-brand-soft text-brand',
}

const PRIORITY_LABEL = {
  high: 'High priority · Study first',
  medium: 'Medium priority · Study next',
  low: 'Low priority · Quick review',
}

const DIFF_BADGE = {
  easy: 'bg-emerald-100 text-emerald-800',
  medium: 'bg-amber-100 text-amber-900',
  hard: 'bg-red-100 text-red-800',
}

const SUPPORTED_EXT_RE = /\.(jpe?g|png|webp|pdf|zip)$/i

const STYLES = [
  ['exam', 'Exam-oriented'],
  ['example', 'Example-based'],
  ['beginner', 'Beginner-friendly'],
  ['detailed', 'Detailed'],
  ['simple', 'Simple'],
]

export default function Papers() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const folderInputRef = useRef(null)
  const filesInputRef = useRef(null)

  const [documents, setDocuments] = useState([])
  const [loadingDocs, setLoadingDocs] = useState(true)
  const [showAllDocs, setShowAllDocs] = useState(false)
  const [selectedDocId, setSelectedDocId] = useState(searchParams.get('doc') || '')

  // Upload pack state
  const [packTitle, setPackTitle] = useState('')
  const [packFiles, setPackFiles] = useState([])
  const [autoAnalyze, setAutoAnalyze] = useState(true)
  const [uploadingPack, setUploadingPack] = useState(false)
  const [uploadInfo, setUploadInfo] = useState('')
  const [dragging, setDragging] = useState(false)

  // Analysis state
  const [analysis, setAnalysis] = useState(null)
  const [loadingAnalysis, setLoadingAnalysis] = useState(false)
  const [analyzing, setAnalyzing] = useState(false)
  const [activeTab, setActiveTab] = useState('weightage')
  const [trends, setTrends] = useState(null)

  // Priority notes state
  const [notesLang, setNotesLang] = useState('english')
  const [notesStyle, setNotesStyle] = useState('exam')
  const [generatingNotes, setGeneratingNotes] = useState(false)

  // Practice set state
  const [practiceCount, setPracticeCount] = useState(6)
  const [practiceLang, setPracticeLang] = useState('english')
  const [generatingPractice, setGeneratingPractice] = useState(false)
  const [openSolutions, setOpenSolutions] = useState({})

  // General AI Tutor state
  const [tutorTopic, setTutorTopic] = useState('')
  const [tutorQuestion, setTutorQuestion] = useState('')
  const [tutorLang, setTutorLang] = useState('english')
  const [tutorStyle, setTutorStyle] = useState('example')
  const [tutorMessages, setTutorMessages] = useState([])
  const [askingTutor, setAskingTutor] = useState(false)

  // Read aloud state
  const [speakingKey, setSpeakingKey] = useState(null)
  const speechSynthSupported = isSpeechSynthesisSupported()

  const [error, setError] = useState('')

  useEffect(() => {
    return () => stopSpeaking()
  }, [])

  async function loadDocs(preferDocId = '') {
    try {
      const data = await api.listDocuments()
      const docs = data.documents || []
      setDocuments(docs)
      const papers = docs.filter((d) => d.doc_kind === 'past_paper')
      const target =
        preferDocId ||
        selectedDocId ||
        searchParams.get('doc') ||
        papers[0]?.id ||
        docs[0]?.id ||
        ''
      if (target) {
        setSelectedDocId(target)
        const found = docs.find((d) => d.id === target)
        if (found && found.doc_kind !== 'past_paper') {
          setShowAllDocs(true)
        }
      }
    } catch (e) {
      setError(e.message)
    }
    setLoadingDocs(false)
  }

  async function loadTrends() {
    try {
      setTrends(await api.paperTrends())
    } catch {
      // Optional trends panel
    }
  }

  useEffect(() => {
    loadDocs()
    loadTrends()
  }, [])

  useEffect(() => {
    if (!selectedDocId) {
      setAnalysis(null)
      return
    }
    let cancelled = false
    setLoadingAnalysis(true)
    setError('')
    setTutorMessages([])
    stopSpeaking()
    setSpeakingKey(null)
    api
      .getPaperAnalysis(selectedDocId)
      .then((r) => {
        if (!cancelled) {
          setAnalysis(r.analysis || null)
          const savedLang = r.analysis?.content?.notes_language
          if (savedLang) setNotesLang(savedLang)
        }
      })
      .catch((e) => {
        if (!cancelled) setError(e.message)
      })
      .finally(() => {
        if (!cancelled) setLoadingAnalysis(false)
      })
    return () => {
      cancelled = true
    }
  }, [selectedDocId])

  function handlePickedFiles(fileList) {
    const valid = Array.from(fileList || []).filter((f) => SUPPORTED_EXT_RE.test(f.name))
    setPackFiles(valid)
    setUploadInfo('')
    if (valid.length === 0) {
      setError('No supported images (.jpg, .png, .webp), PDFs, or .zip files were found.')
      return
    }
    setError('')
    if (!packTitle.trim()) {
      const rel = valid[0].webkitRelativePath || ''
      const folderName = rel.includes('/') ? rel.split('/')[0] : valid[0].name.replace(/\.[^.]+$/, '')
      setPackTitle(folderName)
    }
  }

  async function handleUploadPack(e) {
    e.preventDefault()
    if (!packFiles.length || uploadingPack) return
    setError('')
    setUploadInfo('')
    setUploadingPack(true)
    try {
      const res = await api.uploadPastPaperPack(packTitle, packFiles)
      const doc = res.document
      setUploadInfo(
        `Read ${res.pages_extracted} past-paper page(s) using ${res.ai_requests_used} AI request(s).`
      )
      setPackFiles([])
      setPackTitle('')
      if (folderInputRef.current) folderInputRef.current.value = ''
      if (filesInputRef.current) filesInputRef.current.value = ''
      await loadDocs(doc.id)
      setSelectedDocId(doc.id)

      if (autoAnalyze) {
        setAnalyzing(true)
        try {
          const analyzed = await api.analyzePaper(doc.id)
          setAnalysis(analyzed.analysis)
          setActiveTab('weightage')
          loadTrends()
        } catch (err) {
          setError(`Uploaded successfully, but analysis failed: ${err.message}`)
        }
        setAnalyzing(false)
      }
    } catch (err) {
      setError(err.message)
    }
    setUploadingPack(false)
  }

  async function handleAnalyze() {
    if (!selectedDocId || analyzing) return
    setError('')
    setAnalyzing(true)
    try {
      const res = await api.analyzePaper(selectedDocId)
      setAnalysis(res.analysis)
      setActiveTab('weightage')
      loadTrends()
    } catch (err) {
      setError(err.message)
    }
    setAnalyzing(false)
  }

  async function handleGenerateNotes() {
    if (!analysis || generatingNotes) return
    setError('')
    setGeneratingNotes(true)
    try {
      const res = await api.generatePriorityNotes(analysis.id, {
        language: notesLang,
        style: notesStyle,
      })
      setAnalysis((prev) =>
        prev
          ? {
              ...prev,
              content: {
                ...prev.content,
                priority_notes: res.notes,
                notes_language: res.language,
                notes_style: res.style,
              },
            }
          : prev
      )
    } catch (err) {
      setError(err.message)
    }
    setGeneratingNotes(false)
  }

  async function handleAskTutor(
    e,
    overrideQuestion = null,
    overrideTopic = null,
    overrideLang = null
  ) {
    if (e) e.preventDefault()
    if (!analysis || askingTutor) return
    const q = (overrideQuestion ?? tutorQuestion).trim()
    const topic = overrideTopic ?? tutorTopic
    const langToUse = overrideLang || tutorLang
    if (!q) return
    setError('')
    stopSpeaking()
    setSpeakingKey(null)
    setTutorMessages((list) => [...list, { role: 'user', text: q, topic }])
    if (!overrideQuestion) setTutorQuestion('')
    setAskingTutor(true)
    try {
      const res = await api.askPaperTutor(analysis.id, {
        question: q,
        topic: topic || null,
        language: langToUse,
        style: tutorStyle,
      })
      setTutorMessages((list) => [
        ...list,
        {
          role: 'assistant',
          text: res.answer,
          language: res.language,
          style: tutorStyle,
        },
      ])
    } catch (err) {
      setError(err.message)
    }
    setAskingTutor(false)
  }

  async function handleGeneratePractice(mode = 'exam_style') {
    if (!analysis || generatingPractice) return
    setError('')
    setGeneratingPractice(true)
    try {
      const res = await api.generatePaperPractice(analysis.id, {
        count: Number(practiceCount),
        mode,
        language: practiceLang,
      })
      if (res.mode === 'interactive_quiz' && res.id) {
        navigate(`/quizzes/${res.id}`)
        return
      }
      if (res.practice_paper) {
        setAnalysis((prev) =>
          prev
            ? {
                ...prev,
                content: {
                  ...prev.content,
                  practice_paper: res.practice_paper,
                },
              }
            : prev
        )
        setOpenSolutions({})
        setActiveTab('practice')
      }
    } catch (err) {
      setError(err.message)
    }
    setGeneratingPractice(false)
  }

  function downloadPracticeMarkdown() {
    const paper = analysis?.content?.practice_paper
    if (!paper?.questions?.length) return
    const lines = [
      `# ${paper.title}`,
      `Total Marks: ${paper.total_marks}`,
      '',
      ...paper.questions.flatMap((q) => [
        `## ${q.number} — ${q.topic} (${q.marks} marks · ${q.type} · ${q.difficulty})`,
        '',
        q.question,
        '',
        '### Model Solution',
        q.model_solution || '—',
        '',
        ...(q.key_points?.length
          ? ['**Key points for full marks:**', ...q.key_points.map((k) => `- ${k}`), '']
          : []),
      ]),
    ]
    const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'practice-exam-paper.md'
    a.click()
    URL.revokeObjectURL(url)
  }

  function handleSpeak(key, text, lang = 'english', style = '') {
    if (!speechSynthSupported) return
    if (speakingKey === key) {
      stopSpeaking()
      setSpeakingKey(null)
      return
    }
    setSpeakingKey(key)
    const started = speakText(text, {
      language: lang,
      style,
      onEnd: () => setSpeakingKey((cur) => (cur === key ? null : cur)),
      onError: () => setSpeakingKey((cur) => (cur === key ? null : cur)),
    })
    if (!started) setSpeakingKey(null)
  }

  function downloadNotesMarkdown() {
    const notes = analysis?.content?.priority_notes
    if (!notes) return
    const slug = (analysis.content.document_title || 'priority-notes')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
    const blob = new Blob([notes], { type: 'text/markdown;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${slug}-priority-notes.md`
    a.click()
    URL.revokeObjectURL(url)
  }

  function jumpToTutorForTopic(topicName) {
    setTutorTopic(topicName)
    setActiveTab('tutor')
    const prompt = `Explain "${topicName}" clearly with concrete examples and tell me how to write a full-marks exam answer.`
    setTutorQuestion(prompt)
  }

  function askTutorAboutPracticeQuestion(q) {
    setTutorTopic(q.topic || '')
    setTutorLang(practiceLang)
    setActiveTab('tutor')
    const solutionPart = q.model_solution
      ? `\n\nModel solution to walk me through:\n${q.model_solution.slice(0, 1500)}`
      : ''
    const prompt =
      `Explain this exact practice exam question (${q.number}, ${q.marks} marks, topic: ${q.topic}) and walk me through the complete solution step by step with a simple intuitive example so I fully understand how to solve it in the exam:\n\nQuestion:\n${q.question}${solutionPart}`
    handleAskTutor(null, prompt, q.topic || '', practiceLang)
  }

  const pastPaperDocs = documents.filter((d) => d.doc_kind === 'past_paper')
  const selectableDocs = showAllDocs || pastPaperDocs.length === 0 ? documents : pastPaperDocs
  const content = analysis?.content
  const stats = content?.stats
  const topics = stats?.topics || []
  const questions = content?.questions || []
  const maxWeight = Math.max(...topics.map((t) => t.weight_percent), 1)
  const diffTotal =
    (stats?.difficulty_split?.easy || 0) +
    (stats?.difficulty_split?.medium || 0) +
    (stats?.difficulty_split?.hard || 0)

  const tabClass = (name) =>
    `rounded-xl px-4 py-2 text-sm font-semibold transition ${
      activeTab === name
        ? 'bg-brand text-white'
        : 'border border-line bg-card text-ink hover:bg-brand-soft'
    }`

  return (
    <AppShell>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold">Past Papers Analyzer</h1>
          <p className="mt-1 text-muted">
            Upload a folder of past-paper photos, a ZIP archive, or PDFs to get priority-wise topic weightage, study notes with examples, and an AI exam tutor.
          </p>
        </div>
      </div>

      <p className="mt-4 rounded-xl border border-line bg-card px-4 py-3 text-xs text-muted">
        <strong>Note:</strong> Topic weightage and priority rankings are calculated strictly from your uploaded past papers to help you decide what to revise first. RecallAI does not predict future exams.
      </p>

      {/* Upload Past Paper Pack (Folder / ZIP / Images / PDFs) */}
      <form
        onSubmit={handleUploadPack}
        onDragOver={(e) => {
          e.preventDefault()
          setDragging(true)
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault()
          setDragging(false)
          handlePickedFiles(e.dataTransfer.files)
        }}
        className={`mt-6 rounded-3xl border-2 border-dashed p-6 transition ${
          dragging ? 'border-brand bg-brand-soft' : 'border-line bg-card'
        }`}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold">Upload Past Paper Folder, ZIP, or Photos</h2>
            <p className="mt-1 text-xs text-muted">
              Select a whole folder of exam paper pictures, a .zip file, multiple .jpg/.png/.webp photos, or PDFs (up to 30 pages per pack).
            </p>
          </div>
          <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-ink">
            <input
              type="checkbox"
              checked={autoAnalyze}
              onChange={(e) => setAutoAnalyze(e.target.checked)}
            />
            Analyze immediately after upload
          </label>
        </div>

        <div className="mt-4 grid gap-3 md:grid-cols-[1fr_auto_auto]">
          <input
            type="text"
            value={packTitle}
            onChange={(e) => setPackTitle(e.target.value)}
            placeholder="Pack title (e.g. Web Engineering Past Papers 2021–2025)"
            disabled={uploadingPack}
            className="rounded-xl border border-line bg-white px-4 py-2.5 text-sm outline-none placeholder:text-muted focus:border-brand"
          />

          <input
            ref={folderInputRef}
            type="file"
            webkitdirectory=""
            directory=""
            multiple
            className="hidden"
            onChange={(e) => handlePickedFiles(e.target.files)}
          />
          <button
            type="button"
            disabled={uploadingPack}
            onClick={() => folderInputRef.current?.click()}
            className="rounded-xl border border-line bg-page px-4 py-2.5 text-sm font-semibold text-ink hover:bg-brand-soft disabled:opacity-50"
          >
            📁 Choose Folder
          </button>

          <input
            ref={filesInputRef}
            type="file"
            multiple
            accept=".zip,.pdf,image/jpeg,image/png,image/webp"
            className="hidden"
            onChange={(e) => handlePickedFiles(e.target.files)}
          />
          <button
            type="button"
            disabled={uploadingPack}
            onClick={() => filesInputRef.current?.click()}
            className="rounded-xl border border-line bg-page px-4 py-2.5 text-sm font-semibold text-ink hover:bg-brand-soft disabled:opacity-50"
          >
            🗂️ Choose ZIP / Photos / PDF
          </button>
        </div>

        {packFiles.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-page px-4 py-3 text-sm">
            <div>
              <span className="font-semibold text-brand">{packFiles.length} file(s) selected: </span>
              <span className="text-muted">
                {packFiles
                  .slice(0, 4)
                  .map((f) => f.name)
                  .join(', ')}
                {packFiles.length > 4 ? ` +${packFiles.length - 4} more` : ''}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={uploadingPack}
                onClick={() => setPackFiles([])}
                className="rounded-lg border border-line bg-white px-3 py-1.5 text-xs font-semibold text-muted hover:text-ink"
              >
                Clear
              </button>
              <button
                type="submit"
                disabled={uploadingPack}
                className="rounded-xl bg-brand px-5 py-2 text-sm font-semibold text-white hover:bg-brand-dark disabled:opacity-50"
              >
                {uploadingPack
                  ? 'Reading past paper photos with AI...'
                  : autoAnalyze
                    ? 'Upload & Analyze'
                    : 'Upload Pack'}
              </button>
            </div>
          </div>
        )}

        <p className="mt-3 text-[11px] text-muted">
          Photos and scanned pages are transcribed with Gemini Vision (1 AI request per 5 photos). Text PDFs use 0 OCR requests.
        </p>
      </form>

      {uploadInfo && (
        <p className="mt-4 rounded-xl bg-emerald-50 p-4 text-sm font-medium text-emerald-900">
          ✓ {uploadInfo}
        </p>
      )}
      {error && <p className="mt-4 rounded-xl bg-red-50 p-4 text-sm text-red-700">{error}</p>}

      {/* Select existing paper to analyze */}
      <div className="mt-6 rounded-2xl border border-line bg-card p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-bold">Select Past Paper to Analyze</h2>
          {pastPaperDocs.length > 0 && documents.length > pastPaperDocs.length && (
            <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-muted">
              <input
                type="checkbox"
                checked={showAllDocs}
                onChange={(e) => setShowAllDocs(e.target.checked)}
              />
              Show all library documents ({documents.length})
            </label>
          )}
        </div>

        {loadingDocs ? (
          <p className="mt-3 text-sm text-muted">Loading your documents...</p>
        ) : selectableDocs.length === 0 ? (
          <p className="mt-3 text-sm text-muted">
            No past papers yet. Upload a folder of photos, a ZIP file, or a PDF above (or mark a PDF as a past paper in{' '}
            <Link to="/library" className="font-semibold text-brand hover:underline">
              Library
            </Link>
            ).
          </p>
        ) : (
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <select
              value={selectedDocId}
              onChange={(e) => setSelectedDocId(e.target.value)}
              className="min-w-[16rem] flex-1 rounded-xl border border-line bg-white px-4 py-2.5 text-sm outline-none focus:border-brand"
            >
              {selectableDocs.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.doc_kind === 'past_paper' ? '📝 ' : '📄 '}
                  {d.title} ({d.page_count} {d.source_type === 'images' ? 'photos' : 'pages'})
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={handleAnalyze}
              disabled={!selectedDocId || analyzing}
              className="rounded-xl bg-brand px-6 py-2.5 text-sm font-semibold text-white hover:bg-brand-dark disabled:opacity-50"
            >
              {analyzing ? 'Analyzing questions...' : analysis ? 'Re-analyze' : 'Analyze Past Paper'}
            </button>
          </div>
        )}
      </div>

      {loadingAnalysis && <p className="mt-6 text-muted">Loading analysis...</p>}

      {!loadingAnalysis && selectedDocId && !analysis && !analyzing && (
        <div className="mt-6 rounded-2xl border border-line bg-card p-10 text-center text-muted">
          Click <strong className="text-ink">Analyze Past Paper</strong> above to extract all questions, rank topics by weightage, and unlock priority-wise study notes &amp; AI tutoring.
        </div>
      )}

      {/* Analysis Dashboard */}
      {analysis && stats && (
        <div className="mt-8">
          <div className="flex flex-wrap gap-2">
            <button onClick={() => setActiveTab('weightage')} className={tabClass('weightage')}>
              📊 Weightage &amp; Priority ({topics.length} topics)
            </button>
            <button onClick={() => setActiveTab('practice')} className={tabClass('practice')}>
              📝 Exam-Style Practice {content?.practice_paper ? '✓' : ''}
            </button>
            <button onClick={() => setActiveTab('notes')} className={tabClass('notes')}>
              📘 Priority Study Notes {content?.priority_notes ? '✓' : ''}
            </button>
            <button onClick={() => setActiveTab('tutor')} className={tabClass('tutor')}>
              ✨ Exam AI Tutor (General AI + Examples)
            </button>
          </div>

          {/* TAB 1: Weightage & Priority Plan */}
          {activeTab === 'weightage' && (
            <div className="mt-6 space-y-6">
              {/* Top Stats */}
              <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-4">
                <div className="rounded-2xl border border-line bg-card p-5">
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted">Questions Found</p>
                  <p className="mt-1 text-3xl font-extrabold text-brand">{stats.total_questions}</p>
                </div>
                <div className="rounded-2xl border border-line bg-card p-5">
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted">Total Marks</p>
                  <p className="mt-1 text-3xl font-extrabold">{stats.total_marks || 'N/A'}</p>
                </div>
                <div className="rounded-2xl border border-line bg-card p-5">
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted">Average Marks / Q</p>
                  <p className="mt-1 text-3xl font-extrabold">{stats.average_marks ?? 'N/A'}</p>
                </div>
                <div className="rounded-2xl border border-line bg-card p-5">
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted">#1 Study First</p>
                  <p className="mt-1 truncate text-lg font-extrabold text-red-700" title={topics[0]?.topic}>
                    {topics[0]?.topic || '—'}
                  </p>
                  {topics[0] && (
                    <p className="text-xs text-muted">{topics[0].weight_percent}% weightage</p>
                  )}
                </div>
              </div>

              {/* Priority-Ranked Topic Weightage Chart */}
              <div className="rounded-2xl border border-line bg-card p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-lg font-bold">Topic Weightage &amp; Study Order (Highest First)</h3>
                    <p className="text-xs text-muted">
                      Ranked by frequency across papers and marks share — start from #1 to cover the highest-weightage topics first.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveTab('notes')}
                    className="rounded-xl bg-brand px-4 py-2 text-xs font-semibold text-white hover:bg-brand-dark"
                  >
                    Generate Priority Notes →
                  </button>
                </div>

                <div className="mt-5 space-y-4">
                  {topics.map((t) => (
                    <div key={t.topic} className="rounded-xl border border-line bg-page/60 p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-brand text-xs font-bold text-white">
                            {t.rank}
                          </span>
                          <span className="font-bold">{t.topic}</span>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                              PRIORITY_BADGE[t.priority] || PRIORITY_BADGE.low
                            }`}
                          >
                            {PRIORITY_LABEL[t.priority] || t.priority}
                          </span>
                        </div>
                        <div className="flex items-center gap-3 text-xs">
                          <span className="font-semibold text-ink">
                            {t.weight_percent}% · {t.count} Q{t.count === 1 ? '' : 's'}
                            {t.marks > 0 ? ` · ${t.marks} marks` : ''}
                          </span>
                          <button
                            type="button"
                            onClick={() => jumpToTutorForTopic(t.topic)}
                            className="rounded-lg border border-brand bg-white px-2.5 py-1 font-semibold text-brand hover:bg-brand hover:text-white"
                          >
                            Explain with example →
                          </button>
                          <Link
                            to={`/visuals?topic=${encodeURIComponent(t.topic)}&doc=${selectedDocId}&tab=diagrams&auto=1`}
                            className="rounded-lg border border-line bg-white px-2.5 py-1 font-semibold text-ink hover:border-brand hover:bg-brand-soft hover:text-brand"
                          >
                            🗺️ Visualize
                          </Link>
                          <Link
                            to={`/visuals?topic=${encodeURIComponent(t.topic)}&doc=${selectedDocId}&tab=video&auto=1`}
                            className="rounded-lg border border-brand bg-brand-soft px-2.5 py-1 font-semibold text-brand hover:bg-brand hover:text-white"
                          >
                            🎬 Mini-Video
                          </Link>
                        </div>
                      </div>
                      <div className="mt-2.5 h-2.5 rounded-full bg-line">
                        <div
                          className={`h-2.5 rounded-full ${
                            t.priority === 'high'
                              ? 'bg-red-500'
                              : t.priority === 'medium'
                                ? 'bg-amber-500'
                                : 'bg-brand'
                          }`}
                          style={{ width: `${Math.max(6, (t.weight_percent / maxWeight) * 100)}%` }}
                        />
                      </div>
                      {t.command_words?.length > 0 && (
                        <p className="mt-2 text-xs text-muted">
                          Common command words: <span className="font-medium text-ink">{t.command_words.join(', ')}</span>
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Command Words + Difficulty Split + Practice Generator */}
              <div className="grid gap-6 md:grid-cols-2">
                <div className="rounded-2xl border border-line bg-card p-6">
                  <h3 className="font-bold">Command Words</h3>
                  <p className="mt-1 text-xs text-muted">How questions ask you to respond in the exam.</p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    {(stats.command_words || []).map((cw) => (
                      <span
                        key={cw.word}
                        className="rounded-full border border-line bg-page px-3 py-1 text-xs font-semibold text-ink"
                      >
                        {cw.word} <span className="text-brand">({cw.count})</span>
                      </span>
                    ))}
                  </div>

                  <h3 className="mt-6 font-bold">Difficulty Split</h3>
                  {diffTotal > 0 && (
                    <div className="mt-3 space-y-2">
                      {(['easy', 'medium', 'hard']).map((level) => {
                        const val = stats.difficulty_split?.[level] || 0
                        const pct = Math.round((100 * val) / diffTotal)
                        return (
                          <div key={level} className="flex items-center gap-3 text-xs">
                            <span className="w-16 font-semibold capitalize">{level}</span>
                            <div className="h-2.5 flex-1 rounded-full bg-line">
                              <div
                                className={`h-2.5 rounded-full ${
                                  level === 'easy'
                                    ? 'bg-emerald-500'
                                    : level === 'medium'
                                      ? 'bg-amber-500'
                                      : 'bg-red-500'
                                }`}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                            <span className="w-16 text-right text-muted">
                              {val} ({pct}%)
                            </span>
                          </div>
                        )
                      })}
                    </div>
                  )}
                </div>

                <div className="flex flex-col justify-between rounded-2xl border border-line bg-card p-6">
                  <div>
                    <h3 className="font-bold">Generate Exam-Style Practice Questions</h3>
                    <p className="mt-1 text-sm text-muted">
                      Matches your past paper&apos;s real exam format (subjective, analytical, derivations, proofs, numericals — NOT forced MCQs!) with marks &amp; step-by-step model solutions.
                    </p>
                    <div className="mt-4 grid grid-cols-2 gap-3">
                      <label className="block text-xs font-semibold">
                        Questions
                        <select
                          value={practiceCount}
                          onChange={(e) => setPracticeCount(e.target.value)}
                          className="mt-1 w-full rounded-xl border border-line bg-white px-3 py-2 text-sm outline-none focus:border-brand"
                        >
                          {[4, 6, 8, 10].map((n) => (
                            <option key={n} value={n}>
                              {n} questions
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="block text-xs font-semibold">
                        Solution Language
                        <select
                          value={practiceLang}
                          onChange={(e) => setPracticeLang(e.target.value)}
                          className="mt-1 w-full rounded-xl border border-line bg-white px-3 py-2 text-sm outline-none focus:border-brand"
                        >
                          <option value="english">English</option>
                          <option value="roman_urdu">Roman Urdu</option>
                        </select>
                      </label>
                    </div>
                  </div>
                  <div className="mt-5 space-y-2">
                    <button
                      type="button"
                      onClick={() => handleGeneratePractice('exam_style')}
                      disabled={generatingPractice}
                      className="w-full rounded-xl bg-brand px-5 py-3 text-sm font-semibold text-white hover:bg-brand-dark disabled:opacity-50"
                    >
                      {generatingPractice ? 'Writing exam-style practice paper...' : 'Generate Exam-Style Practice Paper'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleGeneratePractice('interactive_quiz')}
                      disabled={generatingPractice}
                      className="w-full rounded-xl border border-line bg-page px-4 py-2 text-xs font-semibold text-muted hover:bg-brand-soft hover:text-brand disabled:opacity-50"
                    >
                      Or create an interactive MCQ / T-F quiz instead
                    </button>
                  </div>
                </div>
              </div>

              {/* Questions Table */}
              <div className="rounded-2xl border border-line bg-card p-6">
                <h3 className="font-bold">Extracted Questions ({questions.length})</h3>
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-line text-xs uppercase text-muted">
                        <th className="py-2 pr-3">#</th>
                        <th className="py-2 pr-3">Topic</th>
                        <th className="py-2 pr-3">Command</th>
                        <th className="py-2 pr-3">Type</th>
                        <th className="py-2 pr-3">Difficulty</th>
                        <th className="py-2 pr-3">Marks</th>
                        <th className="py-2">Question Summary</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {questions.map((q, idx) => (
                        <tr key={idx} className="align-top">
                          <td className="py-3 pr-3 font-semibold whitespace-nowrap">{q.number}</td>
                          <td className="py-3 pr-3 font-medium">{q.topic}</td>
                          <td className="py-3 pr-3 capitalize text-muted">{q.command_word}</td>
                          <td className="py-3 pr-3 uppercase text-xs text-muted">{q.type}</td>
                          <td className="py-3 pr-3">
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${
                                DIFF_BADGE[q.difficulty] || DIFF_BADGE.medium
                              }`}
                            >
                              {q.difficulty}
                            </span>
                          </td>
                          <td className="py-3 pr-3 whitespace-nowrap">{q.marks ?? '—'}</td>
                          <td className="py-3 text-muted">{q.question_summary || '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 1B: Exam-Style Practice Paper */}
          {activeTab === 'practice' && (
            <div className="mt-6 rounded-2xl border border-line bg-card p-6">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <h3 className="text-lg font-bold">Exam-Style Practice Questions (Matches Past Paper Format)</h3>
                  <p className="mt-1 text-xs text-muted">
                    Original exam-level subjective, numerical, design, and analytical questions weighted toward your High-Priority topics — with step-by-step model solutions.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={practiceCount}
                    onChange={(e) => setPracticeCount(e.target.value)}
                    className="rounded-xl border border-line bg-white px-3 py-2 text-xs font-semibold outline-none focus:border-brand"
                  >
                    {[4, 6, 8, 10].map((n) => (
                      <option key={n} value={n}>
                        {n} questions
                      </option>
                    ))}
                  </select>
                  <select
                    value={practiceLang}
                    onChange={(e) => setPracticeLang(e.target.value)}
                    className="rounded-xl border border-line bg-white px-3 py-2 text-xs font-semibold outline-none focus:border-brand"
                  >
                    <option value="english">English</option>
                    <option value="roman_urdu">Roman Urdu</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => handleGeneratePractice('exam_style')}
                    disabled={generatingPractice}
                    className="rounded-xl bg-brand px-5 py-2 text-sm font-semibold text-white hover:bg-brand-dark disabled:opacity-50"
                  >
                    {generatingPractice
                      ? 'Generating...'
                      : content?.practice_paper
                        ? 'Generate New Paper'
                        : 'Generate Exam Questions'}
                  </button>
                </div>
              </div>

              {content?.practice_paper?.questions?.length > 0 ? (
                <div className="mt-6 space-y-4 border-t border-line pt-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h4 className="font-extrabold">{content.practice_paper.title}</h4>
                      <p className="text-xs text-muted">
                        {content.practice_paper.questions.length} questions · Total{' '}
                        {content.practice_paper.total_marks} marks
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={downloadPracticeMarkdown}
                      className="rounded-xl border border-line bg-white px-3.5 py-1.5 text-xs font-semibold text-ink hover:bg-brand-soft"
                    >
                      ⬇ Download .md
                    </button>
                  </div>

                  {content.practice_paper.questions.map((q, idx) => {
                    const isOpen = Boolean(openSolutions[idx])
                    return (
                      <div key={idx} className="rounded-2xl border border-line bg-page/60 p-5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                            <span className="rounded-lg bg-brand px-2.5 py-0.5 text-white">
                              {q.number}
                            </span>
                            <span className="rounded-full bg-white px-2.5 py-0.5 text-ink border border-line">
                              {q.topic}
                            </span>
                            <span
                              className={`rounded-full px-2.5 py-0.5 ${
                                PRIORITY_BADGE[q.priority] || PRIORITY_BADGE.medium
                              }`}
                            >
                              {q.priority} priority
                            </span>
                            <span className="uppercase text-muted">{q.type}</span>
                            <span
                              className={`rounded-full px-2 py-0.5 capitalize ${
                                DIFF_BADGE[q.difficulty] || DIFF_BADGE.medium
                              }`}
                            >
                              {q.difficulty}
                            </span>
                          </div>
                          <span className="rounded-full bg-white px-3 py-1 text-xs font-extrabold text-brand border border-line">
                            {q.marks} marks
                          </span>
                        </div>

                        <div dir="auto" className="md mt-3 text-sm font-semibold text-ink">
                          <SafeMarkdown>{q.question}</SafeMarkdown>
                        </div>

                        <div className="mt-4 flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              setOpenSolutions((prev) => ({ ...prev, [idx]: !prev[idx] }))
                            }
                            className="rounded-xl border border-brand bg-white px-4 py-1.5 text-xs font-semibold text-brand hover:bg-brand hover:text-white"
                          >
                            {isOpen ? 'Hide Model Solution' : 'Show Model Solution & Key Points'}
                          </button>
                          <button
                            type="button"
                            onClick={() => askTutorAboutPracticeQuestion(q)}
                            disabled={askingTutor}
                            className="rounded-xl border border-brand bg-brand-soft px-3.5 py-1.5 text-xs font-semibold text-brand hover:bg-brand hover:text-white disabled:opacity-50"
                          >
                            ✨ Explain Question &amp; Solution with AI Tutor →
                          </button>
                        </div>

                        {isOpen && (
                          <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4">
                            <div className="flex items-center justify-between gap-2">
                              <p className="text-xs font-bold uppercase tracking-wide text-emerald-900">
                                Model Step-by-Step Solution
                              </p>
                              {speechSynthSupported && q.model_solution && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleSpeak(
                                      `sol-${idx}`,
                                      q.model_solution,
                                      content.practice_paper.language || practiceLang,
                                      'exam'
                                    )
                                  }
                                  className="rounded-lg border border-line bg-white px-2.5 py-1 text-xs font-semibold text-ink hover:bg-page"
                                >
                                  {speakingKey === `sol-${idx}` ? '⏹ Stop' : '🔊 Read aloud'}
                                </button>
                              )}
                            </div>
                            <div dir="auto" className="md mt-2 text-sm text-ink">
                              <SafeMarkdown>{q.model_solution}</SafeMarkdown>
                            </div>
                            {q.key_points?.length > 0 && (
                              <div className="mt-3 border-t border-emerald-200 pt-3">
                                <p className="text-xs font-bold text-emerald-900">
                                  Key points graders look for:
                                </p>
                                <ul className="mt-1 list-disc pl-5 text-xs text-emerald-950 space-y-1">
                                  {q.key_points.map((kp, kIdx) => (
                                    <li key={kIdx}>{kp}</li>
                                  ))}
                                </ul>
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              ) : (
                <div className="mt-6 rounded-2xl border border-line bg-page p-10 text-center text-sm text-muted">
                  Click <strong className="text-ink">Generate Exam Questions</strong> above to create authentic practice problems matching your uploaded past paper&apos;s real exam format (with marks &amp; worked solutions).
                </div>
              )}
            </div>
          )}

          {/* TAB 2: Priority-Wise Study Notes */}
          {activeTab === 'notes' && (
            <div className="mt-6 rounded-2xl border border-line bg-card p-6">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <h3 className="text-lg font-bold">Priority-Wise Study Notes (With Examples)</h3>
                  <p className="mt-1 text-xs text-muted">
                    Covers your highest-weightage topics first using general AI knowledge, worked examples, and exam tips. Verify key syllabus details.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <div className="inline-flex rounded-xl border border-line bg-page p-1 text-xs font-semibold">
                    <button
                      type="button"
                      onClick={() => setNotesLang('english')}
                      className={`rounded-lg px-3 py-1.5 ${
                        notesLang === 'english' ? 'bg-brand text-white' : 'text-ink hover:bg-brand-soft'
                      }`}
                    >
                      English
                    </button>
                    <button
                      type="button"
                      onClick={() => setNotesLang('roman_urdu')}
                      className={`rounded-lg px-3 py-1.5 ${
                        notesLang === 'roman_urdu' ? 'bg-brand text-white' : 'text-ink hover:bg-brand-soft'
                      }`}
                    >
                      Roman Urdu
                    </button>
                  </div>
                  <select
                    value={notesStyle}
                    onChange={(e) => setNotesStyle(e.target.value)}
                    className="rounded-xl border border-line bg-white px-3 py-2 text-xs font-semibold outline-none focus:border-brand"
                  >
                    {STYLES.map(([v, l]) => (
                      <option key={v} value={v}>
                        {l}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={handleGenerateNotes}
                    disabled={generatingNotes}
                    className="rounded-xl bg-brand px-5 py-2 text-sm font-semibold text-white hover:bg-brand-dark disabled:opacity-50"
                  >
                    {generatingNotes
                      ? 'Writing priority notes...'
                      : content?.priority_notes
                        ? 'Regenerate Notes'
                        : 'Generate Priority Notes'}
                  </button>
                </div>
              </div>

              {content?.priority_notes ? (
                <div className="mt-6 border-t border-line pt-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="rounded-full bg-brand-soft px-3 py-1 text-xs font-semibold text-brand">
                      ✨ General AI Priority Notes ·{' '}
                      {content.notes_language === 'roman_urdu' ? 'Roman Urdu' : 'English'}
                    </span>
                    <div className="flex gap-2">
                      {speechSynthSupported && (
                        <button
                          type="button"
                          onClick={() =>
                            handleSpeak(
                              'priority-notes',
                              content.priority_notes,
                              content.notes_language || notesLang,
                              content.notes_style || notesStyle
                            )
                          }
                          className="rounded-xl border border-line bg-white px-3 py-1.5 text-xs font-semibold text-ink hover:bg-page"
                        >
                          {speakingKey === 'priority-notes' ? '⏹ Stop reading' : '🔊 Read aloud'}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={downloadNotesMarkdown}
                        className="rounded-xl border border-line bg-white px-3 py-1.5 text-xs font-semibold text-ink hover:bg-brand-soft"
                      >
                        ⬇ Download .md
                      </button>
                    </div>
                  </div>
                  <div dir="auto" className="md mt-4 text-sm">
                    <SafeMarkdown>{content.priority_notes}</SafeMarkdown>
                  </div>
                </div>
              ) : (
                <div className="mt-6 rounded-2xl border border-line bg-page p-10 text-center text-sm text-muted">
                  Choose <strong className="text-ink">English</strong> or{' '}
                  <strong className="text-ink">Roman Urdu</strong> above and click{' '}
                  <strong className="text-ink">Generate Priority Notes</strong> to build your ordered revision guide starting from #1 {topics[0]?.topic}.
                </div>
              )}
            </div>
          )}

          {/* TAB 3: General AI Exam Tutor */}
          {activeTab === 'tutor' && (
            <div className="mt-6 rounded-2xl border border-line bg-card p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-lg font-bold">Exam Prep AI Tutor (General AI + Examples)</h3>
                  <p className="mt-1 text-xs text-muted">
                    Uses general subject knowledge and concrete examples to help you understand past-paper topics — even when you only uploaded exam paper photos.
                  </p>
                </div>
                <span className="rounded-full bg-brand-soft px-3 py-1 text-xs font-semibold text-brand">
                  ✨ General AI — verify with your syllabus
                </span>
              </div>

              {/* Quick High-Priority Topic Chips */}
              {topics.length > 0 && (
                <div className="mt-4">
                  <p className="text-xs font-semibold text-muted">Quick explain a high-priority topic:</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {topics.slice(0, 8).map((t) => (
                      <button
                        key={t.topic}
                        type="button"
                        disabled={askingTutor}
                        onClick={() =>
                          handleAskTutor(
                            null,
                            `Explain "${t.topic}" clearly with a simple real-world example and show how to write a full-marks exam answer.`,
                            t.topic
                          )
                        }
                        className="rounded-full border border-line bg-page px-3 py-1 text-xs font-semibold text-ink hover:border-brand hover:bg-brand-soft hover:text-brand disabled:opacity-50"
                      >
                        #{t.rank} {t.topic} ({t.weight_percent}%)
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Tutor Messages */}
              <div className="mt-5 max-h-[28rem] space-y-4 overflow-y-auto rounded-2xl border border-line bg-page/50 p-4">
                {tutorMessages.length === 0 ? (
                  <p className="py-10 text-center text-sm text-muted">
                    Click any priority topic chip above, or type a question below to get an explanation with clear examples in English or Roman Urdu.
                  </p>
                ) : (
                  tutorMessages.map((m, idx) =>
                    m.role === 'user' ? (
                      <div key={idx} className="flex justify-end">
                        <div dir="auto" className="max-w-[80%] rounded-2xl rounded-br-md bg-brand px-4 py-3 text-sm text-white">
                          {m.text}
                        </div>
                      </div>
                    ) : (
                      <div key={idx} className="flex justify-start">
                        <div className="max-w-[90%] rounded-2xl rounded-bl-md border border-line bg-card px-4 py-3 text-sm shadow-sm">
                          <span className="inline-block rounded-full bg-brand-soft px-2.5 py-0.5 text-[11px] font-semibold text-brand">
                            ✨ General AI with examples
                          </span>
                          <div dir="auto" className="md mt-2 text-sm">
                            <SafeMarkdown>{m.text}</SafeMarkdown>
                          </div>
                          {speechSynthSupported && (
                            <button
                              type="button"
                              onClick={() => handleSpeak(`tutor-${idx}`, m.text, m.language, m.style)}
                              className="mt-2 rounded-lg border border-line bg-page px-2.5 py-1 text-xs font-semibold text-ink hover:bg-brand-soft"
                            >
                              {speakingKey === `tutor-${idx}` ? '⏹ Stop reading' : '🔊 Read aloud'}
                            </button>
                          )}
                        </div>
                      </div>
                    )
                  )
                )}
                {askingTutor && <p className="text-sm text-muted">Preparing explanation with examples...</p>}
              </div>

              {/* Tutor Input */}
              <form onSubmit={handleAskTutor} className="mt-4 space-y-3">
                <div className="flex flex-wrap items-center gap-3">
                  <div className="inline-flex rounded-xl border border-line bg-page p-1 text-xs font-semibold">
                    <span className="px-2 py-1 text-muted">Reply in:</span>
                    <button
                      type="button"
                      onClick={() => setTutorLang('english')}
                      className={`rounded-lg px-3 py-1 ${
                        tutorLang === 'english' ? 'bg-brand text-white' : 'text-ink hover:bg-brand-soft'
                      }`}
                    >
                      English
                    </button>
                    <button
                      type="button"
                      onClick={() => setTutorLang('roman_urdu')}
                      className={`rounded-lg px-3 py-1 ${
                        tutorLang === 'roman_urdu' ? 'bg-brand text-white' : 'text-ink hover:bg-brand-soft'
                      }`}
                    >
                      Roman Urdu
                    </button>
                  </div>
                  <select
                    value={tutorStyle}
                    onChange={(e) => setTutorStyle(e.target.value)}
                    className="rounded-xl border border-line bg-white px-3 py-1.5 text-xs font-semibold outline-none focus:border-brand"
                  >
                    {STYLES.map(([v, l]) => (
                      <option key={v} value={v}>
                        {l}
                      </option>
                    ))}
                  </select>
                  {tutorTopic && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-brand-soft px-3 py-1 text-xs font-semibold text-brand">
                      Topic: {tutorTopic}
                      <button type="button" onClick={() => setTutorTopic('')} className="ml-1 hover:text-ink">
                        ×
                      </button>
                    </span>
                  )}
                </div>

                <div className="flex gap-2">
                  <input
                    dir="auto"
                    value={tutorQuestion}
                    onChange={(e) => setTutorQuestion(e.target.value)}
                    placeholder="Ask anything about these past paper topics (e.g. Explain Normalization with an example)..."
                    className="flex-1 rounded-xl border border-line bg-white px-4 py-3 text-sm outline-none placeholder:text-muted focus:border-brand"
                  />
                  <button
                    type="submit"
                    disabled={askingTutor || !tutorQuestion.trim()}
                    className="rounded-xl bg-brand px-6 py-3 text-sm font-semibold text-white hover:bg-brand-dark disabled:opacity-50"
                  >
                    Ask Tutor
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      )}

      {/* Cross-Paper Trends (when 2+ papers analyzed) */}
      {trends && trends.analyzed_papers >= 2 && trends.stats?.topics?.length > 0 && (
        <div className="mt-10 rounded-2xl border border-line bg-card p-6">
          <h2 className="text-lg font-bold">
            Across All Your Analyzed Past Papers ({trends.analyzed_papers} papers)
          </h2>
          <p className="mt-1 text-xs text-muted">
            Most frequently tested topics across every past paper you have analyzed.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            {trends.stats.topics.slice(0, 10).map((t) => (
              <span
                key={t.topic}
                className="rounded-full border border-line bg-page px-3.5 py-1.5 text-xs font-semibold text-ink"
              >
                #{t.rank} {t.topic}{' '}
                <span className="text-brand">
                  ({t.count} Qs · {t.weight_percent}%)
                </span>
              </span>
            ))}
          </div>
        </div>
      )}
    </AppShell>
  )
}
