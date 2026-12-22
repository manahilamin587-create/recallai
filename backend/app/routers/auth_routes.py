import re
from typing import Optional

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field, field_validator
from supabase import create_client

from app.config import FRONTEND_ORIGINS, SUPABASE_ANON_KEY, SUPABASE_URL

router = APIRouter(prefix="/api/auth", tags=["auth"])

EMAIL_RE = re.compile(r"^[^\s@]+@[^\s@]+\.[^\s@]{2,}$")


def _isolated_auth_client():
    """Use a fresh per-request client so sign-in never mutates the global service_role DB client."""
    return create_client(SUPABASE_URL, SUPABASE_ANON_KEY)


class LoginPayload(BaseModel):
    email: str = Field(min_length=5, max_length=160)
    password: str = Field(min_length=1, max_length=128)

    @field_validator("email")
    @classmethod
    def check_email(cls, v: str) -> str:
        clean = v.strip().lower()
        if not EMAIL_RE.match(clean):
            raise ValueError("Please enter a valid email address.")
        return clean


class RegisterPayload(BaseModel):
    email: str = Field(min_length=5, max_length=160)
    password: str = Field(min_length=8, max_length=128)

    @field_validator("email")
    @classmethod
    def check_email(cls, v: str) -> str:
        clean = v.strip().lower()
        if not EMAIL_RE.match(clean):
            raise ValueError("Please enter a valid email address.")
        return clean

    @field_validator("password")
    @classmethod
    def check_password(cls, v: str) -> str:
        if not re.search(r"[A-Za-z]", v) or not re.search(r"\d", v):
            raise ValueError("Password must include at least one letter and one number.")
        return v


class ResetPasswordPayload(BaseModel):
    email: str = Field(min_length=5, max_length=160)
    redirect_to: Optional[str] = Field(default=None, max_length=240)

    @field_validator("email")
    @classmethod
    def check_email(cls, v: str) -> str:
        clean = v.strip().lower()
        if not EMAIL_RE.match(clean):
            raise ValueError("Please enter a valid email address.")
        return clean


@router.post("/login")
def login(body: LoginPayload):
    client = _isolated_auth_client()
    try:
        res = client.auth.sign_in_with_password({"email": body.email, "password": body.password})
    except Exception:
        raise HTTPException(status_code=401, detail="Invalid email or password.")
    if not res or not res.session or not res.user:
        raise HTTPException(status_code=401, detail="Invalid email or password.")
    return {
        "access_token": res.session.access_token,
        "refresh_token": res.session.refresh_token,
        "user": {
            "id": res.user.id,
            "email": res.user.email,
            "role": "student",
        },
    }


@router.post("/register", status_code=201)
def register(body: RegisterPayload):
    client = _isolated_auth_client()
    try:
        res = client.auth.sign_up({"email": body.email, "password": body.password})
    except Exception as err:
        msg = str(err)
        if "already" in msg.lower() or "registered" in msg.lower():
            raise HTTPException(status_code=409, detail="An account with this email already exists.")
        raise HTTPException(status_code=400, detail="Could not create account. Check your details.")
    if not res or not res.user:
        raise HTTPException(status_code=400, detail="Could not create account.")
    return {
        "access_token": res.session.access_token if res.session else None,
        "refresh_token": res.session.refresh_token if res.session else None,
        "user": {"id": res.user.id, "email": res.user.email, "role": "student"},
        "confirmation_required": res.session is None,
    }


@router.post("/reset-password")
def reset_password(body: ResetPasswordPayload):
    client = _isolated_auth_client()
    allowed_origin = FRONTEND_ORIGINS[0] if FRONTEND_ORIGINS else "http://localhost:6173"
    redirect_url = f"{allowed_origin}/reset-password"
    if body.redirect_to and any(body.redirect_to.startswith(o) for o in FRONTEND_ORIGINS):
        redirect_url = body.redirect_to
    try:
        client.auth.reset_password_for_email(body.email, {"redirect_to": redirect_url})
    except Exception:
        pass
    return {"message": "If an account exists for that email, a password reset link has been sent."}
