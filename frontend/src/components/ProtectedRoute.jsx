import { Navigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext.jsx'
import { isJwtActive } from '../security/clientSecurity'

export default function ProtectedRoute({ children }) {
  const { session, loading } = useAuth()
  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-page p-10 text-sm font-semibold text-muted">
        Verifying secure session...
      </div>
    )
  }
  if (!session || !isJwtActive(session.access_token)) {
    return <Navigate to="/login" replace />
  }
  return children
}
