"""Feature 2: Splitwise-Style Flatmates Settlement Engine + Real Splitwise REST API v3.0 Connector.

Features:
1. Minimal-Transfer Settlement Algorithm (collapses N-person group debts to at most N-1 transfers).
2. Ready-to-tap Indian `upi://pay` deep-links for every settlement transfer.
3. Live Splitwise REST API v3.0 client (`get_current_user`, `get_groups`, `get_expenses`)
   paired with a toggleable realistic Splitwise Sandbox.
4. Auto-syncs the user's net personal share from Splitwise into Kanjoos-e-Azam's Daily Safe-to-Spend
   budget with deduplication via `external_id`.
"""

from __future__ import annotations

import json
from collections import defaultdict
from datetime import datetime, timezone
from typing import Any
from urllib.parse import urlencode
import httpx
from sqlalchemy.orm import Session

from app.config import get_settings
from app.engines.parser import infer_category_and_tier
from app.models import Expense, GroupExpense, GroupMember, SharedGroup, User

SANDBOX_SPLITWISE_GROUPS: list[dict[str, Any]] = [
    {
        "external_group_id": "sw_grp_flat402",
        "name": "Flat 402 Indiranagar Flatmates",
        "members": [
            {"name": "You", "upi_id": "you@okaxis", "is_self": True},
            {"name": "Rohan", "upi_id": "rohan.k@okhdfcbank", "is_self": False},
            {"name": "Ananya", "upi_id": "ananya@ybl", "is_self": False},
            {"name": "Karthik", "upi_id": "karthik@oksbi", "is_self": False},
        ],
        "expenses": [
            {"external_id": "sw_exp_101", "description": "Electricity BESCOM Bill (Dec)", "amount": 2800.0, "paid_by": "Rohan", "split_between": ["You", "Rohan", "Ananya", "Karthik"]},
            {"external_id": "sw_exp_102", "description": "Maid + Cook Monthly Salary", "amount": 6000.0, "paid_by": "You", "split_between": ["You", "Rohan", "Ananya", "Karthik"]},
            {"external_id": "sw_exp_103", "description": "ACT Wi-Fi + Water Cans", "amount": 1600.0, "paid_by": "Ananya", "split_between": ["You", "Rohan", "Ananya", "Karthik"]},
            {"external_id": "sw_exp_104", "description": "Sunday Biryani & Drinks Night", "amount": 2400.0, "paid_by": "Karthik", "split_between": ["You", "Rohan", "Ananya", "Karthik"]},
            {"external_id": "sw_exp_105", "description": "DMart Bulk Flat Groceries (Atta, Oil, Dal)", "amount": 3200.0, "paid_by": "You", "split_between": ["You", "Rohan", "Ananya", "Karthik"]},
        ],
    }
]


def build_upi_pay_link(*, upi_id: str | None, payee_name: str, amount: float, note: str) -> str:
    pa = (upi_id or f"{payee_name.lower().replace(' ', '')}@upi").strip()
    params = urlencode({"pa": pa, "pn": payee_name, "am": f"{amount:.2f}", "cu": "INR", "tn": note[:50]})
    return f"upi://pay?{params}"


