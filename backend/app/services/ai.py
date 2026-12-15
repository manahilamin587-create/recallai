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


def _is_transient(error: Exception) -> bool:
    message = str(error)
    return any(code in message for code in ("429", "503", "RESOURCE_EXHAUSTED", "UNAVAILABLE"))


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
                    detail="The free AI limit was reached or the AI service is busy. Wait a minute and try again.",
                )
            time.sleep(5 * (attempt + 1))


def embed_texts(texts: list[str], task_type: str) -> list[list[float]]:
    """Turn texts into vectors. task_type: RETRIEVAL_DOCUMENT or RETRIEVAL_QUERY."""
    client = _get_client()
    vectors = []
    for i in range(0, len(texts), 50):
        batch = texts[i : i + 50]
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
    response = _with_retry(
        lambda: client.models.generate_content(
            model=GEMINI_CHAT_MODEL,
            contents=prompt,
            config=types.GenerateContentConfig(
                system_instruction=system_instruction, temperature=0.2
            ),
        ),
        attempts=3,
    )
    return (response.text or "").strip()


def generate_json(system_instruction: str, prompt: str) -> str:
    """Ask the model for JSON only and return the raw text."""
    client = _get_client()
    response = _with_retry(
        lambda: client.models.generate_content(
            model=GEMINI_CHAT_MODEL,
            contents=prompt,
            config=types.GenerateContentConfig(
                system_instruction=system_instruction,
                temperature=0.4,
                response_mime_type="application/json",
            ),
        ),
        attempts=3,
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
    response = _with_retry(
        lambda: client.models.generate_content(
            model=GEMINI_CHAT_MODEL,
            contents=parts,
            config=types.GenerateContentConfig(
                system_instruction=system_instruction,
                temperature=0.2,
                response_mime_type="application/json",
            ),
        ),
        attempts=3,
    )
    return (response.text or "").strip()
