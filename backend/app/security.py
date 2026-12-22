"""
Backend Security Layers (Server Defense-in-Depth)

Layer 1 - Transport & Headers: Restricted CORS + SecurityHeadersMiddleware (main.py).
Layer 2 - Rate Limiting & Payload Bounds: SlidingWindowLimiter + JSON size cap + read_limited_upload.
Layer 3 - Injection & Input Validation: reject_unsafe_operators ($ne/$gt), require_uuid, Pydantic schemas (400).
Layer 4 - Authentication & RBAC: Supabase JWT verification (auth.py) + require_role.
Layer 5 - Authorization / IDOR Defense: require_owned_row returns 403 Forbidden on cross-user ID access.
Layer 6 - Upload & File Integrity: sanitize_filename + verify_magic_bytes + ZIP-bomb bounds.
"""

from collections import defaultdict, deque
import os
import re
import threading
import time
import uuid
from typing import Any, BinaryIO

from fastapi import HTTPException

from app.supabase_client import supabase

UUID_RE = re.compile(
    r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$",
    re.IGNORECASE,
)


def is_valid_uuid(value: str) -> bool:
    if not value or not isinstance(value, str):
        return False
    if UUID_RE.match(value.strip()):
        return True
    try:
        uuid.UUID(value.strip())
        return True
    except (ValueError, TypeError):
        return False


def require_uuid(value: str, label: str = "Resource") -> str:
    clean = (value or "").strip()
    if not is_valid_uuid(clean):
        raise HTTPException(status_code=404, detail=f"{label} not found.")
    return clean


def require_owned_row(table: str, row_id: str, user_id: str, label: str = "Resource") -> dict:
    """IDOR defense: return 404 when missing, 403 Forbidden when owned by another user."""
    clean_id = require_uuid(row_id, label)
    try:
        result = supabase.table(table).select("*").eq("id", clean_id).execute()
    except Exception:
        raise HTTPException(status_code=404, detail=f"{label} not found.")
    if not result.data:
        raise HTTPException(status_code=404, detail=f"{label} not found.")
    row = result.data[0]
    if str(row.get("user_id") or "") != str(user_id):
        raise HTTPException(
            status_code=403,
            detail=f"Forbidden: you do not have permission to access this {label.lower()}.",
        )
    return row


def require_role(user: dict, allowed_roles: tuple[str, ...]) -> str:
    """RBAC defense: verify the caller holds an allowed role."""
    role = (user.get("role") or "student").lower()
    if role not in allowed_roles:
        raise HTTPException(status_code=403, detail="Forbidden: insufficient role permissions.")
    return role


def reject_unsafe_operators(payload: Any, depth: int = 0) -> None:
    """Block NoSQL/query operator injection (e.g. {'$ne': null}) and null bytes in JSON payloads."""
    if depth > 20:
        raise HTTPException(status_code=400, detail="Payload nesting exceeds allowed depth.")
    if isinstance(payload, dict):
        for key, val in payload.items():
            k = str(key)
            if k.startswith("$") or "." in k or "\x00" in k:
                raise HTTPException(
                    status_code=400,
                    detail="Invalid or unsafe operator in request payload.",
                )
            reject_unsafe_operators(val, depth + 1)
    elif isinstance(payload, list):
        for item in payload:
            reject_unsafe_operators(item, depth + 1)
    elif isinstance(payload, str):
        if "\x00" in payload:
            raise HTTPException(status_code=400, detail="Invalid null byte in request payload.")


def sanitize_filename(name: str, fallback: str = "file") -> str:
    base = os.path.basename((name or "").replace("\\", "/")).strip()
    clean = re.sub(r"[\x00-\x1f\x7f]", "", base)
    return clean[:160] or fallback


def read_limited_upload(stream: BinaryIO, max_bytes: int, error_detail: str) -> bytes:
    """Read an uploaded stream in bounded chunks to prevent memory exhaustion."""
    chunks: list[bytes] = []
    total = 0
    while True:
        chunk = stream.read(1024 * 1024)
        if not chunk:
            break
        total += len(chunk)
        if total > max_bytes:
            raise HTTPException(status_code=413, detail=error_detail)
        chunks.append(chunk)
    return b"".join(chunks)


def verify_magic_bytes(data: bytes, expected_ext: str) -> bool:
    """Verify file magic header matches its declared extension."""
    ext = (expected_ext or "").lower()
    if ext == ".pdf":
        return data.lstrip()[:5] == b"%PDF-"
    if ext in (".jpg", ".jpeg"):
        return len(data) >= 3 and data[:3] == b"\xff\xd8\xff"
    if ext == ".png":
        return len(data) >= 8 and data[:8] == b"\x89PNG\r\n\x1a\n"
    if ext == ".webp":
        return len(data) >= 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP"
    return False


class SlidingWindowLimiter:
    """Thread-safe in-memory sliding-window rate limiter."""

    def __init__(self, max_requests: int, window_seconds: int):
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self._hits: dict[str, deque[float]] = defaultdict(deque)
        self._lock = threading.Lock()

    def check(self, key: str) -> tuple[bool, int]:
        now = time.monotonic()
        cutoff = now - self.window_seconds
        with self._lock:
            q = self._hits[key]
            while q and q[0] <= cutoff:
                q.popleft()
            if len(q) >= self.max_requests:
                retry_after = max(1, int(self.window_seconds - (now - q[0])))
                return False, retry_after
            q.append(now)
            if len(self._hits) > 5000:
                stale = [k for k, v in self._hits.items() if not v or v[-1] <= cutoff]
                for k in stale:
                    del self._hits[k]
            return True, 0
