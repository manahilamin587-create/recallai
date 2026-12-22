import { safeExternalUrl } from './safeUrl'
import { supabase } from './supabase'

const RAW_API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000'
const API_URL = (safeExternalUrl(RAW_API_URL) || 'http://localhost:3000').replace(/\/$/, '')
const REQUEST_TIMEOUT_MS = 90_000

async function getAccessToken(forceRefresh = false) {
  let existingToken = null
  try {
    const { data } = await supabase.auth.getSession()
    const session = data.session
    existingToken = session?.access_token || null
    const nowSec = Math.floor(Date.now() / 1000)
    const needsRefresh =
      forceRefresh || !session || (session.expires_at && session.expires_at - nowSec < 45)
    if (!needsRefresh && existingToken) {
      return existingToken
    }
  } catch {
    // Fall through to refresh attempt
  }

  try {
    const refreshed = await supabase.auth.refreshSession()
    if (!refreshed.error && refreshed.data?.session?.access_token) {
      return refreshed.data.session.access_token
    }
  } catch {
    // Transient network error reaching Supabase — keep existing token if we have one
  }
  return existingToken
}

async function safeFetch(url, options) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
  try {
    return await fetch(url, { ...options, signal: controller.signal })
  } catch (err) {
    if (err?.name === 'AbortError') {
      throw new Error('The request timed out. Please try again.')
    }
    throw new Error(
      'Could not connect to the RecallAI backend (port 3000). Check your internet connection and make sure the backend server is running.'
    )
  } finally {
    clearTimeout(timer)
  }
}

async function publicRequest(path, payload) {
  const response = await safeFetch(`${API_URL}${path}`, json('POST', payload))
  const body = await response.json().catch(() => ({}))
  if (!response.ok) {
    throw new Error(typeof body.detail === 'string' ? body.detail : 'Request failed.')
  }
  return body
}

async function request(path, options = {}) {
  const token = await getAccessToken(false)
  if (!token) {
    throw new Error('Your login session expired. Please sign out and sign in again.')
  }

  let response = await safeFetch(`${API_URL}${path}`, {
    ...options,
    headers: { ...(options.headers || {}), Authorization: `Bearer ${token}` },
  })

  if (response.status === 401) {
    const freshToken = await getAccessToken(true)
    if (freshToken && freshToken !== token) {
      response = await safeFetch(`${API_URL}${path}`, {
        ...options,
        headers: { ...(options.headers || {}), Authorization: `Bearer ${freshToken}` },
      })
    }
  }

  const body = await response.json().catch(() => ({}))
  if (!response.ok) {
    if (response.status === 401) {
      throw new Error('Your login session expired. Please sign out and sign in again.')
    }
    throw new Error(typeof body.detail === 'string' ? body.detail : 'Something went wrong.')
  }
  return body
}

const json = (method, payload) => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(payload),
})

