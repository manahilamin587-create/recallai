from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

app = FastAPI(title="RecallAI API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:6173", "http://127.0.0.1:6173"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
def health():
    return {"status": "ok"}