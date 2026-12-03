from fastapi import Header, HTTPException

from app.supabase_client import supabase


def get_current_user(authorization: str = Header(default="")):
    """Check the access token sent by the browser and return the user."""
    if not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=401, detail="Missing access token.")
    token = authorization.split(" ", 1)[1]
    try:
        user = supabase.auth.get_user(token).user
    except Exception:
        raise HTTPException(status_code=401, detail="Invalid or expired token.")
    if user is None:
        raise HTTPException(status_code=401, detail="Invalid or expired token.")
    return {"id": user.id, "email": user.email}
