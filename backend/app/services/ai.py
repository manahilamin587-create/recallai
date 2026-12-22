import time

from fastapi import HTTPException
from google import genai
from google.genai import types

from app.config import EMBED_DIMENSIONS, GEMINI_API_KEY, GEMINI_CHAT_MODEL, GEMINI_EMBED_MODEL

_client = None


class AIUnavailable(Exception):
    pass


def _get_client():
    global _client
    if not GEMINI_API_KEY:
        raise AIUnavailable("GEMINI_API_KEY is missing in backend/.env")
    if _client is None:
        _client = genai.Client(api_key=GEMINI_API_KEY)
    return _client


_FALLBACK_CHAT_MODELS = [
    GEMINI_CHAT_MODEL,
    "gemini-2.5-flash",
    "gemini-2.5-flash-lite",
    "gemini-3.1-flash-lite",
    "gemini-3.5-flash",
]


def _chat_models() -> list[str]:
    seen: set[str] = set()
    ordered: list[str] = []
    for m in _FALLBACK_CHAT_MODELS:
        if m and m not in seen:
            seen.add(m)
            ordered.append(m)
    return ordered


def _is_transient(error: Exception) -> bool:
    message = str(error)
    return any(
        code in message
        for code in ("429", "503", "RESOURCE_EXHAUSTED", "UNAVAILABLE", "NOT_FOUND", "404")
    )


def _with_retry(call, attempts: int = 5):
    for attempt in range(attempts):
        try:
            return call()
        except Exception as error:
            if not _is_transient(error):
                raise
            if attempt == attempts - 1:
                raise HTTPException(
                    status_code=429,
                    detail="AI service is temporarily busy (rate limit). Please wait a few seconds and try again.",
                )
            time.sleep(2 * (attempt + 1))


def _with_model_fallback(call_for_model):
    """Try the primary Gemini model and automatically fall back across models on 429/503 spikes."""
    last_error = None
    models = _chat_models()
    for idx, model in enumerate(models):
        try:
            return call_for_model(model)
        except Exception as error:
            if not _is_transient(error):
                raise
            last_error = error
            if idx < len(models) - 1:
                time.sleep(0.8)
    # Final quick retry on primary model after short cooldown
    try:
        time.sleep(2.0)
        return call_for_model(models[0])
    except Exception as error:
        if not _is_transient(error) and last_error is None:
            raise
        raise HTTPException(
            status_code=429,
            detail="AI service is temporarily busy across fallback models. Please wait 15 seconds and try again.",
        )


def embed_texts(texts: list[str], task_type: str) -> list[list[float]]:
    """Turn texts into vectors. task_type: RETRIEVAL_DOCUMENT or RETRIEVAL_QUERY."""
    client = _get_client()
    vectors = []
    for i in range(0, len(texts), 25):
        batch = texts[i : i + 25]
        result = _with_retry(
            lambda b=batch: client.models.embed_content(
                model=GEMINI_EMBED_MODEL,
                contents=b,
                config=types.EmbedContentConfig(
                    task_type=task_type, output_dimensionality=EMBED_DIMENSIONS
                ),
            )
        )
        vectors.extend([list(e.values) for e in result.embeddings])
    return vectors


def generate_answer(system_instruction: str, prompt: str) -> str:
    client = _get_client()
    response = _with_model_fallback(
        lambda model: client.models.generate_content(
            model=model,
            contents=prompt,
            config=types.GenerateContentConfig(
                system_instruction=system_instruction, temperature=0.2
            ),
        )
    )
    return (response.text or "").strip()


def generate_json(system_instruction: str, prompt: str) -> str:
    """Ask the model for JSON only and return the raw text."""
    client = _get_client()
    response = _with_model_fallback(
        lambda model: client.models.generate_content(
            model=model,
            contents=prompt,
            config=types.GenerateContentConfig(
                system_instruction=system_instruction,
                temperature=0.4,
                response_mime_type="application/json",
            ),
        )
    )
    return (response.text or "").strip()


def generate_vision_json(
    system_instruction: str, prompt: str, images: list[tuple[bytes, str]]
) -> str:
    """Send text + image bytes to Gemini and return raw JSON text."""
    client = _get_client()
    parts = [prompt] + [
        types.Part.from_bytes(data=img_bytes, mime_type=mime_type)
        for img_bytes, mime_type in images
    ]
    response = _with_model_fallback(
        lambda model: client.models.generate_content(
            model=model,
            contents=parts,
            config=types.GenerateContentConfig(
                system_instruction=system_instruction,
                temperature=0.2,
                response_mime_type="application/json",
            ),
        )
    )
    return (response.text or "").strip()
