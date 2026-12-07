import os

from dotenv import load_dotenv

load_dotenv()

SUPABASE_URL = os.environ["SUPABASE_URL"]
SUPABASE_SERVICE_KEY = os.environ["SUPABASE_SERVICE_KEY"]

GEMINI_API_KEY = os.environ.get("GEMINI_API_KEY", "")
GEMINI_CHAT_MODEL = os.environ.get("GEMINI_CHAT_MODEL", "gemini-3.5-flash-lite")
GEMINI_EMBED_MODEL = os.environ.get("GEMINI_EMBED_MODEL", "gemini-embedding-001")
EMBED_DIMENSIONS = 768

FRONTEND_ORIGINS = ["http://localhost:6173", "http://127.0.0.1:6173"]

MAX_UPLOAD_MB = 20
MAX_PAGES = 300

PLAN_LIMITS = {
    "free": {"max_documents": 5, "ai_requests_per_month": 30},
    "premium": {"max_documents": None, "ai_requests_per_month": 500},
}

# Demo only: lets a user switch plans without paying. Set to false in a real deployment.
ALLOW_DEMO_UPGRADE = os.environ.get("ALLOW_DEMO_UPGRADE", "true").lower() == "true"
