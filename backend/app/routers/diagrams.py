import re
from typing import Literal, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from app.auth import get_current_user
from app.routers.chat import ai_usage, build_style_instruction
from app.routers.documents import get_plan, own_document
from app.routers.quizzes import parse_json
from app.security import require_owned_row
from app.services.ai import AIUnavailable, generate_json
from app.supabase_client import supabase

router = APIRouter(prefix="/api", tags=["diagrams"])

MAX_CONTEXT_CHARS = 45_000
MAX_CODE_CHARS = 8_000

ALLOWED_KINDS = ("mindmap", "flowchart", "erd", "class", "sequence")
ALLOWED_STARTS = (
    "mindmap",
    "flowchart",
    "graph",
    "erdiagram",
    "classdiagram",
    "sequencediagram",
)

KIND_GUIDANCE = {
    "mindmap": (
        "Write a Mermaid `mindmap` with ONE clear root node (the main topic) and 4 to 6 distinct sub-topic branches, "
        "each with 2 to 3 concise child leaves. Use 2-space indentation only. "
        "NEVER use parentheses (), brackets [], quotes, or colons inside mindmap node labels (keep labels clean short words). "
        "Example:\n"
        "mindmap\n"
        "  root((Divide and Conquer))\n"
        "    Core Idea\n"
        "      Split into subproblems\n"
        "      Solve recursively\n"
        "      Combine results\n"
        "    Key Algorithms\n"
        "      Merge Sort\n"
        "      Quick Sort"
    ),
    "flowchart": (
        "Write a Mermaid `flowchart TD` (or `flowchart LR`) with clear short node labels wrapped in double quotes like `A[\"Step 1: Split Array\"] --> B[\"Step 2: Sort Halves\"]`. "
        "Include 6 to 12 nodes showing clear decision branches or steps. Never leave unquoted parentheses or brackets inside labels."
    ),
    "erd": (
        "Write a Mermaid `erDiagram` showing the key entities, attributes, and cardinality relationships (`||--o{`, `}o--||`, etc.). "
        "Use simple alphanumeric entity and attribute names with no spaces inside attribute types."
    ),
    "class": (
        "Write a Mermaid `classDiagram` showing the main classes, key attributes/methods, and relationships (`<|--`, `*--`, `-->`). "
        "Keep syntax clean and standard."
    ),
    "sequence": (
        "Write a Mermaid `sequenceDiagram` showing the main participants and numbered step-by-step message arrows (`->>`, `-->>`). "
        "Keep message labels short and free of semicolons."
    ),
}

DIAGRAM_SYSTEM = """You are RecallAI, a visual learning designer who helps distracted students understand and remember complex topics effortlessly.
Create a crisp, valid Mermaid diagram AND interactive sub-topic branch cards with concrete examples, memory hooks, and quick attention-check questions.

Diagram syntax rules for __KIND__:
__KIND_GUIDANCE__

Return ONLY valid JSON in this exact shape:
{
  "title": "Short catchy visual title (max 80 chars)",
  "code": "valid Mermaid code starting with the required keyword, using \\n for newlines",
  "explanation": "Clear 2-4 sentence overview explaining how the pieces connect, with a relatable real-world analogy.",
  "branches": [
    {
      "name": "Sub-topic branch name (1 to 5 words)",
      "summary": "Clear 1-2 sentence takeaway",
      "example": "Short concrete example (e.g. an array, real-world scenario, or mini calculation)",
      "memory_hook": "Catchy 1-line memory trick or mnemonic so the student never forgets this branch",
      "check_question": "A punchy 1-line quick recall question to grab the student's attention",
      "check_answer": "Short clear answer (1-2 sentences)"
    }
  ]
}
Include 4 to 6 branches matching the main branches/parts of the diagram.
__STYLE__
Keep Mermaid node labels short and clean in English so Mermaid renders reliably without syntax errors."""


