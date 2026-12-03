from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.auth import get_current_user
from app.config import FRONTEND_ORIGINS
from app.routers import documents
from app.routers.documents import get_plan

app = FastAPI(title="RecallAI API", version="0.2.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=FRONTEND_ORIGINS,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(documents.router)


@app.get("/health", tags=["system"])
def health():
    return {"status": "ok", "service": "recallai-api", "version": app.version}


@app.get("/api/me", tags=["account"])
def me(user=Depends(get_current_user)):
    return {"id": user["id"], "email": user["email"], "plan": get_plan(user["id"])}