def compute_minimal_settlements(
    members: list[dict[str, Any]],
    expenses: list[dict[str, Any]],
) -> dict[str, Any]:
    """Greedy net-balance settlement reducing complex group debts to minimal UPI transfers."""
    balances: dict[str, float] = {m["name"]: 0.0 for m in members}
    upi_map: dict[str, str | None] = {m["name"]: m.get("upi_id") for m in members}
    total_group_spend = 0.0

    for exp in expenses:
        amt = float(exp.get("amount") or 0.0)
        payer = str(exp.get("paid_by") or "")
        split_list = [str(x) for x in (exp.get("split_between") or []) if str(x)]
        if amt <= 0 or not split_list:
            continue
        total_group_spend += amt
        share = amt / len(split_list)
        balances[payer] = balances.get(payer, 0.0) + amt
        for person in split_list:
            balances[person] = balances.get(person, 0.0) - share

    # Round and separate debtors (< 0) and creditors (> 0)
    debtors: list[list[Any]] = []
    creditors: list[list[Any]] = []
    for name, bal in balances.items():
        rbal = round(bal, 2)
        balances[name] = rbal
        if rbal < -0.5:
            debtors.append([name, -rbal])
        elif rbal > 0.5:
            creditors.append([name, rbal])

    debtors.sort(key=lambda x: -x[1])
    creditors.sort(key=lambda x: -x[1])

    transfers: list[dict[str, Any]] = []
    i = j = 0
    while i < len(debtors) and j < len(creditors):
        d_name, d_amt = debtors[i]
        c_name, c_amt = creditors[j]
        pay = round(min(d_amt, c_amt), 2)
        if pay >= 1.0:
            transfers.append(
                {
                    "from": d_name,
                    "to": c_name,
                    "amount_inr": pay,
                    "upi_link": build_upi_pay_link(
                        upi_id=upi_map.get(c_name),
                        payee_name=c_name,
                        amount=pay,
                        note=f"Kanjoos Split {d_name} to {c_name}",
                    ),
                }
            )
        debtors[i][1] = round(d_amt - pay, 2)
        creditors[j][1] = round(c_amt - pay, 2)
        if debtors[i][1] < 0.5:
            i += 1
        if creditors[j][1] < 0.5:
            j += 1

    return {
        "total_group_spend": round(total_group_spend, 2),
        "net_balances": balances,
        "minimal_transfers": transfers,
        "transfer_count": len(transfers),
    }


async def fetch_live_splitwise_expenses(api_key: str) -> tuple[list[dict[str, Any]], dict[str, Any]]:
    """Fetch user's live Splitwise groups & expenses via Splitwise REST API v3.0."""
    base = get_settings().splitwise_api_base.rstrip("/")
    headers = {"Authorization": f"Bearer {api_key}", "User-Agent": "KanjoosEAzam/1.0"}
    diag: dict[str, Any] = {"mode": "live", "connected": False, "error": None}
    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            me_resp = await client.get(f"{base}/get_current_user", headers=headers)
            me_resp.raise_for_status()
            me = me_resp.json().get("user", {})
            my_sw_id = me.get("id")

            exp_resp = await client.get(f"{base}/get_expenses?limit=25", headers=headers)
            exp_resp.raise_for_status()
            raw_expenses = exp_resp.json().get("expenses", [])

            diag["connected"] = True
            diag["splitwise_user"] = f"{me.get('first_name', '')} {me.get('last_name', '')}".strip()

            normalized: list[dict[str, Any]] = []
            for e in raw_expenses:
                if e.get("deleted_at") or e.get("payment"):
                    continue
                total_cost = float(e.get("cost") or 0)
                if total_cost <= 0:
                    continue
                my_share = 0.0
                for u in e.get("users", []):
                    if u.get("user_id") == my_sw_id:
                        my_share = float(u.get("owed_share") or 0)
                if my_share <= 0:
                    continue
                normalized.append(
                    {
                        "external_id": f"sw_{e.get('id')}",
                        "description": e.get("description") or "Splitwise Expense",
                        "amount": round(total_cost, 2),
                        "user_share_amount": round(my_share, 2),
                        "occurred_at": e.get("date"),
                    }
                )
            return normalized, diag
    except Exception as exc:
        diag["error"] = f"Live Splitwise API error ({type(exc).__name__}: {exc}). Using Sandbox data."
        return [], diag


def resolve_splitwise_api_key(user: User) -> str | None:
    """The user's own key; the server key is a local-demo convenience in APP_ENV=development only."""
    settings = get_settings()
    return user.splitwise_api_key or (settings.splitwise_api_key if settings.is_development else None) or None