class DocDiagramRequest(BaseModel):
    kind: Literal["mindmap", "flowchart", "erd", "class", "sequence"] = "mindmap"
    topic: Optional[str] = Field(default=None, max_length=200)
    page_from: Optional[int] = None
    page_to: Optional[int] = None
    language: str = "english"
    use_general_ai: bool = True


class TopicDiagramRequest(BaseModel):
    topic: str = Field(min_length=2, max_length=200)
    kind: Literal["mindmap", "flowchart", "erd", "class", "sequence"] = "mindmap"
    language: str = "english"


def clean_mermaid_code(raw: str, kind: str) -> Optional[str]:
    if not raw or not isinstance(raw, str):
        return None
    text = raw.strip()
    # Strip markdown code fences if present
    text = re.sub(r"^```(?:mermaid)?\s*", "", text, flags=re.IGNORECASE)
    text = re.sub(r"\s*```$", "", text).strip()
    text = text.replace("\r\n", "\n").replace("\t", "  ")
    if not text or len(text) > MAX_CODE_CHARS:
        return None

    first_line = text.splitlines()[0].strip().lower()
    if not any(first_line.startswith(kw) for kw in ALLOWED_STARTS):
        return None

    # Clean common mindmap syntax issues (colons/semicolons/unbalanced quotes on non-root lines)
    if first_line.startswith("mindmap"):
        cleaned_lines = []
        for idx, line in enumerate(text.splitlines()):
            if not line.strip():
                continue
            if idx <= 1:
                cleaned_lines.append(line.rstrip())
            else:
                indent = len(line) - len(line.lstrip(" "))
                label = line.strip()
                label = label.replace('"', "").replace(";", " -").replace(":", " -")
                # Avoid raw parens/brackets inside mindmap leaves which Mermaid parses as shapes
                label = re.sub(r"[()\[\]{}]", "", label).strip()
                if label:
                    cleaned_lines.append((" " * max(2, indent)) + label)
        text = "\n".join(cleaned_lines)

    return text


def clean_branches(raw_branches) -> list[dict]:
    cleaned = []
    if not isinstance(raw_branches, list):
        return cleaned
    for item in raw_branches[:8]:
        if not isinstance(item, dict):
            continue
        name = str(item.get("name") or "").strip()[:80]
        summary = str(item.get("summary") or "").strip()[:400]
        if not name or not summary:
            continue
        cleaned.append(
            {
                "name": name,
                "summary": summary,
                "example": str(item.get("example") or "").strip()[:400],
                "memory_hook": str(item.get("memory_hook") or "").strip()[:240],
                "check_question": str(item.get("check_question") or "").strip()[:240],
                "check_answer": str(item.get("check_answer") or "").strip()[:360],
            }
        )
    return cleaned


def _check_ai_limit(user_id: str) -> dict:
    plan = get_plan(user_id)
    used = ai_usage(user_id, plan)
    if used["ai_used"] >= used["ai_limit"]:
        raise HTTPException(
            status_code=403,
            detail=f"The {plan} plan allows {used['ai_limit']} AI requests a month. Upgrade to do more.",
        )
    return used


