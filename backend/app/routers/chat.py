import re
from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from app.auth import get_current_user
from app.config import PLAN_LIMITS
from app.routers.documents import get_plan
from app.routers.youtube import parse_segment_start_seconds
from app.services.ai import AIUnavailable, embed_texts, generate_answer
from app.supabase_client import supabase

router = APIRouter(prefix="/api", tags=["chat"])

STYLES = {
    "beginner": "Explain in a beginner-friendly way and define any technical term you use.",
    "simple": "Use simple English with short sentences.",
    "detailed": "Give a detailed, thorough explanation.",
    "example": "Explain mainly through concrete examples.",
    "exam": "Answer in an exam-oriented way: key points first, then the definitions worth remembering.",
    "roman_urdu": "Write the entire explanation in natural conversational Roman Urdu (Urdu written in English/Latin letters, e.g., 'Ye concept is liye important hai kyunke...'). Do NOT write in Urdu/Arabic script and do NOT reply in pure English. Keep technical terms in English and keep citations exactly as instructed.",
    "urdu": "Write the entire explanation in natural conversational Roman Urdu (Urdu written in English/Latin letters, e.g., 'Ye concept is liye important hai kyunke...'). Do NOT write in Urdu/Arabic script and do NOT reply in pure English. Keep technical terms in English and keep citations exactly as instructed.",
}

ROMAN_URDU_RULE = (
    "IMPORTANT: Write your entire response in natural conversational Roman Urdu "
    "(Urdu written in English/Latin letters, e.g., 'Ye concept is liye zaroori hai kyunke...'). "
    "Do NOT use Urdu/Arabic script and do NOT reply in pure English. "
    "Keep technical terms in English and keep citations exactly as instructed."
)


def build_style_instruction(style: str, language: Optional[str] = None) -> tuple[str, bool]:
    use_roman_urdu = (language or "").lower() in ("roman_urdu", "urdu") or style in ("roman_urdu", "urdu")
    if use_roman_urdu:
        base_style = style if style not in ("roman_urdu", "urdu") else "beginner"
        extra = STYLES.get(base_style, STYLES["beginner"])
        if base_style == "simple":
            extra = "Use short, simple sentences that are easy to follow."
        return f"{extra} {ROMAN_URDU_RULE}", True
    return STYLES.get(style, STYLES["beginner"]), False

SYSTEM_TEMPLATE = """You are RecallAI, a study assistant.
Answer the student's question using ONLY the numbered context sources provided.
Rules:
- If the sources do not contain enough information to answer, reply with exactly: NOT_FOUND
- Never use outside knowledge and never guess.
- After each claim, cite its source like [Source 2]. Cite one source per bracket.
- {style}
- Keep the answer focused and well organised."""

GENERAL_SYSTEM_TEMPLATE = """You are RecallAI, an exam-prep study tutor.
Answer the student's question clearly using your general subject knowledge AND concrete, easy-to-understand examples.
Rules:
- If numbered context sources from the student's documents are provided and relevant, incorporate them and cite them like [Source 1], while freely expanding with general knowledge and clear examples so the student truly understands.
- Always include at least one concrete example when explaining a concept.
- {style}
- Keep the answer focused, structured, and exam-friendly."""

NOT_FOUND_MESSAGE = "I could not find this in your selected documents."


class ChatRequest(BaseModel):
    question: str = Field(min_length=3, max_length=1000)
    document_ids: Optional[list[str]] = None
    style: str = "beginner"
    language: Optional[str] = None
    general_ai: bool = False
    conversation_id: Optional[str] = None


def month_start() -> str:
    now = datetime.now(timezone.utc)
    return now.replace(day=1, hour=0, minute=0, second=0, microsecond=0).isoformat()


def ai_usage(user_id: str, plan: str) -> dict:
    used = (
        supabase.table("usage_logs")
        .select("id", count="exact")
        .eq("user_id", user_id)
        .like("action", "ai_%")
        .gte("created_at", month_start())
        .execute()
        .count
        or 0
    )
    return {"ai_used": used, "ai_limit": PLAN_LIMITS[plan]["ai_requests_per_month"]}


def page_label(match: dict, source_type: str = "pdf") -> str:
    start, end = match["page_start"], match["page_end"]
    if source_type == "youtube":
        return f"min. {start}" if start == end else f"min. {start}\u2013{end}"
    return f"p. {start}" if start == end else f"pp. {start}\u2013{end}"


