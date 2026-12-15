from datetime import datetime, timezone
from typing import Literal, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from app.auth import get_current_user
from app.routers.chat import ai_usage, build_style_instruction
from app.routers.documents import get_plan, own_document
from app.routers.quizzes import parse_json
from app.services.ai import AIUnavailable, generate_json
from app.services.spaced import next_review
from app.supabase_client import supabase

router = APIRouter(prefix="/api", tags=["flashcards"])

MAX_CONTEXT_CHARS = 60_000

CARD_SYSTEM = """You are RecallAI, a study assistant that writes flashcards.
Use ONLY the text provided. Never use outside knowledge.
Write __COUNT__ flashcards. Each card tests ONE idea: the front is a short question or term, the back is a clear answer of one to three sentences.
__STYLE__
Return ONLY valid JSON in exactly this shape:
{"title": "short set title", "cards": [{"front": "...", "back": "...", "topic": "short topic", "page": 12}]}
Rules: "page" is the page number the card comes from, taken from the "Page N:" labels in the text.
"topic" is a label of 1 to 4 words. Do not repeat cards."""


class FlashcardRequest(BaseModel):
    num_cards: int = Field(default=10, ge=3, le=25)
    style: str = "beginner"
    language: Optional[str] = None
    page_from: Optional[int] = None
    page_to: Optional[int] = None


class NewCard(BaseModel):
    front: str = Field(min_length=1, max_length=500)
    back: str = Field(min_length=1, max_length=2000)
    topic: str = Field(default="General", max_length=80)


class CardUpdate(BaseModel):
    front: Optional[str] = Field(default=None, max_length=500)
    back: Optional[str] = Field(default=None, max_length=2000)
    topic: Optional[str] = Field(default=None, max_length=80)
    difficult: Optional[bool] = None
    reviewed: Optional[bool] = None


class CardReview(BaseModel):
    rating: Literal["again", "hard", "good", "easy"]


def own_set(set_id: str, user_id: str) -> dict:
    try:
        result = (
            supabase.table("flashcard_sets").select("*").eq("id", set_id).eq("user_id", user_id).execute()
        )
    except Exception:
        raise HTTPException(status_code=404, detail="Flashcard set not found.")
    if not result.data:
        raise HTTPException(status_code=404, detail="Flashcard set not found.")
    return result.data[0]


def own_card(card_id: str, user_id: str) -> dict:
    try:
        result = (
            supabase.table("flashcards").select("*").eq("id", card_id).eq("user_id", user_id).execute()
        )
    except Exception:
        raise HTTPException(status_code=404, detail="Flashcard not found.")
    if not result.data:
        raise HTTPException(status_code=404, detail="Flashcard not found.")
    return result.data[0]


