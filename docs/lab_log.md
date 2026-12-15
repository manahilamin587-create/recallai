# Lab log

## Phase 0 (done)
- Repo, folder structure, React + Tailwind frontend, FastAPI backend skeleton
- Supabase project created, auth working (register, login, logout, protected dashboard)
- Next: documents table, PDF upload and text extraction, library page

## Phase 1 (done)
- Supabase tables with Row Level Security: profiles, documents, document_pages, usage_logs; private storage bucket
- FastAPI: login token check, PDF upload with text extraction per page, list, view pages, delete
- Free-plan limit of 5 documents enforced in the backend
- React: Library page (drag and drop upload, search, usage meter, delete) and page-by-page document viewer
- Next: chunking and embeddings, grounded Q&A with page references

## Phase 2, part 1 (done)
- Text split into chunks that keep their page range; chunks embedded with Gemini (gemini-embedding-001) and stored with pgvector
- Search by meaning (cosine similarity) restricted to the user's own documents
- /api/chat: answers only from retrieved sources, cites pages, says "not found" when the answer is not in the documents
- Five explanation styles; monthly AI question limit per plan (Free: 30)
- React: Ask AI page with document picker, style selector, usage meter and clickable page citations
- Next: summaries and chapter notes, saved conversations, 10-question test table

## Phase 2, part 2 (done)
- Summaries, key points, chapter notes and definitions generated from a chosen page range, in five explanation styles
- Results saved per user (summaries table with Row Level Security) and shown on the document page
- Every AI request type counts toward the monthly plan limit

## Phase 2, part 3 (done)
- Saved conversations: chats and answers (with page citations) are stored per user and can be reopened without any AI call
- Chat history list with new chat and delete
- Clear message when the free AI limit is reached (HTTP 429) instead of a generic error
- Next: Phase 3, quizzes and flashcards, then the progress dashboard

## Phase 2, part 3 (done)
- Saved conversations: chats and answers (with page citations) are stored per user and can be reopened without any AI call
- Chat history list with new chat and delete
- Clear message when the free AI limit is reached (HTTP 429) instead of a generic error

## Phase 3, part A (done)
- AI quiz generator: multiple choice (including scenario-based), true/false and fill-in-the-blank questions from a chosen page range and difficulty
- Questions are validated before saving; every question has an explanation, a source page and a topic label
- Quiz screen with progress bar, automatic grading, score, review with explanations and page links
- Attempts saved per user (quizzes, quiz_questions, quiz_attempts with Row Level Security) for score tracking
- Next: flashcards with a difficult mark, then the progress dashboard

## Phase 3, part B (done)
- AI flashcard generator from a chosen page range, in five explanation styles
- Study mode: flip cards, rate Got it or Hard, filter to difficult cards only, jump to the source page
- Edit mode: edit front, back and category, add your own cards, delete cards
- Review counts and last-reviewed time saved per card for the progress dashboard
- Next: progress dashboard (scores, weak topics, difficult cards, activity), then plans page

## Phase 3, part C (done)
- Progress dashboard built from recorded data: quiz average and best score, score trend, accuracy per topic, difficult flashcards, 14-day study activity, plan usage
- "What to revise next" list combines weak quiz topics with topics that have difficult cards
- No extra AI requests used; everything is calculated from quiz attempts, flashcard reviews, chats and summaries
- Next: Free vs Premium page with mock upgrade, then testing, deployment and the report

## Phase 4, part A (done)
- Plans page: Free and Premium side by side with real limits from the backend, usage meters and a demo checkout
- Mock upgrade and downgrade (no payment, no card details); plan stored per user and enforced on documents and AI requests
- Plan switching can be switched off with ALLOW_DEMO_UPGRADE=false for a real deployment
- Next: testing, deployment, security check, report and viva practice

## Phase 1 (Extension): YouTube lecture summarizer (done)
- Migration `007_youtube.sql` adds `source_type` (`pdf` | `youtube`) and `source_url` to `documents`
- New backend endpoint `POST /api/youtube` extracts video IDs, fetches captions via `youtube-transcript-api`, groups them into one-minute `[mm:ss - mm:ss]` segments, enforces plan limits and duplicate checks, and indexes them like PDFs
- Deleting a YouTube document skips Supabase Storage removal
- Frontend Library adds a YouTube link input, `▶️` video cards with minute counts, DocumentView shows one-minute segments and an "Open on YouTube" link, and Chat/Quizzes/Flashcards display `min. N` citations with "Watch at this time" timestamp links in Chat

## Phase 2.1 (Extension): Roman Urdu explanation style (done)
- Added `roman_urdu` style (Urdu in English letters with English technical terms; `urdu` kept as a backward-compatible alias) to `STYLES` in `chat.py` (automatically shared by Chat, Summaries, and Flashcards)
- Added Roman Urdu option to style dropdowns in Ask AI, Summaries, and Flashcards
- Added `dir="auto"` to answer, summary, and flashcard containers plus RTL-aware list indentation in `index.css`

## Phase 2.2 (Extension): Voice commands and read aloud (done)
- Added browser-only Web Speech API helper (`frontend/src/lib/speech.js`) with feature detection, Roman Urdu / Urdu voice prioritization (`ur-PK` → `hi-IN` → `en-IN`), citation stripping for clean read-aloud, and navigation command matching
- Ask AI (`Chat.jsx`): added microphone input with English (`en-US`) / Urdu (`ur-PK`) language picker, live transcript, stop button, optional auto-send, per-answer Read aloud / Stop buttons, read-aloud voice selector, and optional auto-read
- Navigation bar (`AppShell.jsx`): added voice navigation button supporting Dashboard, Library, Ask AI / Chat, Quizzes, Flashcards, and Plans with recognized/unrecognized feedback banner and Chrome recommendation fallback for unsupported browsers

