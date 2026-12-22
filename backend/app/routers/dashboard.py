from collections import defaultdict
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends

from app.auth import get_current_user
from app.config import PLAN_LIMITS
from app.routers.chat import ai_usage
from app.routers.documents import get_plan
from app.supabase_client import supabase

router = APIRouter(prefix="/api", tags=["dashboard"])


@router.get("/dashboard")
def dashboard(user=Depends(get_current_user)):
    uid = user["id"]
    plan = get_plan(uid)
    usage = ai_usage(uid, plan)

    documents = (
        supabase.table("documents")
        .select("id,title,source_type,page_count,status,created_at")
        .eq("user_id", uid)
        .order("created_at", desc=True)
        .execute()
        .data
    )
    quizzes = supabase.table("quizzes").select("id,title").eq("user_id", uid).execute().data
    quiz_titles = {q["id"]: q["title"] for q in quizzes}
    attempts = (
        supabase.table("quiz_attempts")
        .select("quiz_id,score,total,answers,created_at")
        .eq("user_id", uid)
        .order("created_at")
        .execute()
        .data
    )
    try:
        cards = (
            supabase.table("flashcards")
            .select("id,set_id,front,topic,difficult,review_count,last_reviewed_at,due_at")
            .eq("user_id", uid)
            .execute()
            .data
        )
    except Exception:
        cards = (
            supabase.table("flashcards")
            .select("id,set_id,front,topic,difficult,review_count,last_reviewed_at")
            .eq("user_id", uid)
            .execute()
            .data
        )
    summaries = supabase.table("summaries").select("created_at").eq("user_id", uid).execute().data
    messages = (
        supabase.table("messages")
        .select("created_at")
        .eq("user_id", uid)
        .eq("role", "user")
        .execute()
        .data
    )

    # Quiz scores
    scored = [a for a in attempts if a["total"]]
    percents = [round(100 * a["score"] / a["total"]) for a in scored]
    average = round(sum(percents) / len(percents)) if percents else None
    trend = [
        {
            "date": a["created_at"][:10],
            "percent": round(100 * a["score"] / a["total"]),
            "quiz": quiz_titles.get(a["quiz_id"], "Deleted quiz"),
        }
        for a in scored[-10:]
    ]

    # Accuracy per topic, from every answered quiz question
    topics = defaultdict(lambda: {"correct": 0, "total": 0})
    for a in attempts:
        for r in a.get("answers") or []:
            topic = r.get("topic") or "General"
            topics[topic]["total"] += 1
            topics[topic]["correct"] += 1 if r.get("correct") else 0
    topic_stats = [
        {
            "topic": name,
            "correct": v["correct"],
            "total": v["total"],
            "percent": round(100 * v["correct"] / v["total"]),
        }
        for name, v in topics.items()
        if v["total"]
    ]
    topic_stats.sort(key=lambda t: (t["percent"], -t["total"]))
    weak = [t for t in topic_stats if t["percent"] < 100][:5]

    # Difficult & due flashcards
    difficult_cards = [c for c in cards if c["difficult"]]
    now_iso = datetime.now(timezone.utc).isoformat()
    due_today = sum(1 for c in cards if not c.get("due_at") or str(c.get("due_at")) <= now_iso)
    difficult_by_topic = defaultdict(int)
    for c in difficult_cards:
        difficult_by_topic[c["topic"]] += 1

    # What to revise next: weak quiz topics plus topics with difficult cards
    focus = {}
    for t in weak:
        focus[t["topic"]] = {"topic": t["topic"], "quiz_percent": t["percent"], "difficult_cards": 0}
    for name, n in difficult_by_topic.items():
        entry = focus.setdefault(name, {"topic": name, "quiz_percent": None, "difficult_cards": 0})
        entry["difficult_cards"] = n
    focus_list = sorted(
        focus.values(),
        key=lambda f: (f["quiz_percent"] if f["quiz_percent"] is not None else 100, -f["difficult_cards"]),
    )[:6]

    # Activity over the last 14 days
    today = datetime.now(timezone.utc).date()
    days = [(today - timedelta(days=i)).isoformat() for i in range(13, -1, -1)]
    activity = {d: 0 for d in days}

    def count(timestamp):
        if timestamp and timestamp[:10] in activity:
            activity[timestamp[:10]] += 1

    for a in attempts:
        count(a["created_at"])
    for s in summaries:
        count(s["created_at"])
    for m in messages:
        count(m["created_at"])
    for c in cards:
        count(c["last_reviewed_at"])

    # Compute active study streak (consecutive days ending today or yesterday)
    streak_days = 0
    for d in reversed(days):
        if activity[d] > 0:
            streak_days += 1
        elif d == today.isoformat():
            continue
        else:
            break

    # Today's study tasks & upcoming exams (graceful if migration 009 not run yet)
    today_tasks = []
    upcoming_exam = None
    upcoming_exams = []
    try:
        today_str = datetime.now(timezone.utc).date().isoformat()
        study_plans_rows = (
            supabase.table("study_plans")
            .select("id,title,exam_date,reminder_time")
            .eq("user_id", uid)
            .gte("exam_date", today_str)
            .order("exam_date")
            .execute()
            .data
        )
        upcoming_exams = [
            {
                **row,
                "days_remaining": (datetime.fromisoformat(row["exam_date"]).date() - today).days,
            }
            for row in study_plans_rows[:8]
        ]
        if upcoming_exams:
            upcoming_exam = upcoming_exams[0]
        plan_titles = {p["id"]: p["title"] for p in study_plans_rows}
        task_rows = (
            supabase.table("study_tasks")
            .select("id,plan_id,task_date,kind,topic,document_id,minutes,done")
            .eq("user_id", uid)
            .eq("task_date", today_str)
            .execute()
            .data
        )
        today_tasks = [{**t, "plan_title": plan_titles.get(t["plan_id"], "")} for t in task_rows]
    except Exception:
        pass

    return {
        "plan": plan,
        **usage,
        "streak_days": streak_days,
        "documents": {
            "count": len(documents),
            "limit": PLAN_LIMITS[plan]["max_documents"],
            "recent": [
                {
                    "id": d["id"],
                    "title": d.get("title") or "Untitled",
                    "source_type": d.get("source_type") or "pdf",
                    "page_count": d.get("page_count") or 0,
                    "status": d.get("status") or "ready",
                }
                for d in documents[:3]
            ],
        },
        "quizzes": {
            "count": len(quizzes),
            "attempts": len(attempts),
            "average_percent": average,
            "best_percent": max(percents) if percents else None,
            "trend": trend,
        },
        "topics": topic_stats[:8],
        "weak_topics": weak,
        "flashcards": {
            "total": len(cards),
            "difficult": len(difficult_cards),
            "due_today": due_today,
            "reviewed": sum(1 for c in cards if c["review_count"] > 0),
            "difficult_cards": [
                {"id": c["id"], "front": c["front"], "topic": c["topic"], "set_id": c["set_id"]}
                for c in difficult_cards[:6]
            ],
        },
        "focus": focus_list,
        "activity": [{"date": d, "count": activity[d]} for d in days],
        "today_tasks": today_tasks,
        "upcoming_exam": upcoming_exam,
        "upcoming_exams": upcoming_exams,
    }
