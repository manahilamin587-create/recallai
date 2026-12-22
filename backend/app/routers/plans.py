from datetime import datetime, timezone
import re
from typing import Literal
import uuid

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from app.auth import get_current_user
from app.config import ALLOW_DEMO_UPGRADE, PLAN_LIMITS
from app.routers.documents import get_plan
from app.supabase_client import supabase

router = APIRouter(prefix="/api", tags=["plans"])

PLAN_INFO = {
    "free": {"name": "Free", "price_usd": 0, "yearly_usd": 0, "tagline": "For trying RecallAI"},
    "premium": {
        "name": "Premium",
        "price_usd": 9,
        "yearly_usd": 79,
        "tagline": "For serious revision & unlimited sources",
    },
}

PROMO_CODES = {
    "STUDENT50": 0.50,
    "CAMPUS20": 0.20,
}


class PlanChange(BaseModel):
    plan: Literal["free", "premium"]


class CheckoutRequest(BaseModel):
    plan: Literal["free", "premium"] = "premium"
    billing_cycle: Literal["monthly", "yearly"] = "monthly"
    payment_method: Literal["card", "jazzcash", "easypaisa", "bank"] = "card"
    cardholder_name: str = Field(default="", max_length=80)
    card_last4: str = Field(default="", max_length=4)
    wallet_phone: str = Field(default="", max_length=24)
    bank_ref: str = Field(default="", max_length=40)
    promo_code: str = Field(default="", max_length=24)
    billing_email: str = Field(default="", max_length=120)


@router.get("/plans")
def list_plans(user=Depends(get_current_user)):
    current = get_plan(user["id"])
    plans = [{"id": pid, **PLAN_INFO[pid], **PLAN_LIMITS[pid]} for pid in ("free", "premium")]
    return {"current": current, "plans": plans, "demo_checkout": ALLOW_DEMO_UPGRADE}


@router.get("/plans/invoices")
def list_invoices(user=Depends(get_current_user)):
    rows = (
        supabase.table("usage_logs")
        .select("id,action,created_at")
        .eq("user_id", user["id"])
        .like("action", "plan_%")
        .order("created_at", desc=True)
        .limit(12)
        .execute()
        .data
    )
    invoices = []
    for r in rows:
        action = r.get("action") or ""
        plan_name = "Premium" if "premium" in action else "Free"
        is_yearly = "yearly" in action
        amount = 0 if plan_name == "Free" else (79 if is_yearly else 9)
        invoices.append(
            {
                "id": f"INV-{str(r.get('id'))[:8].upper()}",
                "plan": plan_name,
                "billing_cycle": "Yearly" if is_yearly else "Monthly",
                "amount_usd": amount,
                "status": "Paid" if amount > 0 else "Switched",
                "created_at": r.get("created_at"),
            }
        )
    return {"invoices": invoices}


@router.post("/plan")
def change_plan(body: PlanChange, user=Depends(get_current_user)):
    if not ALLOW_DEMO_UPGRADE:
        raise HTTPException(
            status_code=403,
            detail="Plan changes are handled by billing, which is not available in this demo.",
        )
    supabase.table("profiles").upsert({"id": user["id"], "plan": body.plan}).execute()
    supabase.table("usage_logs").insert({"user_id": user["id"], "action": f"plan_{body.plan}"}).execute()
    return {"plan": body.plan}


@router.post("/plans/checkout")
def checkout_subscription(body: CheckoutRequest, user=Depends(get_current_user)):
    if not ALLOW_DEMO_UPGRADE:
        raise HTTPException(
            status_code=403,
            detail="Checkout is handled by live billing in production.",
        )

    masked_account = "Free Tier"
    if body.plan == "premium":
        if body.payment_method == "card":
            if not body.cardholder_name.strip():
                raise HTTPException(status_code=400, detail="Please enter the cardholder name.")
            if not re.fullmatch(r"\d{4}", body.card_last4.strip()):
                raise HTTPException(status_code=400, detail="Please enter a valid card number.")
            masked_account = f"Card ending in {body.card_last4.strip()}"
        elif body.payment_method in ("jazzcash", "easypaisa"):
            digits = re.sub(r"\D", "", body.wallet_phone)
            if len(digits) < 10:
                raise HTTPException(status_code=400, detail="Please enter a valid mobile wallet number.")
            masked_account = f"{body.payment_method.title()} ••••{digits[-4:]}"
        elif body.payment_method == "bank":
            if len(body.bank_ref.strip()) < 4:
                raise HTTPException(status_code=400, detail="Please enter a valid bank transfer reference.")
            masked_account = f"IBFT Ref {body.bank_ref.strip()[:20]}"

    subtotal = (
        0
        if body.plan == "free"
        else (PLAN_INFO["premium"]["yearly_usd"] if body.billing_cycle == "yearly" else PLAN_INFO["premium"]["price_usd"])
    )
    promo = body.promo_code.strip().upper()
    discount_rate = PROMO_CODES.get(promo, 0.0) if subtotal > 0 else 0.0
    discount = round(subtotal * discount_rate, 2)
    total = round(max(0.0, subtotal - discount), 2)

    supabase.table("profiles").upsert({"id": user["id"], "plan": body.plan}).execute()
    action_tag = f"plan_{body.plan}_{body.billing_cycle}" if body.plan == "premium" else "plan_free"
    supabase.table("usage_logs").insert({"user_id": user["id"], "action": action_tag}).execute()

    invoice = {
        "invoice_id": f"INV-{datetime.now(timezone.utc).strftime('%Y%m')}-{uuid.uuid4().hex[:6].upper()}",
        "plan": PLAN_INFO[body.plan]["name"],
        "billing_cycle": body.billing_cycle,
        "payment_method": body.payment_method,
        "masked_account": masked_account,
        "billing_email": body.billing_email.strip() or user.get("email") or "",
        "promo_code": promo if discount > 0 else "",
        "subtotal_usd": subtotal,
        "discount_usd": discount,
        "total_usd": total,
        "status": "paid" if body.plan == "premium" else "switched",
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    return {"plan": body.plan, "invoice": invoice}
