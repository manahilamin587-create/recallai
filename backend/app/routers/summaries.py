from typing import Literal, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from app.auth import get_current_user
from app.routers.chat import ai_usage, build_style_instruction
from app.routers.documents import get_plan, own_document
from app.security import require_owned_row
from app.services.ai import AIUnavailable, generate_answer
from app.supabase_client import supabase

router = APIRouter(prefix="/api", tags=["summaries"])

MAX_CONTEXT_CHARS = 100_000

KINDS = {
    "summary": "Write a clear summary. Start with one sentence stating the main idea, then cover the important points.",
    "key_points": "List the key points as short bullet points, most important first.",
    "notes": "Write structured study notes with short headings (##) and bullet points, in the order the material presents them.",
    "definitions": "List the important terms, each with a one-sentence definition that the text itself gives or clearly implies.",
}

SYSTEM_TEMPLATE = """You are RecallAI, a study assistant.
Use ONLY the text provided. Do not add outside knowledge. If the text has too little content for the task, say so briefly.
{cite_rule}
Task: {kind}
{style}
Format the answer in Markdown."""

GENERAL_SUMMARY_TEMPLATE = """You are RecallAI, a helpful study tutor.
Start from the provided material (citing it where relevant: {cite_rule}), AND enrich the explanation using general subject knowledge and concrete real-world examples so the student truly understands every concept.
Task: {kind}
{style}
Format the answer in Markdown."""


class SummaryRequest(BaseModel):
    kind: Literal["summary", "key_points", "notes", "definitions"] = "summary"
    style: str = "beginner"
    language: Optional[str] = None
    general_ai: bool = False
    page_from: Optional[int] = None
    page_to: Optional[int] = None


@router.post("/documents/{doc_id}/summaries", status_code=201)
def create_summary(doc_id: str, body: SummaryRequest, user=Depends(get_current_user)):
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
    is_video = document.get("source_type") == "youtube"
    unit_label = "Minute" if is_video else "Page"
    parts, total, last_page, truncated = [], 0, page_from, False
    for page in pages:
        text = (page["text"] or "").strip()
        if not text:
            continue
        block = f"{unit_label} {page['page_number']}:\n{text}"
        if total + len(block) > MAX_CONTEXT_CHARS:
            truncated = True
            break
        parts.append(block)
        total += len(block)
        last_page = page["page_number"]
    if not parts:
        raise HTTPException(status_code=400, detail="No text found in that page range.")

    cite_rule = (
        "Cite video segments like [min. 5] after the statements they support."
        if is_video
        else "Cite pages like [p. 12] after the statements they support."
    )
    style_instruction, is_roman_urdu = build_style_instruction(body.style, body.language)
    template = GENERAL_SUMMARY_TEMPLATE if body.general_ai else SYSTEM_TEMPLATE
    system = template.format(
        cite_rule=cite_rule,
        kind=KINDS[body.kind],
        style=style_instruction,
    )
    prompt_suffix = (
        "\n\nReminder: Write the full output in Roman Urdu (Urdu using English letters, keeping technical terms in English)."
        if is_roman_urdu
        else ""
    )
    try:
        content = generate_answer(system, "Text:\n\n" + "\n\n".join(parts) + prompt_suffix)
    except HTTPException:
        raise
    except AIUnavailable as error:
        raise HTTPException(status_code=503, detail=str(error))
    except Exception as error:
        print(f"Summary failed: {error!r}")
        raise HTTPException(
            status_code=502, detail="The AI service did not respond. Please try again in a moment."
        )
    if not content:
        raise HTTPException(status_code=502, detail="The AI returned an empty answer. Please try again.")

    row = (
        supabase.table("summaries")
        .insert(
            {
                "user_id": user["id"],
                "document_id": doc_id,
                "kind": body.kind,
                "style": "roman_urdu" if is_roman_urdu else body.style,
                "page_from": page_from,
                "page_to": last_page if truncated else page_to,
                "content": content,
                "truncated": truncated,
            }
        )
        .execute()
        .data[0]
    )
    supabase.table("usage_logs").insert({"user_id": user["id"], "action": "ai_summary"}).execute()
    return {**row, "ai_used": used["ai_used"] + 1, "ai_limit": used["ai_limit"]}


@router.get("/documents/{doc_id}/summaries")
def list_summaries(doc_id: str, user=Depends(get_current_user)):
    own_document(doc_id, user["id"])
    rows = (
        supabase.table("summaries")
        .select("*")
        .eq("document_id", doc_id)
        .eq("user_id", user["id"])
        .order("created_at", desc=True)
        .execute()
        .data
    )
    return {"summaries": rows}


@router.delete("/summaries/{summary_id}")
def delete_summary(summary_id: str, user=Depends(get_current_user)):
    row = require_owned_row("summaries", summary_id, user["id"], "Saved item")
    supabase.table("summaries").delete().eq("id", row["id"]).eq("user_id", user["id"]).execute()
    return {"deleted": row["id"]}
