"""FIX H1 / M3 / M4: thousands separators, credits/OTP/withdrawn SMS, spaced card & Aadhaar redaction."""

from __future__ import annotations

import pytest

from app.engines.parser import (
    heuristic_parse_expenses,
    parse_expenses_with_sarvam,
    parse_sms_batch,
    redact_sensitive_sms,
)


def _amounts(text: str) -> list[float]:
    return [c.amount for c in heuristic_parse_expenses(text)]


# ── H1: grouping commas ──────────────────────────────────────────────────────

def test_thousands_separator_amounts_parse_whole():
    assert _amounts("Rs 1,200 at DMart") == [1200.0]
    assert _amounts("Swiggy 1,250 aur chai 20") == [1250.0, 20.0]
    assert _amounts("Rent 1,00,000") == [100000.0]
    assert _amounts("Laptop 1,234,567") == [1234567.0]
    assert _amounts("₹2,499 Myntra sneakers") == [2499.0]


def test_comma_space_separated_items_still_split():
    assert _amounts("Auto 150, Chai 25") == [150.0, 25.0]
    assert _amounts("Auto 150,Chai 25") == [150.0, 25.0]
    # a 2-digit trailing group is not a thousands separator
    assert _amounts("Chai 20,30 samosa") == [20.0, 30.0]


@pytest.mark.parametrize(
    "text,expected",
    [
        ("Rs 450 Zomato", 450.0),
        ("Rs. 450 Zomato", 450.0),
        ("INR 450 Zomato", 450.0),
        ("₹450 Zomato", 450.0),
        ("Zomato 450.50", 450.5),
    ],
)
def test_currency_prefix_variants(text: str, expected: float):
    assert _amounts(text) == [expected]


# ── M3: credits, OTP, withdrawn ──────────────────────────────────────────────

async def test_sms_credit_is_not_logged():
    for text in (
        "Rs 5000 credited to your a/c XX1234 from Rahul",
        "INR 1,250.00 credited to A/c XX9876 on 12-12-26. Avl Bal INR 20,000",
        "Refund of Rs 499 processed to your card XX4321",
        "Cashback of Rs 50 received in your wallet",
    ):
        cands, _, model = await parse_expenses_with_sarvam(text, source_modality="sms", use_sarvam=True)
        assert cands == [], text
        assert model == "deterministic-sms-parser", text  # never handed to the LLM/heuristic fallback


async def test_credit_clause_skipped_in_manual_text_heuristic():
    cands, _, _ = await parse_expenses_with_sarvam(
        "Salary 50000 credited, chai 20", source_modality="manual", use_sarvam=False
    )
    assert [c.amount for c in cands] == [20.0]


def test_otp_debit_line_is_skipped():
    sms = (
        "OTP 482913 for txn of Rs 2,000 to be debited at Amazon. Do not share.\n"
        "Rs 2,000 debited from a/c XX1234 to VPA amazon@apl on 12-12-26"
    )
    cands = parse_sms_batch(sms)
    assert [c.amount for c in cands] == [2000.0]


async def test_withdrawn_sms_parsed_as_debit_with_amount():
    cands, _, model = await parse_expenses_with_sarvam(
        "Rs 2000 withdrawn from a/c XX1234 at ATM", source_modality="sms", use_sarvam=False
    )
    assert model == "deterministic-sms-parser"
    assert [c.amount for c in cands] == [2000.0]
    assert "Withdrawn" not in cands[0].merchant


def test_debit_sms_with_grouped_amount():
    cands = parse_sms_batch("INR 12,499.00 spent on card XX1111 at FLIPKART on 12-12-26")
    assert [c.amount for c in cands] == [12499.0]


async def test_mixed_sms_batch_keeps_debits_drops_credits():
    sms = (
        "Rs 5000 credited to your a/c XX1234 from Rahul\n"
        "Rs 349 debited from a/c XX1234 to VPA zomato@hdfc on 12-12-26\n"
        "Your OTP is 123456"
    )
    cands, _, _ = await parse_expenses_with_sarvam(sms, source_modality="sms", use_sarvam=False)
    assert [c.amount for c in cands] == [349.0]


# ── M4: spaced / dashed card & Aadhaar redaction ─────────────────────────────

def test_spaced_and_dashed_card_and_aadhaar_redacted():
    out = redact_sensitive_sms("card 4111 1111 1111 1111 aadhaar 1234 5678 9012 pan-card 5500-0000-0000-0004")
    for digits in ("4111", "1111", "1234 5678", "9012", "5500", "0004"):
        assert digits not in out, out
    assert "[REDACTED]" in out


def test_short_amount_sequences_not_redacted():
    assert redact_sensitive_sms("Auto 150 Chai 25") == "Auto 150 Chai 25"
    assert redact_sensitive_sms("Rent 12000") == "Rent 12000"
    assert redact_sensitive_sms("Paid 1200 and 1500 today") == "Paid 1200 and 1500 today"
