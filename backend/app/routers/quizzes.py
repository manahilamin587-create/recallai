import difflib
import json
import re
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from app.auth import get_current_user
from app.routers.chat import ai_usage
from app.routers.documents import get_plan, own_document
from app.services.ai import AIUnavailable, generate_json
from app.supabase_client import supabase

router = APIRouter(prefix="/api", tags=["quizzes"])

MAX_CONTEXT_CHARS = 60_000

QUIZ_SYSTEM = """You are RecallAI, a study assistant that writes practice quizzes.
Use ONLY the text provided. Never use outside knowledge.
Write __COUNT__ questions of __DIFFICULTY__ difficulty. Mix these types:
- mcq: multiple choice with exactly 4 options (make at least one scenario-based when the text allows)
- true_false: a statement that is clearly true or false according to the text
- fill_blank: a sentence with the missing key term written as ____
Return ONLY valid JSON in exactly this shape:
{"title": "short quiz title", "questions": [
  {"type": "mcq", "question": "...", "options": ["...", "...", "...", "..."], "answer_index": 0, "explanation": "...", "page": 12, "topic": "short topic"},
  {"type": "true_false", "question": "...", "answer": "True", "explanation": "...", "page": 12, "topic": "short topic"},
  {"type": "fill_blank", "question": "The ____ protocol ...", "answer": "...", "explanation": "...", "page": 12, "topic": "short topic"}
]}
Rules: "page" is the page number the question comes from, taken from the "Page N:" labels in the text.
"topic" is a label of 1 to 4 words. Explanations are one or two sentences. Do not repeat questions."""


class QuizRequest(BaseModel):
    num_questions: int = Field(default=5, ge=3, le=30)
    difficulty: str = "medium"
    page_from: Optional[int] = None
    page_to: Optional[int] = None
    time_limit_minutes: Optional[int] = Field(default=None, ge=5, le=180)


class AttemptRequest(BaseModel):
    answers: dict[str, str] = Field(default_factory=dict)
    duration_seconds: Optional[int] = Field(default=None, ge=0)


def parse_json(raw: str):
    text = re.sub(r"^```(?:json)?|```$", "", raw.strip(), flags=re.MULTILINE).strip()
    try:
        return json.loads(text)
    except ValueError:
        start, end = text.find("{"), text.rfind("}")
        if start == -1 or end <= start:
            raise
        return json.loads(text[start : end + 1])


def clean_questions(items, min_page: int, max_page: int) -> list[dict]:
    cleaned = []
    if not isinstance(items, list):
        return cleaned
    for item in items:
        if not isinstance(item, dict):
            continue
        qtype = item.get("type")
        question = str(item.get("question", "")).strip()
        if not question or qtype not in ("mcq", "true_false", "fill_blank"):
            continue
        page = item.get("page")
        page = page if isinstance(page, int) and min_page <= page <= max_page else None
        base = {
            "qtype": qtype,
            "question": question,
            "explanation": str(item.get("explanation", "")).strip(),
            "page": page,
            "topic": str(item.get("topic", "")).strip()[:80] or "General",
        }
        if qtype == "mcq":
            raw_options = item.get("options")
            options = (
                [str(o).strip() for o in raw_options if str(o).strip()]
                if isinstance(raw_options, list)
                else []
            )
            index = item.get("answer_index")
            if len(options) != 4 or not isinstance(index, int) or not 0 <= index <= 3:
                continue
            cleaned.append({**base, "options": options, "answer": options[index]})
        elif qtype == "true_false":
            answer = str(item.get("answer", "")).strip().capitalize()
            if answer not in ("True", "False"):
                continue
            cleaned.append({**base, "options": ["True", "False"], "answer": answer})
        else:
            answer = str(item.get("answer", "")).strip()
            if not answer:
                continue
            cleaned.append({**base, "options": [], "answer": answer})
    return cleaned


def normalize(text: str) -> str:
    return re.sub(r"\s+", " ", re.sub(r"[^\w\s]", "", text.lower())).strip()


def is_correct(qtype: str, given: str, correct: str) -> bool:
    if not given.strip():
        return False
    if qtype == "fill_blank":
        a, b = normalize(given), normalize(correct)
        return a == b or difflib.SequenceMatcher(None, a, b).ratio() >= 0.85
    return given.strip().lower() == correct.strip().lower()


