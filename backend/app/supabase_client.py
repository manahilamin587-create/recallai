from supabase import create_client

from app.config import SUPABASE_SERVICE_KEY, SUPABASE_URL

# Server-side client with the secret key. It must never be sent to the browser.
supabase = create_client(SUPABASE_URL, SUPABASE_SERVICE_KEY)
