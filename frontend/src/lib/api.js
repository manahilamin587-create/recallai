import { supabase } from './supabase'

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000'

async function getAccessToken(forceRefresh = false) {
  if (forceRefresh) {
    const { data, error } = await supabase.auth.refreshSession()
    return error ? null : data.session?.access_token || null
  }
  const { data } = await supabase.auth.getSession()
  const session = data.session
  const nowSec = Math.floor(Date.now() / 1000)
  if (!session || (session.expires_at && session.expires_at - nowSec < 30)) {
    const refreshed = await supabase.auth.refreshSession()
    return refreshed.error ? session?.access_token || null : refreshed.data.session?.access_token || null
  }
  return session.access_token
}

async function request(path, options = {}) {
  let token = await getAccessToken(false)
  if (!token) {
    throw new Error('Your login session expired. Please sign out and sign in again.')
  }

  let response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: { ...(options.headers || {}), Authorization: `Bearer ${token}` },
  })

  if (response.status === 401) {
    const freshToken = await getAccessToken(true)
    if (freshToken && freshToken !== token) {
      response = await fetch(`${API_URL}${path}`, {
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
  submitQuiz: (id, answers) => request(`/api/quizzes/${id}/attempts`, json('POST', { answers })),
  deleteQuiz: (id) => request(`/api/quizzes/${id}`, { method: 'DELETE' }),
  listFlashcardSets: () => request('/api/flashcard-sets'),
  createFlashcards: (docId, payload) => request(`/api/documents/${docId}/flashcards`, json('POST', payload)),
  getFlashcardSet: (id) => request(`/api/flashcard-sets/${id}`),
  deleteFlashcardSet: (id) => request(`/api/flashcard-sets/${id}`, { method: 'DELETE' }),
  addFlashcard: (setId, payload) => request(`/api/flashcard-sets/${setId}/cards`, json('POST', payload)),
  updateFlashcard: (id, payload) => request(`/api/flashcards/${id}`, json('PATCH', payload)),
  deleteFlashcard: (id) => request(`/api/flashcards/${id}`, { method: 'DELETE' }),
  dashboard: () => request('/api/dashboard'),
  listPlans: () => request('/api/plans'),
  changePlan: (plan) => request('/api/plan', json('POST', { plan })),
}
