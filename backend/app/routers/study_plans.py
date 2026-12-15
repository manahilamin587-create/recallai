from collections import defaultdict
from datetime import date, datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from app.auth import get_current_user
from app.services.planner import build_study_tasks
from app.supabase_client import supabase

router = APIRouter(prefix="/api", tags=["study-plans"])


class CreateStudyPlanRequest(BaseModel):
    title: str = Field(min_length=2, max_length=120)
    exam_date: str  # YYYY-MM-DD
    minutes_per_day: int = Field(default=60, ge=15, le=480)
    reminder_time: Optional[str] = Field(default="18:00", max_length=10)
    document_ids: Optional[list[str]] = None


class UpdateTaskRequest(BaseModel):
    done: bool


def _own_plan(plan_id: str, user_id: str) -> dict:
    try:
        res = (
            supabase.table("study_plans")
            .select("*")
            .eq("id", plan_id)
            .eq("user_id", user_id)
            .execute()
        )
    except Exception:
        raise HTTPException(status_code=404, detail="Study plan not found.")
    if not res.data:
        raise HTTPException(status_code=404, detail="Study plan not found.")
    return res.data[0]


def _own_task(task_id: str, user_id: str) -> dict:
    try:
        res = (
            supabase.table("study_tasks")
            .select("*")
            .eq("id", task_id)
            .eq("user_id", user_id)
            .execute()
        )
    except Exception:
        raise HTTPException(status_code=404, detail="Study task not found.")
    if not res.data:
        raise HTTPException(status_code=404, detail="Study task not found.")
    return res.data[0]


@router.post("/study-plans", status_code=201)
def create_study_plan(body: CreateStudyPlanRequest, user=Depends(get_current_user)):
    uid = user["id"]
    try:
        exam_dt = date.fromisoformat(body.exam_date.strip())
    except ValueError:
        raise HTTPException(status_code=400, detail="Please enter a valid exam date (YYYY-MM-DD).")

    today = date.today()
    days_ahead = (exam_dt - today).days
    if days_ahead < 1:
        raise HTTPException(status_code=400, detail="Exam date must be in the future.")
    if days_ahead > 120:
        raise HTTPException(status_code=400, detail="Exam date cannot be more than 120 days ahead.")

    selected_doc_ids = [d for d in (body.document_ids or []) if d]

    # Gather weak quiz topics (scoped to selected documents when provided)
    if selected_doc_ids:
        matching_quizzes = (
            supabase.table("quizzes")
            .select("id")
            .eq("user_id", uid)
            .in_("document_id", selected_doc_ids)
            .execute()
            .data
        )
        quiz_ids = [q["id"] for q in matching_quizzes]
        attempts = (
            supabase.table("quiz_attempts")
            .select("answers")
            .eq("user_id", uid)
            .in_("quiz_id", quiz_ids)
            .execute()
            .data
            if quiz_ids
            else []
        )
    else:
        attempts = (
            supabase.table("quiz_attempts")
            .select("answers")
            .eq("user_id", uid)
            .execute()
            .data
        )
    has_quiz_history = len(attempts) > 0
    topic_scores = defaultdict(lambda: {"correct": 0, "total": 0})
    for a in attempts:
        for r in a.get("answers") or []:
            t = (r.get("topic") or "").strip()
            if not t:
                continue
            topic_scores[t]["total"] += 1
            topic_scores[t]["correct"] += 1 if r.get("correct") else 0
    weak_topics = [
        {
            "topic": name,
            "percent": round(100 * v["correct"] / v["total"]),
            "total": v["total"],
        }
        for name, v in topic_scores.items()
        if v["total"] > 0 and round(100 * v["correct"] / v["total"]) < 90
    ]

    # Gather difficult flashcards by topic (scoped to selected documents when provided)
    if selected_doc_ids:
        matching_sets = (
            supabase.table("flashcard_sets")
            .select("id")
            .eq("user_id", uid)
            .in_("document_id", selected_doc_ids)
            .execute()
            .data
        )
        set_ids = [s["id"] for s in matching_sets]
        cards = (
            supabase.table("flashcards")
            .select("topic,difficult")
            .eq("user_id", uid)
            .eq("difficult", True)
            .in_("set_id", set_ids)
            .execute()
            .data
            if set_ids
            else []
        )
    else:
        cards = (
            supabase.table("flashcards")
            .select("topic,difficult")
            .eq("user_id", uid)
            .eq("difficult", True)
            .execute()
            .data
        )
    diff_counts = defaultdict(int)
    for c in cards:
        t = (c.get("topic") or "").strip()
        if t:
            diff_counts[t] += 1
    difficult_topics = [{"topic": name, "count": cnt} for name, cnt in diff_counts.items()]

    # Gather topics from selected documents + any past-paper analyses on those documents
    doc_query = supabase.table("documents").select("id,title").eq("user_id", uid).eq("status", "ready")
    if selected_doc_ids:
        doc_query = doc_query.in_("id", selected_doc_ids)
    docs = doc_query.execute().data

    doc_topics = []
    if docs:
        doc_ids = [d["id"] for d in docs]
        try:
            analyses = (
                supabase.table("paper_analyses")
                .select("document_id,content")
                .eq("user_id", uid)
                .in_("document_id", doc_ids)
                .order("created_at", desc=True)
                .execute()
                .data
            )
            for an in analyses:
                for t in ((an.get("content") or {}).get("stats") or {}).get("topics") or []:
                    if t.get("topic"):
                        doc_topics.append({"topic": t["topic"], "document_id": an["document_id"]})
        except Exception:
            pass
        for d in docs:
            doc_topics.append({"topic": d["title"], "document_id": d["id"]})

    planned_tasks = build_study_tasks(
        exam_date=exam_dt,
        minutes_per_day=body.minutes_per_day,
        weak_topics=weak_topics,
        difficult_topics=difficult_topics,
        doc_topics=doc_topics,
        has_quiz_history=has_quiz_history,
        today=today,
    )

    plan = (
        supabase.table("study_plans")
        .insert(
            {
                "user_id": uid,
                "title": body.title.strip(),
                "exam_date": exam_dt.isoformat(),
                "minutes_per_day": body.minutes_per_day,
                "reminder_time": (body.reminder_time or "18:00").strip()[:10],
            }
        )
        .execute()
        .data[0]
    )

    rows = [
        {**t, "plan_id": plan["id"], "user_id": uid, "done": False}
        for t in planned_tasks
    ]
    saved_tasks = []
    if rows:
        try:
            saved_tasks = supabase.table("study_tasks").insert(rows).execute().data
        except Exception as error:
            print(f"Could not save study tasks: {error!r}")
            supabase.table("study_plans").delete().eq("id", plan["id"]).execute()
            raise HTTPException(status_code=500, detail="Could not save the study plan tasks.")

    return {"plan": plan, "tasks": saved_tasks}


