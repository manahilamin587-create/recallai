import json

from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.auth import get_current_user
from app.config import ENABLE_DOCS, FRONTEND_ORIGINS
from app.routers import (
    auth_routes,
    chat,
    dashboard,
    diagrams,
    documents,
    flashcards,
    opportunities,
    papers,
    plans,
    quizzes,
    study_plans,
    summaries,
    youtube,
)
from app.routers.documents import get_plan
from app.security import SlidingWindowLimiter, reject_unsafe_operators

MAX_JSON_BODY_BYTES = 256 * 1024  # 256 KB cap on JSON payloads

app = FastAPI(
    title="RecallAI API",
    version="0.8.0",
    docs_url="/docs" if ENABLE_DOCS else None,
    redoc_url="/redoc" if ENABLE_DOCS else None,
    openapi_url="/openapi.json" if ENABLE_DOCS else None,
)

_api_limiter = SlidingWindowLimiter(max_requests=150, window_seconds=60)
_heavy_limiter = SlidingWindowLimiter(max_requests=30, window_seconds=60)
_auth_limiter = SlidingWindowLimiter(max_requests=5, window_seconds=60)

_HEAVY_PREFIXES = (
    "/api/chat",
    "/api/documents/upload",
    "/api/past-papers/upload-pack",
    "/api/youtube",
    "/api/opportunities/",
    "/api/diagrams/",
    "/api/plans/checkout",
)


@app.middleware("http")
async def security_and_rate_limit_middleware(request: Request, call_next):
    path = request.url.path
    if request.method != "OPTIONS" and path.startswith("/api/"):
        client_ip = request.client.host if request.client else "unknown"

        # Strict brute-force rate limiter on auth endpoints
        if path.startswith("/api/auth/"):
            auth_ok, auth_retry = _auth_limiter.check(f"auth:{client_ip}")
            if not auth_ok:
                return JSONResponse(
                    status_code=429,
                    content={"detail": "Too many authentication attempts. Please wait a minute and try again."},
                    headers={"Retry-After": str(auth_retry)},
                )

        allowed, retry_after = _api_limiter.check(f"api:{client_ip}")
        if not allowed:
            return JSONResponse(
                status_code=429,
                content={"detail": "Too many requests. Please slow down and try again shortly."},
                headers={"Retry-After": str(retry_after)},
            )

        if request.method == "POST" and (
            path.startswith(_HEAVY_PREFIXES)
            or path.endswith(("/quizzes", "/flashcards", "/summaries", "/diagrams", "/paper-analysis", "/index"))
        ):
            heavy_ok, heavy_retry = _heavy_limiter.check(f"heavy:{client_ip}")
            if not heavy_ok:
                return JSONResponse(
                    status_code=429,
                    content={"detail": "Rate limit reached for AI/upload actions. Please wait a moment."},
                    headers={"Retry-After": str(heavy_retry)},
                )

        # JSON payload size cap + NoSQL/operator injection sanitization (e.g. {"$ne": null})
        content_type = (request.headers.get("content-type") or "").lower()
        if "application/json" in content_type and request.method in ("POST", "PUT", "PATCH"):
            raw_body = await request.body()
            if len(raw_body) > MAX_JSON_BODY_BYTES:
                return JSONResponse(
                    status_code=413,
                    content={"detail": "Request JSON payload exceeds the 256 KB limit."},
                )
            if raw_body.strip():
                try:
                    parsed = json.loads(raw_body)
                    reject_unsafe_operators(parsed)
                except HTTPException as exc:
                    return JSONResponse(status_code=exc.status_code, content={"detail": exc.detail})
                except Exception:
                    return JSONResponse(status_code=400, content={"detail": "Malformed JSON request body."})

    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["X-Permitted-Cross-Domain-Policies"] = "none"
    response.headers["Permissions-Policy"] = "camera=(), geolocation=(), payment=(), usb=()"
    if path.startswith("/api/"):
        response.headers["Cache-Control"] = "no-store"
    return response


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(request: Request, exc: RequestValidationError):
    first = exc.errors()[0] if exc.errors() else {}
    loc = ".".join(str(x) for x in first.get("loc", []) if x != "body")
    msg = first.get("msg") or "Invalid request payload."
    detail = f"{loc}: {msg}" if loc else msg
    return JSONResponse(status_code=400, content={"detail": detail})


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception):
    print(f"Unhandled server error on {request.method} {request.url.path}: {exc!r}")
    return JSONResponse(
        status_code=500,
        content={"detail": "An unexpected server error occurred. Please try again."},
    )


app.add_middleware(
    CORSMiddleware,
    allow_origins=FRONTEND_ORIGINS,
    allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)

app.include_router(auth_routes.router)
app.include_router(documents.router)
app.include_router(chat.router)
app.include_router(summaries.router)
app.include_router(quizzes.router)
app.include_router(flashcards.router)
app.include_router(dashboard.router)
app.include_router(plans.router)
app.include_router(youtube.router)
app.include_router(papers.router)
app.include_router(diagrams.router)
app.include_router(study_plans.router)
app.include_router(opportunities.router)


@app.get("/health", tags=["system"])
def health():
    return {"status": "ok", "service": "recallai-api", "version": app.version}


@app.get("/api/me", tags=["account"])
def me(user=Depends(get_current_user)):
    return {
        "id": user["id"],
        "email": user["email"],
        "role": user.get("role", "student"),
        "plan": get_plan(user["id"]),
    }
