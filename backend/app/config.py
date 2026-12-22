import os

from dotenv import load_dotenv

load_dotenv()

SUPABASE_URL = os.environ["SUPABASE_URL"]
SUPABASE_SERVICE_KEY = os.environ["SUPABASE_SERVICE_KEY"]
SUPABASE_ANON_KEY = os.environ.get("SUPABASE_ANON_KEY", SUPABASE_SERVICE_KEY)

GEMINI_API_KEY = os.environ.get("GEMINI_API_KEY", "")
GEMINI_CHAT_MODEL = os.environ.get("GEMINI_CHAT_MODEL", "gemini-3.5-flash-lite")
GEMINI_EMBED_MODEL = os.environ.get("GEMINI_EMBED_MODEL", "gemini-embedding-001")
EMBED_DIMENSIONS = 768

FRONTEND_ORIGINS = [
    origin.strip()
    for origin in os.environ.get(
        "FRONTEND_ORIGINS", "http://localhost:6173,http://127.0.0.1:6173"
    ).split(",")
    if origin.strip()
]

ENVIRONMENT = os.environ.get("ENVIRONMENT", "development").strip().lower()
ENABLE_DOCS = os.environ.get("ENABLE_DOCS", "true" if ENVIRONMENT != "production" else "false").lower() == "true"

MAX_UPLOAD_MB = 20
MAX_PAGES = 300

PLAN_LIMITS = {
    "free": {"max_documents": 30, "ai_requests_per_month": 500},
    "premium": {"max_documents": None, "ai_requests_per_month": 2500},
}

# Demo only: lets a user switch plans without paying. Disabled automatically in production.
ALLOW_DEMO_UPGRADE = (
    ENVIRONMENT != "production"
    and os.environ.get("ALLOW_DEMO_UPGRADE", "true").lower() == "true"
)