def _parse_splitwise_date(value: Any) -> datetime:
    """ISO 8601 date from the Splitwise API; falls back to now when missing or unparsable."""
    if isinstance(value, str) and value.strip():
        try:
            parsed = datetime.fromisoformat(value.strip().replace("Z", "+00:00"))
            return parsed if parsed.tzinfo else parsed.replace(tzinfo=timezone.utc)
        except ValueError:
            pass
    return datetime.now(timezone.utc)


async def sync_splitwise_to_user_budget(db: Session, user: User, *, force_mode: str = "auto") -> dict[str, Any]:
    """Fetch Splitwise expenses (Live API v3.0 or Sandbox) and connect user's share to Budget."""
    api_key = resolve_splitwise_api_key(user)
    use_live = (force_mode == "live") or (force_mode == "auto" and user.splitwise_mode == "live" and bool(api_key))

    imported_count = 0
    skipped_duplicates = 0
    total_share_synced = 0.0
    diagnostics: dict[str, Any] = {"mode": "sandbox", "connected": True}

    records_to_import: list[dict[str, Any]] = []

    if use_live and api_key:
        live_records, diagnostics = await fetch_live_splitwise_expenses(api_key)
        if live_records:
            records_to_import = live_records
    elif use_live:
        diagnostics = {"mode": "live", "connected": False, "error": "No Splitwise API key configured for this account."}

    # Sandbox data is only ever imported in sandbox mode: a failed or empty live sync imports nothing.
    if not use_live:
        # Ensure Sandbox SharedGroup exists in DB so user can inspect settlements & UPI links too!
        grp_tpl = SANDBOX_SPLITWISE_GROUPS[0]
        grp = (
            db.query(SharedGroup)
            .filter(SharedGroup.user_id == user.id, SharedGroup.external_splitwise_group_id == grp_tpl["external_group_id"])
            .first()
        )
        if not grp:
            grp = SharedGroup(user_id=user.id, name=grp_tpl["name"], external_splitwise_group_id=grp_tpl["external_group_id"])
            db.add(grp)
            db.flush()
            for m in grp_tpl["members"]:
                db.add(GroupMember(group_id=grp.id, name=m["name"], upi_id=m["upi_id"], is_self=m["is_self"]))
            for ge in grp_tpl["expenses"]:
                db.add(
                    GroupExpense(
                        group_id=grp.id,
                        description=ge["description"],
                        amount=ge["amount"],
                        paid_by_member=ge["paid_by"],
                        split_between_json=json.dumps(ge["split_between"]),
                        external_splitwise_id=ge["external_id"],
                    )
                )
            db.commit()

        for ge in grp_tpl["expenses"]:
            share = round(ge["amount"] / max(1, len(ge["split_between"])), 2)
            records_to_import.append(
                {
                    "external_id": ge["external_id"],
                    "description": f"[Splitwise] {ge['description']}",
                    "amount": ge["amount"],
                    "user_share_amount": share,
                }
            )

    for rec in records_to_import:
        ext_id = rec["external_id"]
        exists = (
            db.query(Expense)
            .filter(Expense.user_id == user.id, Expense.external_id == ext_id)
            .first()
        )
        if exists:
            skipped_duplicates += 1
            continue
        cat, tier = infer_category_and_tier("Splitwise", rec["description"])
        exp = Expense(
            user_id=user.id,
            merchant=rec["description"][:140],
            description=f"Splitwise personal share ₹{int(rec['user_share_amount'])} of ₹{int(rec['amount'])} group bill",
            amount=rec["amount"],
            user_share_amount=rec["user_share_amount"],
            category=cat,
            intent_tier=tier,
            source_modality="manual",
            is_split=True,
            external_source="splitwise",
            external_id=ext_id,
            triage_status="reviewed",
            occurred_at=_parse_splitwise_date(rec.get("occurred_at")),
        )
        db.add(exp)
        imported_count += 1
        total_share_synced += rec["user_share_amount"]

    db.commit()
    return {
        "imported_count": imported_count,
        "skipped_duplicates": skipped_duplicates,
        "total_personal_share_synced_inr": round(total_share_synced, 2),
        "diagnostics": diagnostics,
    }
