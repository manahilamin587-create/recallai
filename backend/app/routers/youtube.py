import re
from typing import Optional
from urllib.parse import parse_qs, urlparse

import httpx
from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException
from pydantic import BaseModel, Field

from app.auth import get_current_user
from app.config import MAX_PAGES, PLAN_LIMITS
from app.routers.documents import get_plan
from app.services.indexing import index_document
from app.supabase_client import supabase

router = APIRouter(prefix="/api", tags=["youtube"])

VIDEO_ID_RE = re.compile(r"^[A-Za-z0-9_-]{11}$")
HEADER_TIME_RE = re.compile(r"^\[(?:(\d+):)?(\d+):(\d+)\s*-")
MIN_TRANSCRIPT_CHARS = 300
PREFERRED_LANGUAGES = ["en", "en-US", "en-GB"]


class YouTubeRequest(BaseModel):
    url: str = Field(min_length=1, max_length=500)


def extract_video_id(url: str) -> Optional[str]:
    text = (url or "").strip()
    if not text:
        return None
    if VIDEO_ID_RE.match(text):
        return text

    candidate = text if "://" in text else f"https://{text}"
    parsed = urlparse(candidate)
    host = (parsed.hostname or "").lower()
    for prefix in ("www.", "m.", "music."):
        if host.startswith(prefix):
            host = host[len(prefix) :]

    path_parts = [p for p in parsed.path.split("/") if p]

    video_id = None
    if host == "youtu.be":
        video_id = path_parts[0] if path_parts else None
    elif host in ("youtube.com", "youtube-nocookie.com"):
        if path_parts and path_parts[0] == "watch":
            video_id = (parse_qs(parsed.query).get("v") or [None])[0]
        elif len(path_parts) >= 2 and path_parts[0] in ("embed", "shorts", "live", "v"):
            video_id = path_parts[1]
        elif not path_parts:
            video_id = (parse_qs(parsed.query).get("v") or [None])[0]

    if video_id and VIDEO_ID_RE.match(video_id):
        return video_id
    return None


def parse_segment_start_seconds(text: str) -> Optional[int]:
    if not text:
        return None
    match = HEADER_TIME_RE.match(text.strip())
    if not match:
        return None
    hours, minutes, seconds = match.groups()
    if hours is not None:
        return int(hours) * 3600 + int(minutes) * 60 + int(seconds)
    return int(minutes) * 60 + int(seconds)


