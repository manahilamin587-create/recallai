import os

from dotenv import load_dotenv

load_dotenv()

SUPABASE_URL = os.environ["SUPABASE_URL"]
SUPABASE_SERVICE_KEY = os.environ["SUPABASE_SERVICE_KEY"]

FRONTEND_ORIGINS = ["http://localhost:6173", "http://127.0.0.1:6173"]

MAX_UPLOAD_MB = 20
MAX_PAGES = 300

PLAN_LIMITS = {
    "free": {"max_documents": 5},
    "premium": {"max_documents": None},
}
