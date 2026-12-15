from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.auth import get_current_user
from app.config import FRONTEND_ORIGINS
from app.routers import chat, dashboard, diagrams, documents, flashcards, opportunities, papers, plans, quizzes, study_plans, summaries, youtube
from app.routers.documents import get_plan

app = FastAPI(title="RecallAI API", version="0.8.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=FRONTEND_ORIGINS,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(documents.router)
app.include_router(chat.router)
app.include_router(summaries.router)
app.include_router(quizzes.router)
app.include_router(flashcards.router)
app.include_router(dashboard.router)
app.include_router(plans.router)
app.include_router(youtube.router)
app.include_router(papers.router)
app.include_router(diagrams.router)
app.include_router(study_plans.router)
app.include_router(opportunities.router)


@app.get("/health", tags=["system"])
def health():
    return {"status": "ok", "service": "recallai-api", "version": app.version}


@app.get("/api/me", tags=["account"])
def me(user=Depends(get_current_user)):
    return {"id": user["id"], "email": user["email"], "plan": get_plan(user["id"])}