def _generate_and_validate(kind: str, language: str, prompt: str, fallback_title: str) -> dict:
    style_instruction, is_roman_urdu = build_style_instruction("example", language)
    if is_roman_urdu:
        style_note = (
            f"Write the 'explanation', branch 'summary', 'example', 'memory_hook', 'check_question', and 'check_answer' "
            f"in Roman Urdu (Urdu written in English letters, keeping technical terms in English). {style_instruction}"
        )
    else:
        style_note = "Keep explanations vivid, student-friendly, and concrete with memorable examples."

    system = (
        DIAGRAM_SYSTEM.replace("__KIND__", kind)
        .replace("__KIND_GUIDANCE__", KIND_GUIDANCE[kind])
        .replace("__STYLE__", style_note)
    )
    try:
        data = parse_json(generate_json(system, prompt))
    except HTTPException:
        raise
    except AIUnavailable as error:
        raise HTTPException(status_code=503, detail=str(error))
    except Exception as error:
        print(f"Diagram generation failed: {error!r}")
        raise HTTPException(
            status_code=502,
            detail="The AI could not build a valid diagram this time. Please try again.",
        )

    if not isinstance(data, dict):
        raise HTTPException(status_code=502, detail="The AI returned an invalid diagram response.")

    code = clean_mermaid_code(data.get("code", ""), kind)
    if not code:
        raise HTTPException(
            status_code=502,
            detail="The AI generated invalid diagram syntax. Please click Regenerate to try again.",
        )

    title = str(data.get("title") or fallback_title).strip()[:120] or fallback_title
    explanation = str(data.get("explanation") or "").strip()[:2000]
    branches = clean_branches(data.get("branches"))
    return {
        "title": title,
        "code": code,
        "explanation": explanation,
        "branches": branches,
    }


@router.post("/documents/{doc_id}/diagrams", status_code=201)
def create_document_diagram(
    doc_id: str, body: DocDiagramRequest, user=Depends(get_current_user)
):
    document = own_document(doc_id, user["id"])
    used = _check_ai_limit(user["id"])

    max_page = max(1, document.get("page_count") or 1)
    page_from = max(1, body.page_from or 1)
    page_to = min(max_page, body.page_to or max_page)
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
    for p in pages:
        text = (p["text"] or "").strip()
        if not text:
            continue
        block = f"Page {p['page_number']}:\n{text}"
        if total + len(block) > MAX_CONTEXT_CHARS:
            break
        parts.append(block)
        total += len(block)

    if not parts and not body.use_general_ai:
        raise HTTPException(status_code=400, detail="No text found in that page range.")

    topic_line = f"Focus specifically on the topic: {body.topic.strip()}\n" if body.topic and body.topic.strip() else ""
    general_note = (
        "You may enrich sub-topics with general subject knowledge and concrete examples so the student gets a complete visual mental model."
        if body.use_general_ai
        else "Base the diagram strictly on the provided material."
    )
    prompt = (
        f"Document: {document['title']}\n"
        f"{topic_line}"
        f"Diagram kind: {body.kind}\n"
        f"{general_note}\n\n"
        + ("Material:\n\n" + "\n\n".join(parts) if parts else "")
    )
    fallback_title = (body.topic or document["title"]).strip()[:100]
    built = _generate_and_validate(body.kind, body.language, prompt, fallback_title)

    row = (
        supabase.table("diagrams")
        .insert(
            {
                "user_id": user["id"],
                "document_id": doc_id,
                "kind": body.kind,
                "title": built["title"],
                "code": built["code"],
                "explanation": built["explanation"],
                "branches": built["branches"],
                "page_from": page_from,
                "page_to": page_to,
            }
        )
        .execute()
        .data[0]
    )
    supabase.table("usage_logs").insert({"user_id": user["id"], "action": "ai_diagram"}).execute()
    return {
        "diagram": {**row, "document_title": document["title"]},
        "ai_used": used["ai_used"] + 1,
        "ai_limit": used["ai_limit"],
    }


@router.post("/diagrams/from-topic", status_code=201)
def create_topic_diagram(body: TopicDiagramRequest, user=Depends(get_current_user)):
    used = _check_ai_limit(user["id"])
    topic = body.topic.strip()
    prompt = (
        f"Create a visual {body.kind} diagram breaking down the big study topic: '{topic}'.\n"
        "Use general subject knowledge to organize the topic into memorable sub-topic branches with concrete examples, memory hooks, and quick attention-check questions."
    )
    built = _generate_and_validate(body.kind, body.language, prompt, topic[:100])

    row = (
        supabase.table("diagrams")
        .insert(
            {
                "user_id": user["id"],
                "document_id": None,
                "kind": body.kind,
                "title": built["title"],
                "code": built["code"],
                "explanation": built["explanation"],
                "branches": built["branches"],
                "page_from": None,
                "page_to": None,
            }
        )
        .execute()
        .data[0]
    )
    supabase.table("usage_logs").insert({"user_id": user["id"], "action": "ai_diagram"}).execute()
    return {
        "diagram": {**row, "document_title": None},
        "ai_used": used["ai_used"] + 1,
        "ai_limit": used["ai_limit"],
    }


