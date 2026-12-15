from datetime import datetime, timezone

import pytest

from app.services.spaced import format_interval, next_review, preview_intervals

NOW = datetime(2026, 12, 15, 10, 0, tzinfo=timezone.utc)


def test_again_resets_repetitions_and_schedules_10_minutes():
    res = next_review(2.5, 6.0, 3, "again", now=NOW)
    assert res["repetitions"] == 0
    assert res["ease"] == 2.3
    assert res["interval_days"] < 0.02
    assert res["due_at"] == "2026-12-15T10:10:00+00:00"


def test_ease_never_drops_below_floor():
    res = next_review(1.35, 2.0, 1, "again", now=NOW)
    assert res["ease"] == 1.3
    res2 = next_review(1.3, 2.0, 1, "hard", now=NOW)
    assert res2["ease"] == 1.3


def test_hard_keeps_minimum_one_day_and_lowers_ease():
    res = next_review(2.5, 0.0, 0, "hard", now=NOW)
    assert res["interval_days"] == 1.0
    assert res["ease"] == 2.35
    res2 = next_review(2.5, 5.0, 2, "hard", now=NOW)
    assert res2["interval_days"] == 6.0


def test_good_follows_1_then_3_then_interval_times_ease():
    r1 = next_review(2.5, 0.0, 0, "good", now=NOW)
    assert r1["interval_days"] == 1.0 and r1["repetitions"] == 1
    r2 = next_review(r1["ease"], r1["interval_days"], r1["repetitions"], "good", now=NOW)
    assert r2["interval_days"] == 3.0 and r2["repetitions"] == 2
    r3 = next_review(r2["ease"], r2["interval_days"], r2["repetitions"], "good", now=NOW)
    assert r3["interval_days"] == 7.5 and r3["repetitions"] == 3


def test_easy_multiplies_by_1_3_and_increases_ease():
    r1 = next_review(2.5, 0.0, 0, "easy", now=NOW)
    assert r1["interval_days"] == 1.3
    assert r1["ease"] == 2.65
    assert r1["repetitions"] == 1
    assert r1["due_at"][:10] > NOW.date().isoformat()


def test_invalid_rating_raises():
    with pytest.raises(ValueError):
        next_review(2.5, 1.0, 1, "perfect", now=NOW)


def test_preview_and_format_intervals():
    prev = preview_intervals(2.5, 0.0, 0)
    assert prev["again"] == "10 min"
    assert prev["good"] == "1 day"
    assert format_interval(45) == "1.5 mo"
