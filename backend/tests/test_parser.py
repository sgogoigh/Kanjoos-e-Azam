"""Unit & edge-case tests for Indian slang parsing, SMS redaction/parsing, and mixed bill splitting."""

from __future__ import annotations

from app.engines.parser import (
    classify_line_item_tier,
    heuristic_parse_expenses,
    normalize_indian_slang,
    parse_sms_batch,
    redact_sensitive_sms,
)


def test_indian_number_slang_normalization():
    assert "150" in normalize_indian_slang("auto dedh sau laga")
    assert "250" in normalize_indian_slang("biryani dhai sau ki thi")
    assert "175" in normalize_indian_slang("paune do sau blinkit")
    assert "125" in normalize_indian_slang("sava sau coffee")
    assert "2500" in normalize_indian_slang("shopping 2.5k")


def test_multi_expense_single_sentence_hinglish():
    text = "Subah chai bees rupaye, Hauz Khas se Rajiv Chowk auto dedh sau laga, Zomato momos do sau assi, Blinkit 215 doodh aur chips"
    items = heuristic_parse_expenses(text, city="Delhi NCR")
    assert len(items) == 4
    amounts = [i.amount for i in items]
    assert 20.0 in amounts
    assert 150.0 in amounts
    assert 280.0 in amounts
    assert 215.0 in amounts

    auto_item = next(i for i in items if i.amount == 150.0)
    assert auto_item.category == "commute"
    assert auto_item.commute is not None
    assert "hauz khas" in auto_item.commute.origin.lower()
    assert "rajiv chowk" in auto_item.commute.destination.lower()

    blinkit_item = next(i for i in items if i.amount == 215.0)
    assert blinkit_item.category == "quick_commerce"
    tiers = {li.item_tier for li in blinkit_item.line_items}
    assert "need" in tiers and "impulse" in tiers


def test_sms_privacy_redaction_and_filtering():
    raw_sms = "\n".join(
        [
            "HDFC Bank: Rs.345.00 debited from A/c XX8921 to VPA zomato@hdfcbank via UPI on 27-12-26. Ref 123456789012.",
            "Your OTP is 482910 for login. Do not share.",
            "Congratulations! Pre-approved loan up to Rs.500000. Get up to 50% cashback offer!",
            "INR 180.50 spent on Card XX4412 at UBER INDIA on 27-12-26.",
            "Rs.500.00 credited to A/c XX8921 from Rahul via UPI.",
        ]
    )
    redacted = redact_sensitive_sms(raw_sms)
    assert "8921" not in redacted
    assert "482910" not in redacted
    assert "123456789012" not in redacted

    parsed = parse_sms_batch(raw_sms)
    assert len(parsed) == 2
    assert parsed[0].amount == 345.0
    assert parsed[0].category == "food_delivery"
    assert parsed[1].amount == 180.5
    assert parsed[1].category == "commute"
    assert parsed[0].sms_fingerprint is not None


def test_friend_dinner_split_extraction():
    items = heuristic_parse_expenses("Paid 2400 at Meghana Foods for 4 friends, Rahul Priya Amit owe me")
    assert len(items) == 1
    e = items[0]
    assert e.amount == 2400.0
    assert e.user_share_amount == 600.0
    assert e.is_split is True
    assert len(e.udhaar_friends) == 3
    assert all(u.amount_owed == 600.0 for u in e.udhaar_friends)


def test_mixed_colon_bill_with_fees():
    items = heuristic_parse_expenses("Zepto 248: Doritos 50, Diet Coke 40, Milk 68, Handling Fee 45")
    assert len(items) == 1
    e = items[0]
    assert e.convenience_fee_total == 45.0
    assert classify_line_item_tier("Amul Milk") == "need"
    assert classify_line_item_tier("Lay's Chips") == "impulse"
    assert classify_line_item_tier("Rain Surge Fee") == "fee"


def test_empty_or_non_numeric_input_returns_empty_safely():
    assert heuristic_parse_expenses("hello bhai kya haal hai") == []
    assert heuristic_parse_expenses("spent 0 rupees on nothing") == []
