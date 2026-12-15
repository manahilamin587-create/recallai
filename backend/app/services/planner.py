from datetime import date, timedelta
from typing import Optional


def build_study_tasks(
    exam_date: date,
    minutes_per_day: int,
    weak_topics: list[dict],
    difficult_topics: list[dict],
    doc_topics: list[dict],
    has_quiz_history: bool,
    today: Optional[date] = None,
) -> list[dict]:
    """Rule-based revision schedule generator (zero AI requests)."""
    ref_today = today or date.today()
    days_until_exam = (exam_date - ref_today).days
    if days_until_exam < 1:
        raise ValueError("Exam date must be in the future.")
    if days_until_exam > 120:
        raise ValueError("Exam date cannot be more than 120 days ahead.")

    # Build ordered study days: tomorrow up to day before exam (or today if exam is tomorrow)
    if days_until_exam == 1:
        study_days = [ref_today]
    else:
        study_days = [ref_today + timedelta(days=offset) for offset in range(1, days_until_exam)]

    # Prioritize topics: weakest quiz accuracy -> most difficult flashcards -> document / past-paper topics
    ordered_topics: list[dict] = []
    seen: set[str] = set()

    def add_topic(name: str, document_id: Optional[str] = None, reason: str = ""):
        clean = (name or "").strip()
        if not clean:
            return
        key = clean.lower()
        if key in seen:
            return
        seen.add(key)
        ordered_topics.append({"topic": clean[:100], "document_id": document_id, "reason": reason})

    for item in sorted(weak_topics, key=lambda x: (x.get("percent", 100), -x.get("total", 0))):
        add_topic(item.get("topic", ""), item.get("document_id"), "weak quiz topic")
    for item in sorted(difficult_topics, key=lambda x: -x.get("count", 0)):
        add_topic(item.get("topic", ""), item.get("document_id"), "difficult flashcards")
    for item in doc_topics:
        add_topic(item.get("topic", ""), item.get("document_id"), "study material")

    if not ordered_topics:
        ordered_topics = [{"topic": "Core Concepts Review", "document_id": None, "reason": "general"}]

    budget = max(15, min(480, int(minutes_per_day)))
    tasks: list[dict] = []
    topic_idx = 0
    total_days = len(study_days)

    for day_num, day_date in enumerate(study_days):
        remaining = budget
        date_str = day_date.isoformat()
        days_left = (exam_date - day_date).days

        # Last day before exam (when >= 2 days): light review & rest
        if total_days >= 2 and day_num == total_days - 1:
            fc_mins = min(15, remaining)
            if fc_mins >= 10:
                tasks.append(
                    {
                        "task_date": date_str,
                        "kind": "flashcards",
                        "topic": "Quick review of due flashcards",
                        "document_id": None,
                        "minutes": fc_mins,
                    }
                )
                remaining -= fc_mins
            rest_mins = max(15, min(30, remaining or 20))
            tasks.append(
                {
                    "task_date": date_str,
                    "kind": "rest",
                    "topic": "Light recap, formula sheet & good sleep before exam",
                    "document_id": None,
                    "minutes": rest_mins,
                }
            )
            continue

        # 2 days before exam (when >= 4 study days): timed mock exam
        if total_days >= 4 and days_left == 2:
            mock_mins = min(max(30, int(budget * 0.65)), remaining)
            tasks.append(
                {
                    "task_date": date_str,
                    "kind": "mock_exam",
                    "topic": "Full timed mock exam & mistake review",
                    "document_id": ordered_topics[0].get("document_id"),
                    "minutes": mock_mins,
                }
            )
            remaining -= mock_mins
            if remaining >= 15:
                tasks.append(
                    {
                        "task_date": date_str,
                        "kind": "flashcards",
                        "topic": "Due flashcards review",
                        "document_id": None,
                        "minutes": min(20, remaining),
                    }
                )
            continue

        # Day 1 with no quiz history yet -> diagnostic quiz
        if day_num == 0 and not has_quiz_history:
            diag_mins = min(25, remaining)
            tasks.append(
                {
                    "task_date": date_str,
                    "kind": "quiz",
                    "topic": "Diagnostic quiz to identify weak topics",
                    "document_id": ordered_topics[0].get("document_id"),
                    "minutes": diag_mins,
                }
            )
            remaining -= diag_mins

        # Daily spaced-repetition flashcards review
        fc_mins = min(15 if budget <= 45 else 20, remaining)
        if fc_mins >= 10:
            tasks.append(
                {
                    "task_date": date_str,
                    "kind": "flashcards",
                    "topic": "Due flashcards review",
                    "document_id": None,
                    "minutes": fc_mins,
                }
            )
            remaining -= fc_mins

        # Practice quiz every 2-3 days
        if day_num > 0 and day_num % 3 == 2 and remaining >= 20:
            q_topic = ordered_topics[topic_idx % len(ordered_topics)]
            quiz_mins = min(25, remaining)
            tasks.append(
                {
                    "task_date": date_str,
                    "kind": "quiz",
                    "topic": f"Practice quiz: {q_topic['topic']}",
                    "document_id": q_topic.get("document_id"),
                    "minutes": quiz_mins,
                }
            )
            remaining -= quiz_mins

        # Fill remaining study time with prioritized topic reviews (weakest first)
        while remaining >= 15:
            t_item = ordered_topics[topic_idx % len(ordered_topics)]
            topic_idx += 1
            block_mins = min(35, remaining)
            if remaining - block_mins < 15:
                block_mins = remaining
            tasks.append(
                {
                    "task_date": date_str,
                    "kind": "topic_review",
                    "topic": t_item["topic"],
                    "document_id": t_item.get("document_id"),
                    "minutes": block_mins,
                }
            )
            remaining -= block_mins
            if len([x for x in tasks if x["task_date"] == date_str]) >= 5:
                break

    return tasks