STORYBOARD_SYSTEM = """You are RecallAI, an animated educational video director (like 3Blue1Brown / Khan Academy for university exam prep).
Create a clear, engaging 5-to-6 scene animated mini-video walkthrough that teaches the topic visually step by step (like solving an exam problem on an animated whiteboard OR animating how a data structure/algorithm actually works!).

Choose the BEST `visual_type` for each scene:
1. "formula_steps": For math, Master Theorem, recurrences, complexity proofs.
   visual_data: {"steps": [{"label": "Step 1", "expr": "T(n) = 2T(n/2) + n", "note": "a=2, b=2, f(n)=n", "highlight": true}]}
2. "array_bars": For sorting, searching, DP tables, array algorithms.
   visual_data: {"values": [38, 27, 43, 3, 9], "active_indices": [0, 1], "sorted_indices": [], "status": "Compare 38 and 27"}
3. "stack_queue": For Stack (LIFO) or Queue (FIFO) operations.
   visual_data: {"structure": "stack", "items": ["10", "25", "40"], "highlight_index": 2, "operation": "PUSH(40) -> TOP"}
4. "linked_list": For Linked Lists, pointers, traversals.
   visual_data: {"nodes": ["12", "24", "36", "48"], "active_index": 1, "pointer_label": "curr -> next"}
5. "concept_flow": For general concepts, OS/DB/Network flows, trees, comparisons.
   visual_data: {"boxes": [{"title": "Divide", "detail": "Split n into two n/2 halves", "active": true}, {"title": "Conquer", "detail": "Solve subproblems recursively", "active": false}]}

Return ONLY valid JSON in this exact shape:
{
  "title": "Short engaging video title",
  "subtitle": "1-line exam goal (e.g. Solve T(n) = 2T(n/2) + n using Master Theorem)",
  "scenes": [
    {
      "step": 1,
      "heading": "Short scene heading",
      "visual_type": "formula_steps|array_bars|stack_queue|linked_list|concept_flow",
      "visual_data": { ... },
      "narration": "Conversational 2-3 sentence teacher voiceover explaining this exact step clearly.",
      "caption": "Punchy 1-line subtitle takeaway for the bottom of the video screen.",
      "duration_sec": 7
    }
  ]
}
Make the progression genuinely visual and concrete (always use real numbers/values, e.g. a real recurrence or real array/stack values, never vague placeholders).
__STYLE__"""


class StoryboardRequest(BaseModel):
    topic: str = Field(min_length=2, max_length=220)
    language: str = "english"
    document_id: Optional[str] = None


def clean_storyboard_scenes(raw_scenes) -> list[dict]:
    allowed = ("formula_steps", "array_bars", "stack_queue", "linked_list", "concept_flow")
    cleaned = []
    if not isinstance(raw_scenes, list):
        return cleaned
    for idx, item in enumerate(raw_scenes[:8], start=1):
        if not isinstance(item, dict):
            continue
        heading = str(item.get("heading") or f"Step {idx}").strip()[:100]
        vtype = str(item.get("visual_type") or "concept_flow").strip().lower()
        if vtype not in allowed:
            vtype = "concept_flow"
        vdata = item.get("visual_data") if isinstance(item.get("visual_data"), dict) else {}
        narration = str(item.get("narration") or "").strip()[:700]
        caption = str(item.get("caption") or heading).strip()[:200]
        raw_dur = item.get("duration_sec")
        dur = int(raw_dur) if isinstance(raw_dur, (int, float)) and 3 <= raw_dur <= 18 else 7
        cleaned.append(
            {
                "step": idx,
                "heading": heading,
                "visual_type": vtype,
                "visual_data": vdata,
                "narration": narration,
                "caption": caption,
                "duration_sec": dur,
            }
        )
    return cleaned


