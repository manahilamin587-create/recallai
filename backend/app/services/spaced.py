from datetime import datetime, timedelta, timezone
from typing import Optional

VALID_RATINGS = ("again", "hard", "good", "easy")
MIN_EASE = 1.3
TEN_MINUTES_DAYS = round(10.0 / 1440.0, 6)


def next_review(
    ease: float,
    interval_days: float,
    repetitions: int,
    rating: str,
    now: Optional[datetime] = None,
) -> dict:
    """SM-2 style spaced repetition schedule update."""
    rating_key = (rating or "").strip().lower()
    if rating_key not in VALID_RATINGS:
        raise ValueError(f"Unsupported rating: {rating!r}")

    cur_ease = max(MIN_EASE, float(ease if ease is not None else 2.5))
    cur_interval = max(0.0, float(interval_days if interval_days is not None else 0.0))
    cur_reps = max(0, int(repetitions if repetitions is not None else 0))
    ref_time = now if now is not None else datetime.now(timezone.utc)

    if rating_key == "again":
        new_reps = 0
        new_interval = TEN_MINUTES_DAYS
        new_ease = round(max(MIN_EASE, cur_ease - 0.2), 2)
        due_at = ref_time + timedelta(minutes=10)
    elif rating_key == "hard":
        new_reps = max(1, cur_reps)
        new_interval = round(max(1.0, cur_interval * 1.2), 2)
        new_ease = round(max(MIN_EASE, cur_ease - 0.15), 2)
        due_at = ref_time + timedelta(days=new_interval)
    elif rating_key == "good":
        if cur_reps == 0:
            new_interval = 1.0
        elif cur_reps == 1:
            new_interval = 3.0
        else:
            new_interval = round(max(1.0, cur_interval * cur_ease), 2)
        new_reps = cur_reps + 1
        new_ease = round(cur_ease, 2)
        due_at = ref_time + timedelta(days=new_interval)
    else:  # easy
        if cur_reps == 0:
            base = 1.0
        elif cur_reps == 1:
            base = 3.0
        else:
            base = max(1.0, cur_interval * cur_ease)
        new_interval = round(base * 1.3, 2)
        new_reps = cur_reps + 1
        new_ease = round(cur_ease + 0.15, 2)
        due_at = ref_time + timedelta(days=new_interval)

    return {
        "ease": new_ease,
        "interval_days": new_interval,
        "repetitions": new_reps,
        "due_at": due_at.isoformat(),
    }


def format_interval(interval_days: float) -> str:
    if interval_days < 0.04:
        mins = max(1, round(interval_days * 1440))
        return f"{mins} min"
    if interval_days < 1:
        hours = max(1, round(interval_days * 24))
        return f"{hours} hr"
    if interval_days < 30:
        rounded = int(round(interval_days)) if abs(interval_days - round(interval_days)) < 0.15 else round(interval_days, 1)
        return f"{rounded} {'day' if rounded == 1 else 'days'}"
    months = round(interval_days / 30.0, 1)
    return f"{months} mo"


def preview_intervals(ease: float, interval_days: float, repetitions: int) -> dict[str, str]:
    return {
        r: format_interval(next_review(ease, interval_days, repetitions, r)["interval_days"])
        for r in VALID_RATINGS
    }
