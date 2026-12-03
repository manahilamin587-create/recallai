import { Navigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'

export default function ProtectedRoute({ children }) {
  const { session, loading } = useAuth()
  if (loading) return <div className="min-h-screen bg-[#0B0B12] p-10 text-slate-400">Loading...</div>
  if (!session) return <Navigate to="/login" replace />
  return children
}