@router.post("/diagrams/storyboard", status_code=201)
def create_storyboard(body: StoryboardRequest, user=Depends(get_current_user)):
    used = _check_ai_limit(user["id"])
    topic = body.topic.strip()
    doc_context = ""
    if body.document_id:
        try:
            doc = own_document(body.document_id, user["id"])
            doc_context = f"\nRelated study document: {doc['title']}"
        except HTTPException:
            pass

    style_instruction, is_roman_urdu = build_style_instruction("example", body.language)
    if is_roman_urdu:
        style_note = (
            f"Write 'narration' and 'caption' in natural conversational Roman Urdu "
            f"(Urdu written in English letters, keeping formulas and technical terms in English). {style_instruction}"
        )
    else:
        style_note = "Keep narration friendly, crisp, and clear like a great exam tutor."

    system = STORYBOARD_SYSTEM.replace("__STYLE__", style_note)
    prompt = (
        f"Create a 5-to-6 scene animated mini-video walkthrough explaining: '{topic}'.{doc_context}\n"
        "Show a concrete worked example or live step-by-step data-structure/algorithm execution so the student understands visually without reading walls of text."
    )
    try:
        data = parse_json(generate_json(system, prompt))
    except HTTPException:
        raise
    except AIUnavailable as error:
        raise HTTPException(status_code=503, detail=str(error))
    except Exception as error:
        print(f"Storyboard generation failed: {error!r}")
        raise HTTPException(
            status_code=502,
            detail="Could not generate the animated mini-video right now. Please try again.",
        )

    scenes = clean_storyboard_scenes(data.get("scenes") if isinstance(data, dict) else None)
    if not scenes:
        raise HTTPException(
            status_code=502,
            detail="The AI returned an empty storyboard. Please try again.",
        )

    storyboard = {
        "title": str(data.get("title") or topic).strip()[:120],
        "subtitle": str(data.get("subtitle") or "").strip()[:200],
        "language": "roman_urdu" if is_roman_urdu else "english",
        "scenes": scenes,
    }
    supabase.table("usage_logs").insert({"user_id": user["id"], "action": "ai_diagram"}).execute()
    return {
        "storyboard": storyboard,
        "ai_used": used["ai_used"] + 1,
        "ai_limit": used["ai_limit"],
    }


@router.get("/documents/{doc_id}/diagrams")
def list_document_diagrams(doc_id: str, user=Depends(get_current_user)):
    document = own_document(doc_id, user["id"])
    rows = (
        supabase.table("diagrams")
        .select("*")
        .eq("document_id", doc_id)
        .eq("user_id", user["id"])
        .order("created_at", desc=True)
        .execute()
        .data
    )
    for r in rows:
        r["document_title"] = document["title"]
    return {"diagrams": rows}


@router.get("/diagrams")
def list_all_diagrams(user=Depends(get_current_user)):
    rows = (
        supabase.table("diagrams")
        .select("*")
        .eq("user_id", user["id"])
        .order("created_at", desc=True)
        .limit(40)
        .execute()
        .data
    )
    titles = {
        d["id"]: d["title"]
        for d in supabase.table("documents").select("id,title").eq("user_id", user["id"]).execute().data
    }
    for r in rows:
        r["document_title"] = titles.get(r["document_id"]) if r.get("document_id") else None
    return {"diagrams": rows}


@router.delete("/diagrams/{diagram_id}")
def delete_diagram(diagram_id: str, user=Depends(get_current_user)):
    row = require_owned_row("diagrams", diagram_id, user["id"], "Diagram")
    supabase.table("diagrams").delete().eq("id", row["id"]).eq("user_id", user["id"]).execute()
    return {"deleted": row["id"]}