def own_quiz(quiz_id: str, user_id: str) -> dict:
    try:
        result = (
            supabase.table("quizzes").select("*").eq("id", quiz_id).eq("user_id", user_id).execute()
        )
    except Exception:
        raise HTTPException(status_code=404, detail="Quiz not found.")
    if not result.data:
        raise HTTPException(status_code=404, detail="Quiz not found.")
    return result.data[0]


@router.post("/documents/{doc_id}/quizzes", status_code=201)
def create_quiz(doc_id: str, body: QuizRequest, user=Depends(get_current_user)):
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

    difficulty = body.difficulty if body.difficulty in ("easy", "medium", "hard") else "medium"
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
    parts, total, last_page = [], 0, page_from
    for page in pages:
        text = (page["text"] or "").strip()
        if not text:
            continue
        block = f"Page {page['page_number']}:\n{text}"
        if total + len(block) > MAX_CONTEXT_CHARS:
            break
        parts.append(block)
        total += len(block)
        last_page = page["page_number"]
    if not parts:
        raise HTTPException(status_code=400, detail="No text found in that page range.")

    system = QUIZ_SYSTEM.replace("__COUNT__", str(body.num_questions)).replace(
        "__DIFFICULTY__", difficulty
    )
    try:
        data = parse_json(generate_json(system, "Text:\n\n" + "\n\n".join(parts)))
        if isinstance(data, list):
            data = {"questions": data}
        questions = clean_questions(data.get("questions"), page_from, page_to)
    except HTTPException:
        raise
    except AIUnavailable as error:
        raise HTTPException(status_code=503, detail=str(error))
    except Exception as error:
        print(f"Quiz generation failed: {error!r}")
        raise HTTPException(
            status_code=502, detail="The AI returned an invalid quiz. Please try again."
        )
    if len(questions) < 3:
        raise HTTPException(
            status_code=502, detail="The AI returned too few valid questions. Please try again."
        )

    title = str(data.get("title") or f"{document['title']} quiz").strip()[:100]
    quiz_payload = {
        "user_id": user["id"],
        "document_id": doc_id,
        "title": title,
        "difficulty": difficulty,
        "num_questions": len(questions),
        "page_from": page_from,
        "page_to": last_page,
    }
    if body.time_limit_minutes is not None:
        quiz_payload["time_limit_minutes"] = body.time_limit_minutes

    quiz = supabase.table("quizzes").insert(quiz_payload).execute().data[0]
    rows = [
        {**q, "quiz_id": quiz["id"], "user_id": user["id"], "position": i}
        for i, q in enumerate(questions, start=1)
    ]
    try:
        supabase.table("quiz_questions").insert(rows).execute()
    except Exception as error:
        print(f"Could not save quiz questions: {error!r}")
        supabase.table("quizzes").delete().eq("id", quiz["id"]).execute()
        raise HTTPException(status_code=500, detail="Could not save the quiz.")
    supabase.table("usage_logs").insert({"user_id": user["id"], "action": "ai_quiz"}).execute()
    return {
        "id": quiz["id"],
        "title": title,
        "num_questions": len(questions),
        "time_limit_minutes": quiz.get("time_limit_minutes"),
        "ai_used": used["ai_used"] + 1,
        "ai_limit": used["ai_limit"],
    }


@router.get("/quizzes")
def list_quizzes(user=Depends(get_current_user)):
    try:
        quizzes = (
            supabase.table("quizzes")
            .select("id,title,difficulty,num_questions,time_limit_minutes,document_id,created_at")
            .eq("user_id", user["id"])
            .order("created_at", desc=True)
            .execute()
            .data
        )
    except Exception:
        quizzes = (
            supabase.table("quizzes")
            .select("id,title,difficulty,num_questions,document_id,created_at")
            .eq("user_id", user["id"])
            .order("created_at", desc=True)
            .execute()
            .data
        )
    titles = {
        d["id"]: d["title"]
        for d in supabase.table("documents").select("id,title").eq("user_id", user["id"]).execute().data
    }
    attempts = (
        supabase.table("quiz_attempts")
        .select("quiz_id,score,total")
        .eq("user_id", user["id"])
        .execute()
        .data
    )
    stats = {}
    for a in attempts:
        percent = round(100 * a["score"] / a["total"]) if a["total"] else 0
        entry = stats.setdefault(a["quiz_id"], {"attempts": 0, "best": 0})
        entry["attempts"] += 1
        entry["best"] = max(entry["best"], percent)
    for q in quizzes:
        q["document_title"] = titles.get(q["document_id"], "Deleted document")
        q["attempts"] = stats.get(q["id"], {}).get("attempts", 0)
        q["best_percent"] = stats.get(q["id"], {}).get("best") if q["attempts"] else None
    return {"quizzes": quizzes}


