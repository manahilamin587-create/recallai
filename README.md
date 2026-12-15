# RecallAI

An AI-powered personalized study companion (SaaS web app) for the Web Technologies course.

Students upload their own PDFs and notes, then get answers grounded in those documents, quizzes, flashcards and a progress dashboard.

## Stack

- Frontend: React (Vite) + Tailwind CSS
- Backend: Python + FastAPI
- Database, auth and storage: Supabase (PostgreSQL, Supabase Auth, private storage)
- AI: hosted AI API, called from the backend only

## Run locally

Frontend (port 6173):

    cd frontend
    npm install
    npm run dev

Backend (port 3000):

    cd backend
    python -m venv venv
    source venv/Scripts/activate
    pip install -r requirements.txt
    uvicorn app.main:app --reload --port 3000

Create `frontend/.env` and `backend/.env` from `.env.example` (never commit them).

## Status

- [x] Phase 0: setup, landing page, register, login, protected dashboard
- [x] Phase 1: documents, PDF upload, text extraction, library
- [x] Phase 2: grounded Q&A with page references, summaries
- [x] Phase 3: quizzes, flashcards, dashboard
- [x] Extension Phase 1: YouTube lecture summarizer with timestamp citations
- [x] Extension Phase 2.1: Roman Urdu explanation style
- [x] Extension Phase 2.2: Voice input, read aloud, and voice navigation (Web Speech API)
- [x] Extension Phase 4: Past-paper analyzer (folder/ZIP/photo upload, topic weightage priority, priority study notes, general AI tutor & practice generator)
- [x] Extension Phase 5.1: Visual Learning Studio (Mermaid mind maps & diagrams, interactive branch cards, memory hooks & attention checks)
- [x] Extension Phase 3.1: Spaced repetition flashcards (SM-2 scheduling + Due Today queue)
- [x] Extension Phase 3.2: Rule-based Revision Planner with interactive calendar, reminders & .ics export
- [x] Extension Phase 3.3: Timed Mock Exams with countdown timer, auto-submit & per-topic breakdown
- [x] Extension: Global Opportunities & Career Prep (international exchange/universities, multi-city internships & interview prep)
- [ ] Phase 4: plan limits, testing, deployment