def segments_to_pages(segments, max_pages: int = MAX_PAGES) -> list[str]:
    buckets: dict[int, list[str]] = {}
    for seg in segments:
        if isinstance(seg, dict):
            raw_text = seg.get("text", "")
            raw_start = seg.get("start", 0)
        else:
            raw_text = getattr(seg, "text", "")
            raw_start = getattr(seg, "start", 0)

        cleaned = re.sub(r"\s+", " ", str(raw_text or "")).strip()
        if not cleaned:
            continue
        try:
            minute = int(max(0.0, float(raw_start)) // 60)
        except (TypeError, ValueError):
            minute = 0
        buckets.setdefault(minute, []).append(cleaned)

    pages: list[str] = []
    for minute in sorted(buckets.keys()):
        if len(pages) >= max_pages:
            break
        header = f"[{minute:02d}:00 - {minute + 1:02d}:00]"
        pages.append(f"{header}\n{' '.join(buckets[minute])}")
    return pages


def _map_transcript_error(error: Exception) -> HTTPException:
    name = type(error).__name__
    if name == "TranscriptsDisabled":
        return HTTPException(status_code=422, detail="Captions are disabled for this YouTube video.")
    if name == "NoTranscriptFound":
        return HTTPException(status_code=422, detail="No captions were found for this YouTube video.")
    if name in ("VideoUnavailable", "VideoUnplayable", "AgeRestricted", "InvalidVideoId"):
        return HTTPException(
            status_code=422,
            detail="This YouTube video is unavailable, private, or cannot be accessed.",
        )
    if name in (
        "RequestBlocked",
        "IpBlocked",
        "YouTubeRequestFailed",
        "TooManyRequests",
        "CouldNotRetrieveTranscript",
        "PoTokenRequired",
    ):
        return HTTPException(
            status_code=422,
            detail="YouTube blocked the caption request. Please try again later or try another video.",
        )
    return HTTPException(
        status_code=422,
        detail="Could not read captions for this YouTube video. Make sure the video has captions enabled.",
    )


def fetch_transcript(video_id: str):
    try:
        from youtube_transcript_api import YouTubeTranscriptApi
    except ImportError:
        raise HTTPException(
            status_code=503,
            detail="YouTube caption support is not installed on the server.",
        )

    try:
        api = YouTubeTranscriptApi()
        if hasattr(api, "fetch"):
            try:
                return list(api.fetch(video_id, languages=PREFERRED_LANGUAGES))
            except Exception as err:
                if type(err).__name__ != "NoTranscriptFound":
                    raise
                transcript_list = api.list(video_id)
                first = next(iter(transcript_list), None)
                if first is None:
                    raise HTTPException(
                        status_code=422, detail="No captions were found for this YouTube video."
                    )
                return list(first.fetch())

        # Legacy youtube-transcript-api (< 1.0)
        try:
            return list(YouTubeTranscriptApi.get_transcript(video_id, languages=PREFERRED_LANGUAGES))
        except Exception as err:
            if type(err).__name__ != "NoTranscriptFound":
                raise
            transcript_list = YouTubeTranscriptApi.list_transcripts(video_id)
            first = next(iter(transcript_list), None)
            if first is None:
                raise HTTPException(
                    status_code=422, detail="No captions were found for this YouTube video."
                )
            return list(first.fetch())
    except HTTPException:
        raise
    except Exception as error:
        print(f"YouTube transcript error ({video_id}): {error!r}")
        raise _map_transcript_error(error)


def fetch_video_title(video_id: str) -> str:
    watch_url = f"https://www.youtube.com/watch?v={video_id}"
    try:
        response = httpx.get(
            "https://www.youtube.com/oembed",
            params={"format": "json", "url": watch_url},
            timeout=6.0,
        )
        if response.status_code == 200:
            title = str(response.json().get("title", "")).strip()
            if title:
                return title[:120]
    except Exception:
        pass
    return f"YouTube video {video_id}"


@router.post("/youtube", status_code=201)
def add_youtube_video(
    body: YouTubeRequest,
    background_tasks: BackgroundTasks,
    user=Depends(get_current_user),
):
    video_id = extract_video_id(body.url)
    if not video_id:
        raise HTTPException(
            status_code=400,
            detail="Please enter a valid YouTube video link or 11-character video ID.",
        )

    # Plan document limit (same rule as PDF upload)
    plan = get_plan(user["id"])
    limit = PLAN_LIMITS[plan]["max_documents"]
    if limit is not None:
        count = (
            supabase.table("documents")
            .select("id", count="exact")
            .eq("user_id", user["id"])
            .execute()
            .count
        )
        if count >= limit:
            raise HTTPException(
                status_code=403,
                detail=f"The {plan} plan allows {limit} documents. Upgrade to add more.",
            )

    filename = f"youtube-{video_id}"
    existing = (
        supabase.table("documents")
        .select("id")
        .eq("user_id", user["id"])
        .eq("filename", filename)
        .execute()
        .data
    )
    if existing:
        raise HTTPException(status_code=409, detail="This video is already in your library.")

    segments = fetch_transcript(video_id)
    pages = segments_to_pages(segments, max_pages=MAX_PAGES)
    body_chars = sum(len(p.split("\n", 1)[1]) for p in pages if "\n" in p)
    if not pages or body_chars < MIN_TRANSCRIPT_CHARS:
        raise HTTPException(
            status_code=422,
            detail="This video's captions are too short to study from.",
        )

    title = fetch_video_title(video_id)
    source_url = f"https://www.youtube.com/watch?v={video_id}"

    document = None
    try:
        document = (
            supabase.table("documents")
            .insert(
                {
                    "user_id": user["id"],
                    "title": title,
                    "filename": filename,
                    "storage_path": f"youtube/{video_id}",
                    "page_count": len(pages),
                    "status": "processing",
                    "source_type": "youtube",
                    "source_url": source_url,
                }
            )
            .execute()
            .data[0]
        )
        rows = [
            {"document_id": document["id"], "page_number": i + 1, "text": text}
            for i, text in enumerate(pages)
        ]
        supabase.table("document_pages").insert(rows).execute()
        supabase.table("usage_logs").insert({"user_id": user["id"], "action": "youtube"}).execute()
    except HTTPException:
        raise
    except Exception as error:
        print(f"Could not save YouTube video: {error!r}")
        if document:
            try:
                supabase.table("documents").delete().eq("id", document["id"]).execute()
            except Exception:
                pass
        raise HTTPException(status_code=500, detail="Could not save the YouTube video.")

    background_tasks.add_task(index_document, document["id"], user["id"])
    return document