@router.post("/documents/{doc_id}/flashcards", status_code=201)
def create_flashcards(doc_id: str, body: FlashcardRequest, user=Depends(get_current_user)):
    document = own_document(doc_id, user["id"])
    if document["status"] != "ready":
        raise HTTPException(status_code=400, detail="This document is not ready yet.")

    plan = get_plan(user["id"])
    used = ai_usage(user["id"], plan)
    if used["ai_used"] >= used["ai_limit"]:
        raise HTTPException(
            status_code=403,
            detail=f"The {plan} plan allows {used['ai_limit']} AI requests a month. Upgrade to do more.",
        )

    page_from = max(1, body.page_from or 1)
    page_to = min(document["page_count"], body.page_to or document["page_count"])
    if page_from > page_to:
        raise HTTPException(status_code=400, detail="The first page cannot be after the last page.")

    pages = (
        supabase.table("document_pages")
        .select("page_number,text")
        .eq("document_id", doc_id)
        .gte("page_number", page_from)
        .lte("page_number", page_to)
        .order("page_number")
        .execute()
        .data
    )
    parts, total = [], 0
    for page in pages:
        text = (page["text"] or "").strip()
        if not text:
            continue
        block = f"Page {page['page_number']}:\n{text}"
        if total + len(block) > MAX_CONTEXT_CHARS:
            break
        parts.append(block)
        total += len(block)
    if not parts:
        raise HTTPException(status_code=400, detail="No text found in that page range.")

    style_instruction, is_roman_urdu = build_style_instruction(body.style, body.language)
    system = CARD_SYSTEM.replace("__COUNT__", str(body.num_cards)).replace(
        "__STYLE__", style_instruction
    )
    prompt_suffix = (
        "\n\nReminder: Write card fronts and backs in Roman Urdu (Urdu using English letters, keeping technical terms in English)."
        if is_roman_urdu
        else ""
    )
    try:
        data = parse_json(generate_json(system, "Text:\n\n" + "\n\n".join(parts) + prompt_suffix))
        if isinstance(data, list):
            data = {"cards": data}
        raw_cards = data.get("cards") if isinstance(data, dict) else None
    except HTTPException:
        raise
    except AIUnavailable as error:
        raise HTTPException(status_code=503, detail=str(error))
    except Exception as error:
        print(f"Flashcard generation failed: {error!r}")
        raise HTTPException(
            status_code=502, detail="The AI returned invalid flashcards. Please try again."
        )

    cards = []
    for item in raw_cards if isinstance(raw_cards, list) else []:
        if not isinstance(item, dict):
            continue
        front = str(item.get("front", "")).strip()
        back = str(item.get("back", "")).strip()
        if not front or not back:
            continue
        page = item.get("page")
        page = page if isinstance(page, int) and page_from <= page <= page_to else None
        cards.append(
            {
                "front": front[:500],
                "back": back[:2000],
                "topic": str(item.get("topic", "")).strip()[:80] or "General",
                "page": page,
            }
        )
    if len(cards) < 3:
        raise HTTPException(
            status_code=502, detail="The AI returned too few valid flashcards. Please try again."
        )

    title = str(data.get("title") or f"{document['title']} flashcards").strip()[:100]
    card_set = (
        supabase.table("flashcard_sets")
        .insert({"user_id": user["id"], "document_id": doc_id, "title": title})
        .execute()
        .data[0]
    )
    rows = [
        {**c, "set_id": card_set["id"], "user_id": user["id"], "position": i}
        for i, c in enumerate(cards, start=1)
    ]
    try:
        supabase.table("flashcards").insert(rows).execute()
    except Exception as error:
        print(f"Could not save flashcards: {error!r}")
        supabase.table("flashcard_sets").delete().eq("id", card_set["id"]).execute()
        raise HTTPException(status_code=500, detail="Could not save the flashcards.")
    supabase.table("usage_logs").insert({"user_id": user["id"], "action": "ai_flashcards"}).execute()
    return {
        "id": card_set["id"],
        "title": title,
        "num_cards": len(cards),
        "ai_used": used["ai_used"] + 1,
        "ai_limit": used["ai_limit"],
    }


@router.get("/flashcard-sets")
def list_sets(user=Depends(get_current_user)):
    sets = (
        supabase.table("flashcard_sets")
        .select("id,title,document_id,created_at")
        .eq("user_id", user["id"])
        .order("created_at", desc=True)
        .execute()
        .data
    )
    titles = {
        d["id"]: d["title"]
        for d in supabase.table("documents").select("id,title").eq("user_id", user["id"]).execute().data
    }
    cards = (
        supabase.table("flashcards").select("set_id,difficult").eq("user_id", user["id"]).execute().data
    )
    counts = {}
    for c in cards:
        entry = counts.setdefault(c["set_id"], {"total": 0, "difficult": 0})
        entry["total"] += 1
        entry["difficult"] += 1 if c["difficult"] else 0
    for s in sets:
        s["document_title"] = titles.get(s["document_id"], "Deleted document")
        s["num_cards"] = counts.get(s["id"], {}).get("total", 0)
        s["num_difficult"] = counts.get(s["id"], {}).get("difficult", 0)
    return {"sets": sets}


@router.get("/flashcard-sets/{set_id}")
def get_set(set_id: str, user=Depends(get_current_user)):
    card_set = own_set(set_id, user["id"])
    doc_rows = (
        supabase.table("documents")
        .select("source_type,source_url")
        .eq("id", card_set["document_id"])
        .eq("user_id", user["id"])
        .execute()
        .data
        if card_set.get("document_id")
        else []
    )
    card_set["source_type"] = (doc_rows[0].get("source_type") or "pdf") if doc_rows else "pdf"
    card_set["source_url"] = doc_rows[0].get("source_url") if doc_rows else None
    cards = (
        supabase.table("flashcards")
        .select("*")
        .eq("set_id", set_id)
        .order("position")
        .order("created_at")
        .execute()
        .data
    )
    return {"set": card_set, "cards": cards}


