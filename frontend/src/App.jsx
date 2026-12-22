import { Routes, Route } from 'react-router-dom'
import Landing from './pages/Landing.jsx'
import Login from './pages/Login.jsx'
import Register from './pages/Register.jsx'
import ResetPassword from './pages/ResetPassword.jsx'
import Dashboard from './pages/Dashboard.jsx'
import Library from './pages/Library.jsx'
import DocumentView from './pages/DocumentView.jsx'
import Chat from './pages/Chat.jsx'
import GeneralTutor from './pages/GeneralTutor.jsx'
import Quizzes from './pages/Quizzes.jsx'
import QuizTake from './pages/QuizTake.jsx'
import Flashcards from './pages/Flashcards.jsx'
import FlashcardSet from './pages/FlashcardSet.jsx'
import Papers from './pages/Papers.jsx'
import Planner from './pages/Planner.jsx'
import Opportunities from './pages/Opportunities.jsx'
import VisualStudio from './pages/VisualStudio.jsx'
import Plans from './pages/Plans.jsx'
import ProtectedRoute from './components/ProtectedRoute.jsx'
import { ThemeProvider } from './context/ThemeContext.jsx'
import { VoiceProvider } from './context/VoiceContext.jsx'

export default function App() {
  return (
    <ThemeProvider>
      <VoiceProvider>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route path="/dashboard" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
          <Route path="/library" element={<ProtectedRoute><Library /></ProtectedRoute>} />
          <Route path="/documents/:id" element={<ProtectedRoute><DocumentView /></ProtectedRoute>} />
          <Route path="/chat" element={<ProtectedRoute><Chat /></ProtectedRoute>} />
          <Route path="/tutor" element={<ProtectedRoute><GeneralTutor /></ProtectedRoute>} />
          <Route path="/quizzes" element={<ProtectedRoute><Quizzes /></ProtectedRoute>} />
          <Route path="/quizzes/:id" element={<ProtectedRoute><QuizTake /></ProtectedRoute>} />
          <Route path="/flashcards" element={<ProtectedRoute><Flashcards /></ProtectedRoute>} />
          <Route path="/flashcards/:id" element={<ProtectedRoute><FlashcardSet /></ProtectedRoute>} />
          <Route path="/papers" element={<ProtectedRoute><Papers /></ProtectedRoute>} />
          <Route path="/planner" element={<ProtectedRoute><Planner /></ProtectedRoute>} />
          <Route path="/opportunities" element={<ProtectedRoute><Opportunities /></ProtectedRoute>} />
          <Route path="/visuals" element={<ProtectedRoute><VisualStudio /></ProtectedRoute>} />
          <Route path="/plans" element={<ProtectedRoute><Plans /></ProtectedRoute>} />
        </Routes>
      </VoiceProvider>
    </ThemeProvider>
  )
}
