import re
from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from app.auth import get_current_user
from app.config import PLAN_LIMITS
from app.routers.documents import get_plan
from app.services.ai import AIUnavailable, embed_texts, generate_answer
from app.supabase_client import supabase

router = APIRouter(prefix="/api", tags=["chat"])

STYLES = {
    "beginner": "Explain in a beginner-friendly way and define any technical term you use.",
    "simple": "Use simple English with short sentences.",
    "detailed": "Give a detailed, thorough explanation.",
    "example": "Explain mainly through concrete examples.",
    "exam": "Answer in an exam-oriented way: key points first, then the definitions worth remembering.",
}

SYSTEM_TEMPLATE = """You are RecallAI, a study assistant.
Answer the student's question using ONLY the numbered context sources provided.
Rules:
- If the sources do not contain enough information to answer, reply with exactly: NOT_FOUND
- Never use outside knowledge and never guess.
- After each claim, cite its source like [Source 2]. Cite one source per bracket.
- {style}
- Keep the answer focused and well organised."""

NOT_FOUND_MESSAGE = "I could not find this in your selected documents."


class ChatRequest(BaseModel):
    question: str = Field(min_length=3, max_length=1000)
    document_ids: Optional[list[str]] = None
    style: str = "beginner"


def month_start() -> str:
    now = datetime.now(timezone.utc)
    return now.replace(day=1, hour=0, minute=0, second=0, microsecond=0).isoformat()


def ai_usage(user_id: str, plan: str) -> dict:
    used = (
        supabase.table("usage_logs")
        .select("id", count="exact")
        .eq("user_id", user_id)
        .eq("action", "ai_chat")
        .gte("created_at", month_start())
        .execute()
        .count
        or 0
    )
    return {"ai_used": used, "ai_limit": PLAN_LIMITS[plan]["ai_requests_per_month"]}


def page_label(match: dict) -> str:
    start, end = match["page_start"], match["page_end"]
    return f"p. {start}" if start == end else f"pp. {start}\u2013{end}"


@router.get("/usage")
def usage(user=Depends(get_current_user)):
    plan = get_plan(user["id"])
    return {"plan": plan, **ai_usage(user["id"], plan)}


@router.post("/chat")
def chat(body: ChatRequest, user=Depends(get_current_user)):
    plan = get_plan(user["id"])
    used = ai_usage(user["id"], plan)
    if used["ai_used"] >= used["ai_limit"]:
        raise HTTPException(
            status_code=403,
            detail=f"The {plan} plan allows {used['ai_limit']} AI questions a month. Upgrade to ask more.",
        )

    # Only this user's documents that finished processing
    try:
        query = (
            supabase.table("documents")
            .select("id,title")
            .eq("user_id", user["id"])
            .eq("status", "ready")
        )
        if body.document_ids:
            query = query.in_("id", body.document_ids)
        docs = query.execute().data
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid document selection.")
    if not docs:
        raise HTTPException(
            status_code=400, detail="Select at least one document that has finished processing."
        )
    titles = {d["id"]: d["title"] for d in docs}

    try:
        question_vector = embed_texts([body.question], "RETRIEVAL_QUERY")[0]
        matches = (
            supabase.rpc(
                "match_chunks",
                {
                    "query_embedding": question_vector,
                    "match_count": 6,
                    "p_user_id": user["id"],
                    "p_document_ids": list(titles.keys()),
                },
            )
            .execute()
            .data
        )
        if matches:
            blocks = [
                f"[Source {i}] Document: {titles.get(m['document_id'], 'Unknown')} | {page_label(m)}\n{m['content']}"
                for i, m in enumerate(matches, start=1)
            ]
            system = SYSTEM_TEMPLATE.format(style=STYLES.get(body.style, STYLES["beginner"]))
            prompt = "Context sources:\n\n" + "\n\n".join(blocks) + f"\n\nQuestion: {body.question}"
            answer = generate_answer(system, prompt)
        else:
            answer = "NOT_FOUND"
    except AIUnavailable as error:
        raise HTTPException(status_code=503, detail=str(error))
    except Exception as error:
        print(f"Chat failed: {error!r}")
        raise HTTPException(
            status_code=502, detail="The AI service did not respond. Please try again in a moment."
        )

    supabase.table("usage_logs").insert({"user_id": user["id"], "action": "ai_chat"}).execute()
    used["ai_used"] += 1

    if answer.strip().upper().startswith("NOT_FOUND"):
        return {"answer": NOT_FOUND_MESSAGE, "found": False, "sources": [], **used}

    multiple_documents = len(titles) > 1
    cited = []

    def replace_citation(match_obj):
        labels = []
        for number in re.findall(r"\d+", match_obj.group(0)):
            n = int(number)
            if 1 <= n <= len(matches):
                if n not in cited:
                    cited.append(n)
                m = matches[n - 1]
                label = page_label(m)
                if multiple_documents:
                    label = f"{titles.get(m['document_id'], 'Unknown')}, {label}"
                labels.append(label)
        return f"[{'; '.join(labels)}]" if labels else ""

    text = re.sub(r"\[Sources?[^\]]*\]", replace_citation, answer)
    if not cited:
        cited = [1, 2, 3][: len(matches)]

    sources = [
        {
            "document_id": matches[n - 1]["document_id"],
            "title": titles.get(matches[n - 1]["document_id"], "Unknown"),
            "page_start": matches[n - 1]["page_start"],
            "page_end": matches[n - 1]["page_end"],
            "snippet": matches[n - 1]["content"][:200],
        }
        for n in cited
    ]
    return {"answer": text, "found": True, "sources": sources, **used}