export const api = {
  authLogin: (email, password) => publicRequest('/api/auth/login', { email, password }),
  authResetPassword: (email, redirectTo) =>
    publicRequest('/api/auth/reset-password', { email, redirect_to: redirectTo }),
  me: () => request('/api/me'),
  usage: () => request('/api/usage'),
  listDocuments: () => request('/api/documents'),
  getPages: (id) => request(`/api/documents/${id}/pages`),
  deleteDocument: (id) => request(`/api/documents/${id}`, { method: 'DELETE' }),
  reindex: (id) => request(`/api/documents/${id}/index`, { method: 'POST' }),
  uploadDocument: (file, docKind = 'notes') => {
    const form = new FormData()
    form.append('file', file)
    form.append('doc_kind', docKind)
    return request('/api/documents/upload', { method: 'POST', body: form })
  },
  uploadPastPaperPack: (title, files) => {
    const form = new FormData()
    form.append('title', title || '')
    for (const f of files) {
      form.append('files', f)
    }
    return request('/api/past-papers/upload-pack', { method: 'POST', body: form })
  },
  analyzePaper: (docId) => request(`/api/documents/${docId}/paper-analysis`, { method: 'POST' }),
  getPaperAnalysis: (docId) => request(`/api/documents/${docId}/paper-analysis`),
  generatePriorityNotes: (analysisId, payload) =>
    request(`/api/paper-analyses/${analysisId}/priority-notes`, json('POST', payload)),
  askPaperTutor: (analysisId, payload) =>
    request(`/api/paper-analyses/${analysisId}/tutor`, json('POST', payload)),
  generatePaperPractice: (analysisId, payload) =>
    request(
      `/api/paper-analyses/${analysisId}/practice`,
      json('POST', typeof payload === 'number' ? { count: payload } : payload)
    ),
  paperTrends: () => request('/api/paper-trends'),
  listDiagrams: () => request('/api/diagrams'),
  listDocumentDiagrams: (docId) => request(`/api/documents/${docId}/diagrams`),
  createDocumentDiagram: (docId, payload) =>
    request(`/api/documents/${docId}/diagrams`, json('POST', payload)),
  createTopicDiagram: (payload) => request('/api/diagrams/from-topic', json('POST', payload)),
  createStoryboard: (payload) => request('/api/diagrams/storyboard', json('POST', payload)),
  deleteDiagram: (id) => request(`/api/diagrams/${id}`, { method: 'DELETE' }),
  addYoutube: (url) => request('/api/youtube', json('POST', { url })),
  chat: (payload) => request('/api/chat', json('POST', payload)),
  listConversations: () => request('/api/conversations'),
  getConversation: (id) => request(`/api/conversations/${id}`),
  deleteConversation: (id) => request(`/api/conversations/${id}`, { method: 'DELETE' }),
  listSummaries: (docId) => request(`/api/documents/${docId}/summaries`),
  createSummary: (docId, payload) => request(`/api/documents/${docId}/summaries`, json('POST', payload)),
  deleteSummary: (id) => request(`/api/summaries/${id}`, { method: 'DELETE' }),
  listQuizzes: () => request('/api/quizzes'),
  createQuiz: (docId, payload) => request(`/api/documents/${docId}/quizzes`, json('POST', payload)),
  getQuiz: (id) => request(`/api/quizzes/${id}`),
  submitQuiz: (id, answers, durationSeconds = null) =>
    request(
      `/api/quizzes/${id}/attempts`,
      json('POST', { answers, duration_seconds: durationSeconds })
    ),
  deleteQuiz: (id) => request(`/api/quizzes/${id}`, { method: 'DELETE' }),
  listFlashcardSets: () => request('/api/flashcard-sets'),
  createFlashcards: (docId, payload) => request(`/api/documents/${docId}/flashcards`, json('POST', payload)),
  getFlashcardSet: (id) => request(`/api/flashcard-sets/${id}`),
  deleteFlashcardSet: (id) => request(`/api/flashcard-sets/${id}`, { method: 'DELETE' }),
  addFlashcard: (setId, payload) => request(`/api/flashcard-sets/${setId}/cards`, json('POST', payload)),
  updateFlashcard: (id, payload) => request(`/api/flashcards/${id}`, json('PATCH', payload)),
  reviewFlashcard: (id, rating) => request(`/api/flashcards/${id}/review`, json('POST', { rating })),
  dueFlashcards: () => request('/api/flashcards/due'),
  deleteFlashcard: (id) => request(`/api/flashcards/${id}`, { method: 'DELETE' }),
  dashboard: () => request('/api/dashboard'),
  listStudyPlans: () => request('/api/study-plans'),
  createStudyPlan: (payload) => request('/api/study-plans', json('POST', payload)),
  getStudyPlan: (id) => request(`/api/study-plans/${id}`),
  updateStudyTask: (id, done) => request(`/api/study-tasks/${id}`, json('PATCH', { done })),
  deleteStudyPlan: (id) => request(`/api/study-plans/${id}`, { method: 'DELETE' }),
  opportunityProfile: () => request('/api/opportunities/profile'),
  recommendUniversities: (payload) =>
    request('/api/opportunities/universities', json('POST', payload)),
  recommendInternships: (payload) =>
    request('/api/opportunities/internships', json('POST', payload)),
  prepareOpportunity: (payload) => request('/api/opportunities/prepare', json('POST', payload)),
  topicSubtopics: (payload) => request('/api/opportunities/topic-subtopics', json('POST', payload)),
  subtopicDetail: (payload) => request('/api/opportunities/subtopic-detail', json('POST', payload)),
  deleteSavedOpportunity: (id) => request(`/api/opportunities/saved/${id}`, { method: 'DELETE' }),
  listPlans: () => request('/api/plans'),
  listInvoices: () => request('/api/plans/invoices'),
  changePlan: (plan) => request('/api/plan', json('POST', { plan })),
  checkoutPlan: (payload) => request('/api/plans/checkout', json('POST', payload)),
}
