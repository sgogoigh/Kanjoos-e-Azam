"""FIX C3 / M6 / H3 / C1-smtp: statement HTML escaping, CSV formula safety, bank-audit matching, recipients."""

from __future__ import annotations

import csv
import io
from datetime import datetime, timezone

from fastapi.testclient import TestClient

from app.config import get_settings
from app.engines import statement_audit
from app.engines.statement_audit import (
    audit_bank_csv_with_purposes,
    build_annotated_csv,
    build_annotated_html_email,
)
from app.models import Expense, ExpenseLineItem, User

XSS_MERCHANT = "<img src=x onerror=alert(1)>"
XSS_DESC = "<script>x</script>"


def _budget_stub() -> dict:
    return {"spent_month_total": 0, "impulse_spend_month": 0, "convenience_tax_month": 0}


def _exp(merchant: str, amount: float, description: str = "", **kw) -> Expense:
    return Expense(
        merchant=merchant,
        description=description,
        amount=amount,
        user_share_amount=kw.pop("user_share_amount", amount),
        category=kw.pop("category", "other"),
        intent_tier=kw.pop("intent_tier", "want"),
        source_modality="manual",
        occurred_at=kw.pop("occurred_at", datetime(2026, 12, 20, 10, 0, tzinfo=timezone.utc)),
        convenience_fee_total=0.0,
        **kw,
    )


# ── C3: HTML escaping ────────────────────────────────────────────────────────

def test_statement_html_escapes_user_and_llm_text(client: TestClient, auth_headers: dict):
    created = client.post(
        "/api/expenses?use_sarvam=false",
        headers=auth_headers,
        json={"merchant": XSS_MERCHANT, "description": XSS_DESC, "amount": 99},
    )
    assert created.status_code == 200
    rep = client.post(
        "/api/statements/email-report",
        headers=auth_headers,
        json={"include_audio_roast": False, "use_sarvam": False},
    )
    assert rep.status_code == 200
    html_out = rep.json()["html_preview"]
    assert "&lt;img" in html_out
    assert "<img src=x" not in html_out
    assert "<script>" not in html_out


def test_statement_html_escapes_name_city_line_items_and_roast():
    user = User(email="a@kanjoos.app", name="<b>Evil</b>", city="<i>City</i>")
    exp = _exp("Zepto", 120, "snacks")
    exp.line_items = [ExpenseLineItem(item_name="<svg onload=1>", quantity=1, price=120, item_tier="impulse")]
    html_out = build_annotated_html_email(user, [exp], _budget_stub(), roast_text="<script>roast()</script> & 'quotes'")
    for raw in ("<b>Evil</b>", "<i>City</i>", "<svg onload=1>", "<script>roast()</script>"):
        assert raw not in html_out
    assert "&lt;b&gt;Evil&lt;/b&gt;" in html_out
    assert "&lt;svg onload=1&gt;" in html_out
    assert "&amp; &#x27;quotes&#x27;" in html_out


# ── M6: CSV formula injection + bank audit ───────────────────────────────────

def test_csv_export_neutralises_formula_cells():
    exp = _exp('=HYPERLINK("http://evil","click")', 250, "+cmd|' /C calc'!A0")
    exp.line_items = [ExpenseLineItem(item_name="@SUM(A1)", quantity=1, price=250, item_tier="want")]
    safe = _exp("Chai Point", 30, "-ve mood chai")
    rows = list(csv.reader(io.StringIO(build_annotated_csv([exp, safe]))))
    by_merchant = {r[1]: r for r in rows[1:]}
    evil = next(r for r in rows[1:] if "HYPERLINK" in r[1])
    assert evil[1].startswith("'=")
    assert evil[2].startswith("'+")
    assert evil[8].startswith("'@")
    assert evil[5] == "250"  # numeric columns stay numbers
    assert by_merchant["Chai Point"][2] == "'-ve mood chai"
    assert by_merchant["Chai Point"][1] == "Chai Point"


def test_one_expense_matches_at_most_one_bank_row():
    known = [_exp("Zomato", 420)]
    bank_csv = "Date,Narration,Debit\n2026-12-27,UPI/DR/1/ZOMATO,420\n2026-12-28,UPI/DR/2/ZOMATO,420\n"
    res = audit_bank_csv_with_purposes(bank_csv, known)
    assert res["matched_with_purpose_count"] == 1
    assert res["unannotated_bank_rows_count"] == 1
    assert res["total_bank_debits_inr"] == 840.0


def test_two_expenses_match_two_bank_rows():
    known = [_exp("Zomato", 420), _exp("Zomato", 420)]
    bank_csv = "Date,Narration,Debit\n2026-12-27,UPI/DR/1/ZOMATO,420\n2026-12-28,UPI/DR/2/ZOMATO,420\n"
    res = audit_bank_csv_with_purposes(bank_csv, known)
    assert res["matched_with_purpose_count"] == 2


def test_empty_debit_cell_is_not_counted():
    bank_csv = (
        "Date,Narration,Debit,Credit,Amount\n"
        "2026-12-01,SALARY ACME,,50000,50000\n"
        "2026-12-02,UPI/DR/ZOMATO,\"1,420\",,1420\n"
    )
    res = audit_bank_csv_with_purposes(bank_csv, [])
    assert res["total_bank_debits_inr"] == 1420.0
    assert res["unannotated_bank_rows_count"] == 1


def test_amount_column_used_when_no_debit_column():
    bank_csv = "Date,Narration,Amount\n2026-12-02,UPI/DR/ZOMATO,₹ 420\n"
    res = audit_bank_csv_with_purposes(bank_csv, [_exp("Zomato", 420)])
    assert res["total_bank_debits_inr"] == 420.0
    assert res["matched_with_purpose_count"] == 1


# ── H3: statement recipient ──────────────────────────────────────────────────

def test_statement_email_rejects_foreign_recipient(client: TestClient, auth_headers: dict):
    rep = client.post(
        "/api/statements/email-report",
        headers=auth_headers,
        json={"recipient_email": "someone-else@example.com", "include_audio_roast": False, "use_sarvam": False},
    )
    assert rep.status_code == 403


def test_statement_email_allows_own_address(client: TestClient, auth_headers: dict):
    rep = client.post(
        "/api/statements/email-report",
        headers=auth_headers,
        json={"recipient_email": "  Tester@Kanjoos.app ", "include_audio_roast": False, "use_sarvam": False},
    )
    assert rep.status_code == 200
    assert rep.json()["recipient_email"].lower() == "tester@kanjoos.app"


# ── C1: demo accounts never send SMTP ────────────────────────────────────────

def test_demo_account_statement_never_sends_smtp(client: TestClient, auth_headers: dict, monkeypatch):
    settings = get_settings()
    monkeypatch.setattr(settings, "smtp_host", "smtp.invalid")
    monkeypatch.setattr(settings, "smtp_user", "u")
    monkeypatch.setattr(settings, "smtp_password", "p")
    opened: list[tuple] = []

    class _NoSMTP:
        def __init__(self, *a, **k):
            opened.append(a)
            raise AssertionError("SMTP must not be opened for a demo account")

    monkeypatch.setattr(statement_audit.smtplib, "SMTP", _NoSMTP)
    rep = client.post(
        "/api/statements/email-report", headers=auth_headers, json={"include_audio_roast": False, "use_sarvam": False}
    )
    assert rep.status_code == 200
    assert rep.json()["delivery_mode"] == "preview_ready"
    assert opened == []