@router.get("/study-plans")
def list_study_plans(user=Depends(get_current_user)):
    uid = user["id"]
    plans = (
        supabase.table("study_plans")
        .select("*")
        .eq("user_id", uid)
        .order("exam_date")
        .execute()
        .data
    )
    tasks = (
        supabase.table("study_tasks")
        .select("id,plan_id,task_date,kind,topic,document_id,minutes,done")
        .eq("user_id", uid)
        .order("task_date")
        .execute()
        .data
    )
    counts = defaultdict(lambda: {"total": 0, "done": 0})
    today_str = date.today().isoformat()
    today_tasks = []
    plan_titles = {p["id"]: p["title"] for p in plans}

    for t in tasks:
        counts[t["plan_id"]]["total"] += 1
        if t["done"]:
            counts[t["plan_id"]]["done"] += 1
        if t["task_date"] == today_str:
            today_tasks.append({**t, "plan_title": plan_titles.get(t["plan_id"], "")})

    for p in plans:
        c = counts[p["id"]]
        p["total_tasks"] = c["total"]
        p["done_tasks"] = c["done"]
        p["days_remaining"] = (date.fromisoformat(p["exam_date"]) - date.today()).days

    return {"plans": plans, "today_tasks": today_tasks}


@router.get("/study-plans/{plan_id}")
def get_study_plan(plan_id: str, user=Depends(get_current_user)):
    plan = _own_plan(plan_id, user["id"])
    tasks = (
        supabase.table("study_tasks")
        .select("*")
        .eq("plan_id", plan_id)
        .eq("user_id", user["id"])
        .order("task_date")
        .execute()
        .data
    )
    plan["days_remaining"] = (date.fromisoformat(plan["exam_date"]) - date.today()).days
    return {"plan": plan, "tasks": tasks}


@router.patch("/study-tasks/{task_id}")
def update_study_task(task_id: str, body: UpdateTaskRequest, user=Depends(get_current_user)):
    _own_task(task_id, user["id"])
    changes = {
        "done": body.done,
        "done_at": datetime.now(timezone.utc).isoformat() if body.done else None,
    }
    updated = (
        supabase.table("study_tasks")
        .update(changes)
        .eq("id", task_id)
        .eq("user_id", user["id"])
        .execute()
        .data[0]
    )
    return updated


@router.delete("/study-plans/{plan_id}")
def delete_study_plan(plan_id: str, user=Depends(get_current_user)):
    _own_plan(plan_id, user["id"])
    supabase.table("study_plans").delete().eq("id", plan_id).eq("user_id", user["id"]).execute()
    return {"deleted": plan_id}