def own_conversation(conversation_id: str, user_id: str) -> dict:
    try:
        result = (
            supabase.table("conversations")
            .select("*")
            .eq("id", conversation_id)
            .eq("user_id", user_id)
            .execute()
        )
    except Exception:
        raise HTTPException(status_code=404, detail="Conversation not found.")
    if not result.data:
        raise HTTPException(status_code=404, detail="Conversation not found.")
    return result.data[0]


def save_exchange(user_id: str, conversation_id, question: str, style: str, result: dict):
    """Save the question and the answer. A saving problem never loses the answer."""
    try:
        if conversation_id is None:
            conversation = (
                supabase.table("conversations")
                .insert({"user_id": user_id, "title": question[:60], "style": style})
                .execute()
                .data[0]
            )
            conversation_id = conversation["id"]
        else:
            supabase.table("conversations").update(
                {"updated_at": datetime.now(timezone.utc).isoformat()}
            ).eq("id", conversation_id).execute()
        supabase.table("messages").insert(
            [
                {
                    "conversation_id": conversation_id,
                    "user_id": user_id,
                    "role": "user",
                    "content": question,
                    "found": None,
                    "sources": [],
                },
                {
                    "conversation_id": conversation_id,
                    "user_id": user_id,
                    "role": "assistant",
                    "content": result["answer"],
                    "found": result["found"],
                    "sources": result["sources"],
                },
            ]
        ).execute()
        return conversation_id
    except Exception as error:
        print(f"Could not save conversation: {error!r}")
        return None


@router.get("/usage")
def usage(user=Depends(get_current_user)):
    plan = get_plan(user["id"])
    return {"plan": plan, **ai_usage(user["id"], plan)}


@router.get("/conversations")
def list_conversations(user=Depends(get_current_user)):
    rows = (
        supabase.table("conversations")
        .select("id,title,style,updated_at")
        .eq("user_id", user["id"])
        .order("updated_at", desc=True)
        .limit(50)
        .execute()
        .data
    )
    return {"conversations": rows}


@router.get("/conversations/{conversation_id}")
def get_conversation(conversation_id: str, user=Depends(get_current_user)):
    conversation = own_conversation(conversation_id, user["id"])
    messages = (
        supabase.table("messages")
        .select("role,content,found,sources,created_at")
        .eq("conversation_id", conversation_id)
        .order("id")
        .execute()
        .data
    )
    return {"conversation": conversation, "messages": messages}


@router.delete("/conversations/{conversation_id}")
def delete_conversation(conversation_id: str, user=Depends(get_current_user)):
    own_conversation(conversation_id, user["id"])
    supabase.table("conversations").delete().eq("id", conversation_id).execute()
    return {"deleted": conversation_id}


