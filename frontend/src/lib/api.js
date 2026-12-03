import { supabase } from './supabase'

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000'

async function request(path, options = {}) {
  const { data } = await supabase.auth.getSession()
  const token = data.session?.access_token
  const headers = { ...(options.headers || {}), Authorization: `Bearer ${token}` }
  const response = await fetch(`${API_URL}${path}`, { ...options, headers })
  const body = await response.json().catch(() => ({}))
  if (!response.ok) {
    throw new Error(typeof body.detail === 'string' ? body.detail : 'Something went wrong.')
  }
  return body
}

export const api = {
  me: () => request('/api/me'),
  listDocuments: () => request('/api/documents'),
  getPages: (id) => request(`/api/documents/${id}/pages`),
  deleteDocument: (id) => request(`/api/documents/${id}`, { method: 'DELETE' }),
  uploadDocument: (file) => {
    const form = new FormData()
    form.append('file', file)
    return request('/api/documents/upload', { method: 'POST', body: form })
  },
}