@router.get("/quizzes/{quiz_id}")
def get_quiz(quiz_id: str, user=Depends(get_current_user)):
    quiz = own_quiz(quiz_id, user["id"])
    doc_rows = (
        supabase.table("documents")
        .select("source_type,source_url")
        .eq("id", quiz["document_id"])
        .eq("user_id", user["id"])
        .execute()
        .data
        if quiz.get("document_id")
        else []
    )
    quiz["source_type"] = (doc_rows[0].get("source_type") or "pdf") if doc_rows else "pdf"
    quiz["source_url"] = doc_rows[0].get("source_url") if doc_rows else None
    questions = (
        supabase.table("quiz_questions")
        .select("id,position,qtype,question,options,page,topic")
        .eq("quiz_id", quiz_id)
        .order("position")
        .execute()
        .data
    )
    attempts = (
        supabase.table("quiz_attempts")
        .select("id,score,total,created_at")
        .eq("quiz_id", quiz_id)
        .eq("user_id", user["id"])
        .order("created_at", desc=True)
        .execute()
        .data
    )
    return {"quiz": quiz, "questions": questions, "attempts": attempts}


@router.post("/quizzes/{quiz_id}/attempts", status_code=201)
def submit_attempt(quiz_id: str, body: AttemptRequest, user=Depends(get_current_user)):
    quiz = own_quiz(quiz_id, user["id"])
    questions = (
        supabase.table("quiz_questions")
        .select("*")
        .eq("quiz_id", quiz_id)
        .order("position")
        .execute()
        .data
    )
    results, score = [], 0
    for q in questions:
        given = body.answers.get(str(q["id"]), "")
        correct = is_correct(q["qtype"], given, q["answer"])
        score += 1 if correct else 0
        results.append(
            {
                "question_id": q["id"],
                "type": q["qtype"],
                "question": q["question"],
                "options": q["options"],
                "your_answer": given,
                "correct_answer": q["answer"],
                "correct": correct,
                "explanation": q["explanation"],
                "page": q["page"],
                "topic": q["topic"],
            }
        )
    attempt_payload = {
        "quiz_id": quiz_id,
        "user_id": user["id"],
        "score": score,
        "total": len(questions),
        "answers": results,
    }
    if body.duration_seconds is not None:
        attempt_payload["duration_seconds"] = body.duration_seconds

    row = supabase.table("quiz_attempts").insert(attempt_payload).execute().data[0]

    topic_map = {}
    for r in results:
        t = r.get("topic") or "General"
        entry = topic_map.setdefault(t, {"topic": t, "correct": 0, "total": 0})
        entry["total"] += 1
        if r["correct"]:
            entry["correct"] += 1
    topic_breakdown = sorted(
        [
            {**v, "percent": round(100 * v["correct"] / v["total"]) if v["total"] else 0}
            for v in topic_map.values()
        ],
        key=lambda x: (x["percent"], -x["total"]),
    )

    doc_rows = (
        supabase.table("documents")
        .select("source_type,source_url")
        .eq("id", quiz["document_id"])
        .eq("user_id", user["id"])
        .execute()
        .data
        if quiz.get("document_id")
        else []
    )
    return {
        "id": row["id"],
        "score": score,
        "total": len(questions),
        "duration_seconds": body.duration_seconds,
        "time_limit_minutes": quiz.get("time_limit_minutes"),
        "topic_breakdown": topic_breakdown,
        "document_id": quiz["document_id"],
        "source_type": (doc_rows[0].get("source_type") or "pdf") if doc_rows else "pdf",
        "source_url": doc_rows[0].get("source_url") if doc_rows else None,
        "results": results,
    }


@router.delete("/quizzes/{quiz_id}")
def delete_quiz(quiz_id: str, user=Depends(get_current_user)):
    own_quiz(quiz_id, user["id"])
    supabase.table("quizzes").delete().eq("id", quiz_id).execute()
    return {"deleted": quiz_id}
