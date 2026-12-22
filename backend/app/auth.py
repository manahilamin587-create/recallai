import httpx
from fastapi import Header, HTTPException

from app.supabase_client import supabase


def get_current_user(authorization: str = Header(default="")):
    """Check the access token sent by the browser and return the user."""
    if not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=401, detail="Missing access token.")
    token = authorization.split(" ", 1)[1].strip()
    if not token or token in ("undefined", "null"):
        raise HTTPException(status_code=401, detail="Invalid or expired token.")
    user = None
    for attempt in range(2):
        try:
            user = supabase.auth.get_user(token).user
            break
        except httpx.HTTPError:
            if attempt == 0:
                continue
            raise HTTPException(
                status_code=503,
                detail="Could not reach the authentication service. Please try again in a moment.",
            )
        except Exception:
            raise HTTPException(status_code=401, detail="Invalid or expired token.")
    if user is None:
        raise HTTPException(status_code=401, detail="Invalid or expired token.")
    role = (getattr(user, "app_metadata", None) or {}).get("role") or "student"
    return {"id": user.id, "email": user.email, "role": role}