@router.post("/chat")
def chat(body: ChatRequest, user=Depends(get_current_user)):
    plan = get_plan(user["id"])
    used = ai_usage(user["id"], plan)
    if used["ai_used"] >= used["ai_limit"]:
        raise HTTPException(
            status_code=403,
            detail=f"The {plan} plan allows {used['ai_limit']} AI requests a month. Upgrade to do more.",
        )
    if body.conversation_id:
        own_conversation(body.conversation_id, user["id"])

    # Only this user's documents that finished processing
    docs = []
    if body.document_ids or not body.general_ai:
        try:
            query = (
                supabase.table("documents")
                .select("id,title,source_type,source_url")
                .eq("user_id", user["id"])
                .eq("status", "ready")
            )
            if body.document_ids:
                query = query.in_("id", body.document_ids)
            docs = query.execute().data
        except Exception:
            raise HTTPException(status_code=400, detail="Invalid document selection.")
    if not docs and not body.general_ai:
        raise HTTPException(
            status_code=400, detail="Select at least one document that has finished processing."
        )
    docs_by_id = {d["id"]: d for d in docs}
    titles = {d["id"]: d["title"] for d in docs}

    try:
        matches = []
        if titles:
            question_vector = embed_texts([body.question], "RETRIEVAL_QUERY")[0]
            matches = (
                supabase.rpc(
                    "match_chunks",
                    {
                        "query_embedding": question_vector,
                        "match_count": 4 if body.general_ai else 6,
                        "p_user_id": user["id"],
                        "p_document_ids": list(titles.keys()),
                    },
                )
                .execute()
                .data
            )

        style_instruction, is_roman_urdu = build_style_instruction(body.style, body.language)
        lang_reminder = (
            "\n\nReminder: Write the full answer in Roman Urdu (Urdu using English letters, keeping technical terms in English)."
            if is_roman_urdu
            else ""
        )

        if body.general_ai:
            system = GENERAL_SYSTEM_TEMPLATE.format(style=style_instruction)
            if matches:
                blocks = [
                    f"[Source {i}] Document: {titles.get(m['document_id'], 'Unknown')} | {page_label(m, docs_by_id.get(m['document_id'], {}).get('source_type', 'pdf'))}\n{m['content']}"
                    for i, m in enumerate(matches, start=1)
                ]
                prompt = (
                    "Optional context from the student's notes:\n\n"
                    + "\n\n".join(blocks)
                    + f"\n\nQuestion: {body.question}{lang_reminder}"
                )
            else:
                prompt = f"Question: {body.question}{lang_reminder}"
            answer = generate_answer(system, prompt)
        elif matches:
            blocks = [
                f"[Source {i}] Document: {titles.get(m['document_id'], 'Unknown')} | {page_label(m, docs_by_id.get(m['document_id'], {}).get('source_type', 'pdf'))}\n{m['content']}"
                for i, m in enumerate(matches, start=1)
            ]
            system = SYSTEM_TEMPLATE.format(style=style_instruction)
            prompt = (
                "Context sources:\n\n"
                + "\n\n".join(blocks)
                + f"\n\nQuestion: {body.question}{lang_reminder}"
            )
            answer = generate_answer(system, prompt)
        else:
            answer = "NOT_FOUND"
    except HTTPException:
        raise
    except AIUnavailable as error:
        raise HTTPException(status_code=503, detail=str(error))
    except Exception as error:
        print(f"Chat failed: {error!r}")
        raise HTTPException(
            status_code=502, detail="The AI service did not respond. Please try again in a moment."
        )

    supabase.table("usage_logs").insert({"user_id": user["id"], "action": "ai_chat"}).execute()
    used["ai_used"] += 1

    if not body.general_ai and answer.strip().upper().startswith("NOT_FOUND"):
        result = {"answer": NOT_FOUND_MESSAGE, "found": False, "sources": [], "general_ai": False}
    else:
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
                    doc_info = docs_by_id.get(m["document_id"], {})
                    label = page_label(m, doc_info.get("source_type", "pdf"))
                    if multiple_documents:
                        label = f"{titles.get(m['document_id'], 'Unknown')}, {label}"
                    labels.append(label)
            return f"[{'; '.join(labels)}]" if labels else ""

        text = re.sub(r"\[Sources?[^\]]*\]", replace_citation, answer)
        if not cited and not body.general_ai:
            cited = [1, 2, 3][: len(matches)]

        # Read real start timestamps from segment headers for cited YouTube pages
        video_page_starts: dict[tuple[str, int], int] = {}
        pages_by_video: dict[str, set[int]] = {}
        for n in cited:
            m = matches[n - 1]
            doc_info = docs_by_id.get(m["document_id"], {})
            if doc_info.get("source_type") == "youtube":
                pages_by_video.setdefault(m["document_id"], set()).add(m["page_start"])
        for doc_id, page_nums in pages_by_video.items():
            try:
                page_rows = (
                    supabase.table("document_pages")
                    .select("page_number,text")
                    .eq("document_id", doc_id)
                    .in_("page_number", list(page_nums))
                    .execute()
                    .data
                )
                for row in page_rows:
                    secs = parse_segment_start_seconds(row.get("text", ""))
                    if secs is not None:
                        video_page_starts[(doc_id, row["page_number"])] = secs
            except Exception:
                pass

        sources = []
        for n in cited:
            m = matches[n - 1]
            doc_info = docs_by_id.get(m["document_id"], {})
            source_type = doc_info.get("source_type") or "pdf"
            source_item = {
                "document_id": m["document_id"],
                "title": titles.get(m["document_id"], "Unknown"),
                "page_start": m["page_start"],
                "page_end": m["page_end"],
                "snippet": m["content"][:200],
                "source_type": source_type,
            }
            if source_type == "youtube":
                source_item["source_url"] = doc_info.get("source_url")
                source_item["start_seconds"] = video_page_starts.get(
                    (m["document_id"], m["page_start"]),
                    max(0, (m["page_start"] - 1) * 60),
                )
            sources.append(source_item)
        result = {"answer": text, "found": True, "sources": sources, "general_ai": body.general_ai}

    saved_style = "roman_urdu" if (body.language or "").lower() in ("roman_urdu", "urdu") else body.style
    conversation_id = save_exchange(user["id"], body.conversation_id, body.question, saved_style, result)
    return {**result, "conversation_id": conversation_id, **used}