@router.post("/flashcard-sets/{set_id}/cards", status_code=201)
def add_card(set_id: str, body: NewCard, user=Depends(get_current_user)):
    own_set(set_id, user["id"])
    front, back = body.front.strip(), body.back.strip()
    if not front or not back:
        raise HTTPException(status_code=400, detail="Both sides of the card need some text.")
    last = (
        supabase.table("flashcards")
        .select("position")
        .eq("set_id", set_id)
        .order("position", desc=True)
        .limit(1)
        .execute()
        .data
    )
    position = (last[0]["position"] + 1) if last else 1
    row = (
        supabase.table("flashcards")
        .insert(
            {
                "set_id": set_id,
                "user_id": user["id"],
                "position": position,
                "front": front,
                "back": back,
                "topic": body.topic.strip() or "General",
            }
        )
        .execute()
        .data[0]
    )
    return row


@router.get("/flashcards/due")
def get_due_cards(user=Depends(get_current_user)):
    now_iso = datetime.now(timezone.utc).isoformat()
    try:
        rows = (
            supabase.table("flashcards")
            .select("*")
            .eq("user_id", user["id"])
            .lte("due_at", now_iso)
            .order("due_at")
            .limit(50)
            .execute()
            .data
        )
    except Exception:
        rows = (
            supabase.table("flashcards")
            .select("*")
            .eq("user_id", user["id"])
            .order("created_at")
            .limit(50)
            .execute()
            .data
        )
    sets = {
        s["id"]: s
        for s in supabase.table("flashcard_sets")
        .select("id,title,document_id")
        .eq("user_id", user["id"])
        .execute()
        .data
    }
    for c in rows:
        parent = sets.get(c["set_id"], {})
        c["set_title"] = parent.get("title", "Flashcard set")
        c["document_id"] = parent.get("document_id")
    return {"count": len(rows), "cards": rows}


@router.post("/flashcards/{card_id}/review")
def review_card(card_id: str, body: CardReview, user=Depends(get_current_user)):
    card = own_card(card_id, user["id"])
    now_dt = datetime.now(timezone.utc)
    schedule = next_review(
        ease=card.get("ease", 2.5),
        interval_days=card.get("interval_days", 0.0),
        repetitions=card.get("repetitions", 0),
        rating=body.rating,
        now=now_dt,
    )
    now_iso = now_dt.isoformat()
    changes = {
        **schedule,
        "review_count": (card.get("review_count") or 0) + 1,
        "last_reviewed_at": now_iso,
        "difficult": body.rating in ("again", "hard"),
        "updated_at": now_iso,
    }
    updated = (
        supabase.table("flashcards")
        .update(changes)
        .eq("id", card_id)
        .eq("user_id", user["id"])
        .execute()
        .data[0]
    )
    return updated


@router.patch("/flashcards/{card_id}")
def update_card(card_id: str, body: CardUpdate, user=Depends(get_current_user)):
    card = own_card(card_id, user["id"])
    changes = body.model_dump(exclude_none=True)
    reviewed = changes.pop("reviewed", False)
    for key in ("front", "back", "topic"):
        if key in changes:
            changes[key] = changes[key].strip()
            if not changes[key]:
                raise HTTPException(status_code=400, detail="This field cannot be empty.")
    now = datetime.now(timezone.utc).isoformat()
    if reviewed:
        changes["review_count"] = card["review_count"] + 1
        changes["last_reviewed_at"] = now
    if not changes:
        return card
    changes["updated_at"] = now
    return supabase.table("flashcards").update(changes).eq("id", card_id).execute().data[0]


@router.delete("/flashcards/{card_id}")
def delete_card(card_id: str, user=Depends(get_current_user)):
    own_card(card_id, user["id"])
    supabase.table("flashcards").delete().eq("id", card_id).execute()
    return {"deleted": card_id}


@router.delete("/flashcard-sets/{set_id}")
def delete_set(set_id: str, user=Depends(get_current_user)):
    own_set(set_id, user["id"])
    supabase.table("flashcard_sets").delete().eq("id", set_id).execute()
    return {"deleted": set_id}