## Phase 4 (Extension): Past-paper analyzer with photo folders, ZIP upload, priority notes & general AI tutor (done)
- Migration `012_past_papers.sql` adds `documents.doc_kind` (`notes` | `past_paper`), allows `source_type = 'images'`, and creates `paper_analyses` with Row Level Security
- Added `generate_vision_json` in `services/ai.py` using Gemini multimodal (`google-genai`) for reading past-paper photos and scanned PDF pages in batches of 5
- New backend router `routers/papers.py`: upload folder/ZIP/images/PDFs as a past-paper pack, extract questions & compute topic weightage + High/Medium/Low priority ranking in code, generate priority-wise study notes with examples (English or Roman Urdu), General AI exam tutor with examples, original practice quiz generator, and cross-paper trends
- Added optional "General AI + Examples" toggle in Ask AI (off by default so grounded mode stays the default)
- New `/papers` page (`Papers.jsx`), Past Papers nav link, Library past-paper flag, and voice command `"past papers"`

## Phase 5.1 (Extension): Visual Learning Studio, Mermaid diagrams & attention checks (done)
- Migration `013_diagrams.sql` creates `public.diagrams` (`mindmap | flowchart | erd | class | sequence`, Mermaid code, explanation, interactive `branches` JSONB) with Row Level Security
- Installed `mermaid` in the frontend (`securityLevel: "strict"`) with zoom controls, SVG download, and graceful syntax-error recovery with Regenerate
- New backend router `routers/diagrams.py`: generates diagrams + sub-topic branch cards (examples, memory hooks, attention-check questions) from any document/YouTube lecture/past paper OR any custom topic via General AI (English or Roman Urdu)
- New `/visuals` page (`VisualStudio.jsx`), `Diagrams` tab on `DocumentView.jsx`, `🗺️ Visualize` links from Past Paper priority topics, interactive color-coded branch explorer, and Focus Mode attention checks with gentle idle reminders
- Also upgraded Past Papers practice generation to match real exam formats (subjective/numerical/derivation/proof with marks and step-by-step model solutions instead of forcing MCQs) and added General AI + Examples access to YouTube videos and DocumentView
- UI & reliability polish: redesigned the workspace around a deep-navy (`#000075` / `#000047`) theme with an organized grouped left sidebar + mobile drawer, split-screen auth pages, upgraded Landing & Dashboard, direct practice-question + solution walkthrough in Past Papers AI Tutor, and resilient auth/network retry handling
- Hands-free continuous voice control (`VoiceContext`): stays active across page navigation, supports `"start typing"` → live dictation → `"send"`, `"roman urdu"` / `"english"`, and `"stop voice"`
- Separated **Ask From Sources** (`/chat`, strictly grounded with page/minute citations) from **General AI Tutor** (`/tutor`, general knowledge + examples)
- Added **Animated Mini-Video Explainer** (`POST /api/diagrams/storyboard` + `MiniVideoPlayer`) with English/Roman Urdu voiceover and **Live Interactive Simulators** (Master Theorem Video Solver, Stack & Queue Live Working, Bubble Sort Visualizer), plus auto-generation when clicking Visualize / Mini-Video from Past Papers
- Removed Vite DevTools floating badge (`Unauthorized`) in `vite.config.js`

## Phase 3.1–3.3 (Extension): The Learning Loop — Spaced Repetition, Revision Planner + Calendar & Timed Mock Exams (done)
- Replaced hardcoded `Try:` chips in Visual Studio and General AI Tutor with persistent saved history lists
- Phase 3.1 (`008_spaced_repetition.sql`, `services/spaced.py`, `tests/test_spaced.py`): SM-2 spaced repetition (`Again / Hard / Good / Easy` with interval previews), cross-set "Due today" queue (`/api/flashcards/due`), and Dashboard due count
- Phase 3.2 (`009_study_planner.sql`, `services/planner.py`, `routers/study_plans.py`, `Planner.jsx`): rule-based revision planner prioritizing weak topics & difficult flashcards (0 AI requests), interactive monthly Calendar View + Day-by-Day List, browser Notification reminders, `.ics` calendar export, and Dashboard "Today's revision tasks" widget
- Phase 3.3 (`010_mock_exam.sql`, `routers/quizzes.py`, `Quizzes.jsx`, `QuizTake.jsx`): Timed Mock Exam mode (10/20/30 questions, live countdown timer, auto-submit at 00:00, time-used display, and per-topic performance breakdown)

## Extension: Global Opportunities & Career Prep Hub (done)
- Migration `014_opportunities.sql` creates `public.opportunity_saves` with Row Level Security
- New backend router `routers/opportunities.py`: auto-detects what the student is studying from their library/papers/quizzes/diagrams, recommends international universities/exchange programs/scholarships by selected countries, recommends internships & graduate programs by country and multiple cities (e.g. Lahore, Islamabad, Karachi, Remote), and generates technical interview & application prep guides with concrete examples (English or Roman Urdu)
- New `/opportunities` page (`Opportunities.jsx`), sidebar section `Career & Global`, and voice commands (`"opportunities"`, `"internships"`, `"exchange"`, `"universities"`)
