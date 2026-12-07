from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from app.auth import get_current_user
from app.config import ALLOW_DEMO_UPGRADE, PLAN_LIMITS
from app.routers.documents import get_plan
from app.supabase_client import supabase

router = APIRouter(prefix="/api", tags=["plans"])

PLAN_INFO = {
    "free": {"name": "Free", "price_usd": 0, "tagline": "For trying RecallAI"},
    "premium": {"name": "Premium", "price_usd": 9, "tagline": "For serious revision"},
}


class PlanChange(BaseModel):
    plan: Literal["free", "premium"]


@router.get("/plans")
def list_plans(user=Depends(get_current_user)):
    current = get_plan(user["id"])
    plans = [{"id": pid, **PLAN_INFO[pid], **PLAN_LIMITS[pid]} for pid in ("free", "premium")]
    return {"current": current, "plans": plans, "demo_checkout": ALLOW_DEMO_UPGRADE}


@router.post("/plan")
def change_plan(body: PlanChange, user=Depends(get_current_user)):
    # Demo stand-in for payment. A real system would change the plan only after a
    # payment provider confirms the payment.
    if not ALLOW_DEMO_UPGRADE:
        raise HTTPException(
            status_code=403,
            detail="Plan changes are handled by billing, which is not available in this demo.",
        )
    supabase.table("profiles").upsert({"id": user["id"], "plan": body.plan}).execute()
    supabase.table("usage_logs").insert({"user_id": user["id"], "action": f"plan_{body.plan}"}).execute()
    return {"plan": body.plan}
