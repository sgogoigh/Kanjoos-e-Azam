"""Multi-modal Expense Parser: Indian slang normalization, SMS privacy redaction,
bill line-item splitting, and Sarvam-105B structured extraction.
"""

from __future__ import annotations

import hashlib
import re
from typing import Any

from app.sarvam.client import sarvam_gateway
from app.schemas import CommuteContextIn, LineItemIn, ParsedExpenseCandidate, UdhaarIn

# Pan-India colloquial currency & number phrases (Hindi, Tamil, Telugu, Kannada, Bengali, Marathi, Gujarati, Malayalam)
INDIAN_SLANG_MAP: list[tuple[re.Pattern, Any]] = [
    # Hindi / Punjabi / Hinglish
    (re.compile(r"\bpaune\s+do\s+sau\b", re.I), "175"),
    (re.compile(r"\bsava\s+sau\b", re.I), "125"),
    (re.compile(r"\bdedh\s+sau\b", re.I), "150"),
    (re.compile(r"\bdhai\s+sau\b", re.I), "250"),
    (re.compile(r"\bsadhe\s+teen\s+sau\b", re.I), "350"),
    (re.compile(r"\bsadhe\s+char\s+sau\b", re.I), "450"),
    (re.compile(r"\bek\s+sau\s+assi\b", re.I), "180"),
    (re.compile(r"\bek\s+sau\s+pachas\b", re.I), "150"),
    (re.compile(r"\bdo\s+sau\s+assi\b", re.I), "280"),
    (re.compile(r"\bdo\s+sau\s+pachas\b", re.I), "250"),
    (re.compile(r"\bdo\s+sau\s+chalis\b", re.I), "240"),
    (re.compile(r"\bteen\s+sau\b", re.I), "300"),
    (re.compile(r"\bdo\s+sau\b", re.I), "200"),
    (re.compile(r"\bek\s+sau\b", re.I), "100"),
    (re.compile(r"\bpanch\s+sau\b", re.I), "500"),
    (re.compile(r"\bbees\s+rupaye\b", re.I), "20 rupees"),
    (re.compile(r"\bpachas\s+rupaye\b", re.I), "50 rupees"),
    # Tamil / Kannada / Malayalam / Telugu / Bengali / Marathi / Gujarati Romanized numbers
    (re.compile(r"\birunooru\b|\binnooru\b|\birunnooru\b", re.I), "200"),
    (re.compile(r"\bnooru\b", re.I), "100"),
    (re.compile(r"\brendu\s+vandalu\b", re.I), "200"),
    (re.compile(r"\bvanda\s+rupayalu\b", re.I), "100 rupees"),
    (re.compile(r"\bduisho\b|\bdusho\b", re.I), "200"),
    (re.compile(r"\beksho\b", re.I), "100"),
    (re.compile(r"\bdonshe\b", re.I), "200"),
    (re.compile(r"\bshambhar\b", re.I), "100"),
    (re.compile(r"\bbaso\s+rupiya\b", re.I), "200 rupees"),
    (re.compile(r"\b(\d+(?:\.\d+)?)\s*k\b", re.I), lambda m: str(int(float(m.group(1)) * 1000))),
]

QUICK_COMM_MERCHANTS = ("blinkit", "zepto", "instamart", "swiggy instamart", "bigbasket now", "flipkart minutes", "dunzo")
FOOD_DELIVERY_MERCHANTS = ("zomato", "swiggy", "eatclub", "dominos", "domino's", "pizza hut", "kfc", "mcdonalds", "mcdonald's")
COMMUTE_KEYWORDS = ("auto", "uber", "ola", "rapido", "metro", "cab", "rickshaw", "bus", "petrol", "fuel", "namma yatri")
HEALTH_KEYWORDS = (
    "apollo", "pharmacy", "medplus", "1mg", "pharmeasy", "crocin", "dolo", "ors", "medicine", "doctor", "hospital", "clinic",
    "பார்மசி", "மாத்திரை", "மருந்து", "ಫಾರ್ಮಸಿ", "ಮಾತ್ರೆ", "మందులు", "ఫార్మసీ", "ওষুধ", "फार्मेसी", "दवाई", "औषध",
)

JUNK_ITEM_KEYWORDS = (
    "chips", "lays", "lay's", "doritos", "kurkure", "bingo", "coke", "pepsi", "thums up", "sprite",
    "soda", "cold drink", "chocolate", "dairy milk", "kitkat", "ice cream", "magnum", "brownie",
    "cookie", "oreo", "red bull", "monster", "energy drink", "maggi", "cup noodles", "nachos", "popcorn",
)
STAPLE_ITEM_KEYWORDS = (
    "milk", "doodh", "eggs", "anda", "bread", "atta", "rice", "dal", "paneer", "curd", "dahi",
    "onion", "tomato", "potato", "vegetable", "sabzi", "fruit", "banana", "apple", "oil", "oats", "water",
)
FEE_ITEM_KEYWORDS = ("delivery", "handling", "platform fee", "surge", "rain fee", "packaging", "small cart", "gst", "tax")


def normalize_indian_slang(text: str) -> str:
    result = text
    for pattern, repl in INDIAN_SLANG_MAP:
        result = pattern.sub(repl, result)
    return result


def redact_sensitive_sms(text: str) -> str:
    """Redact bank account numbers, card digits, and OTPs before storing or sending to LLMs."""
    # Spaced/dashed card (4x4) and Aadhaar (3x4) numbers, e.g. "4111 1111 1111 1111", "1234-5678-9012"
    redacted = re.sub(r"\b\d{4}(?:[ -]\d{4}){2,3}\b", "[REDACTED]", text)
    redacted = re.sub(r"(?i)\b(a/c|acct|account|card)\s*(?:no\.?\s*)?(?:x+|\*+)?\d{3,16}\b", r"\1 [REDACTED]", redacted)
    redacted = re.sub(r"(?i)\b(?:xx+|\*\*+)\d{3,6}\b", "[REDACTED]", redacted)
    redacted = re.sub(r"\b\d{10,16}\b", "[REDACTED]", redacted)
    redacted = re.sub(r"(?i)\b(otp(?:\s+is)?[:\s]+)\d{4,8}\b", r"\1[REDACTED]", redacted)
    return redacted


def sms_fingerprint(line: str) -> str:
    normalized = re.sub(r"\s+", " ", line.strip().lower())
    return hashlib.sha256(normalized.encode("utf-8")).hexdigest()[:32]


def infer_category_and_tier(merchant: str, description: str = "", line_items: list[LineItemIn] | None = None) -> tuple[str, str]:
    blob = f"{merchant} {description}".lower()
    if any(k in blob for k in HEALTH_KEYWORDS):
        return ("health", "need")
    if any(k in blob for k in QUICK_COMM_MERCHANTS):
        if line_items:
            junk_total = sum(li.price for li in line_items if li.item_tier == "impulse")
            need_total = sum(li.price for li in line_items if li.item_tier == "need")
            if junk_total > need_total:
                return ("quick_commerce", "impulse")
            if need_total > 0 and junk_total == 0:
                return ("quick_commerce", "need")
        if any(k in blob for k in JUNK_ITEM_KEYWORDS):
            return ("quick_commerce", "impulse")
        return ("quick_commerce", "want")
    if any(k in blob for k in FOOD_DELIVERY_MERCHANTS):
        return ("food_delivery", "want")
    if any(k in blob for k in COMMUTE_KEYWORDS):
        if "metro" in blob or "bus" in blob:
            return ("commute", "need")
        return ("commute", "want")
    if any(k in blob for k in ("rent", "wifi", "electricity", "netflix", "spotify", "recharge", "bill", "emi", "broadband")):
        return ("bills", "need")
    if any(k in blob for k in ("kirana", "dmart", "bigbasket", "grocery", "groceries", "milk", "doodh", "vegetables", "sabzi")):
        return ("groceries", "need")
    if any(k in blob for k in ("chai", "coffee", "cafe", "restaurant", "canteen", "mess", "lunch", "dinner", "breakfast", "dosa", "biryani", "momos")):
        return ("dining", "want")
    if any(k in blob for k in ("movie", "bookmyshow", "pvr", "inox", "bowling", "concert", "game")):
        return ("entertainment", "want")
    if any(k in blob for k in ("amazon", "flipkart", "myntra", "zudio", "shoes", "shirt", "shopping")):
        return ("shopping", "want")
    return ("other", "want")


def classify_line_item_tier(item_name: str) -> str:
    low = item_name.lower()
    if any(k in low for k in FEE_ITEM_KEYWORDS):
        return "fee"
    if any(k in low for k in HEALTH_KEYWORDS) or any(k in low for k in STAPLE_ITEM_KEYWORDS):
        return "need"
    if any(k in low for k in JUNK_ITEM_KEYWORDS):
        return "impulse"
    return "want"


SMS_SKIP_RE = re.compile(r"(?i)\b(otp|one time password|credited|refund(?:ed)?|received|cashback|offer|promo|get up to|loan approved)\b")
SMS_OTP_RE = re.compile(r"(?i)\b(otp|one time password)\b")
CREDIT_CLAUSE_RE = re.compile(r"(?i)\b(credited|refund(?:ed)?|cashback)\b")
DEBIT_WORD_RE = re.compile(r"(?i)\bdebited\b")
# Grouping commas inside one number: Indian "1,00,000" and Western "1,234,567" (final 3-digit group required)
GROUPED_NUMBER_RE = re.compile(r"\b\d{1,3}(?:,\d{2})*(?:,\d{3})+\b")


def _sms_line_is_skipped(line: str) -> bool:
    """OTP lines always skip (the real debit SMS follows); credits/promos skip unless they say 'debited'."""
    if SMS_OTP_RE.search(line):
        return True
    return bool(SMS_SKIP_RE.search(line)) and "debited" not in line.lower()


def parse_sms_batch(raw_text: str) -> list[ParsedExpenseCandidate]:
    """Deterministically parse Indian bank/UPI debit SMS alerts, skipping OTPs, promos & credits."""
    redacted = redact_sensitive_sms(raw_text)
    candidates: list[ParsedExpenseCandidate] = []
    lines = [ln.strip() for ln in re.split(r"[\r\n]+", redacted) if ln.strip()]

    debit_re = re.compile(
        r"(?i)(?:debited|withdrawn|spent|paid|sent|purchase|txn)\b.*?(?:rs\.?|inr|₹)\s*([0-9,]+(?:\.\d{1,2})?)|"
        r"(?:rs\.?|inr|₹)\s*([0-9,]+(?:\.\d{1,2})?)\s*(?:debited|withdrawn|spent|paid|sent|deducted)"
    )
    for line in lines:
        if _sms_line_is_skipped(line):
            continue
        m = debit_re.search(line)
        if not m:
            continue
        amt_str = (m.group(1) or m.group(2) or "").replace(",", "")
        try:
            amount = float(amt_str)
        except ValueError:
            continue
        if amount <= 0:
            continue

        # Extract merchant after 'to', 'at', 'VPA', or 'Info:'
        merch_match = re.search(
            r"(?i)(?:to\s+vpa|to|at|via\s+upi\s+to|info[:\s]+upi/[^/]+/)\s*([a-z0-9@._&\-\s]{2,40}?)(?:\s+(?:via|on|ref|avl|bal|upi)|\s*[.,;]|$)",
            line,
        )
        merchant = merch_match.group(1).strip(" .,-@") if merch_match else "UPI Merchant"
        if "@" in merchant:
            merchant = merchant.split("@")[0].replace(".", " ").replace("_", " ").title()
        else:
            merchant = merchant.title()

        cat, tier = infer_category_and_tier(merchant, line)
        candidates.append(
            ParsedExpenseCandidate(
                merchant=merchant[:150],
                description=line[:280],
                amount=round(amount, 2),
                user_share_amount=round(amount, 2),
                category=cat,
                intent_tier=tier,  # type: ignore[arg-type]
                sms_fingerprint=sms_fingerprint(line),
            )
        )
    return candidates


def heuristic_parse_expenses(raw_text: str, city: str = "Bengaluru") -> list[ParsedExpenseCandidate]:
    """Fast deterministic parser for voice/text multi-expense sentences (used offline or as fallback)."""
    normalized = normalize_indian_slang(raw_text)
    normalized = GROUPED_NUMBER_RE.sub(lambda m: m.group(0).replace(",", ""), normalized)
    if re.search(r"(?i)\b(debited|vpa|avl\s*bal|a/c)\b", normalized):
        sms_items = parse_sms_batch(normalized)
        if sms_items:
            return sms_items

    # Keep itemized colon-bills intact (e.g. "Zepto 248: Doritos 50, Milk 68, Handling Fee 45")
    if ":" in normalized and "\n" not in normalized and re.match(r"^\s*[A-Za-z][A-Za-z\s&']{1,30}\s+(?:₹|rs\.?|inr)?\s*\d+", normalized, flags=re.I):
        merged_clauses = [normalized.strip()]
    else:
        # Split multi-expense clauses on commas, 'aur', 'and', ';'
        # Protect 'chips aur doodh' inside a single Blinkit/Zepto phrase by splitting only when each segment has a number
        raw_clauses = [c.strip() for c in re.split(r"[,;\n]+|\band\b|\baur\b", normalized) if c.strip()]
        merged_clauses: list[str] = []
        for clause in raw_clauses:
            if merged_clauses and not re.search(r"\d", clause):
                merged_clauses[-1] = f"{merged_clauses[-1]} and {clause}"
            elif merged_clauses and not re.search(r"\d", merged_clauses[-1]):
                merged_clauses[-1] = f"{merged_clauses[-1]} {clause}"
            else:
                merged_clauses.append(clause)

    candidates: list[ParsedExpenseCandidate] = []
    for clause in merged_clauses:
        if CREDIT_CLAUSE_RE.search(clause) and not DEBIT_WORD_RE.search(clause):
            continue  # money coming in is not a spend
        nums = re.findall(r"(?:₹|rs\.?|inr)?\s*(\d+(?:\.\d{1,2})?)", clause, flags=re.I)
        if not nums:
            continue

        # Detect friend split pattern: "paid 2400 ... for 4 people/friends ... Rahul Priya Amit"
        split_match = re.search(r"(?i)for\s+(\d+)\s+(?:people|friends|persons|log|ways)", clause)
        amount = float(nums[0])
        if amount <= 0:
            continue

        is_split = False
        user_share = amount
        udhaar_friends: list[UdhaarIn] = []
        if split_match:
            total_people = max(2, int(split_match.group(1)))
            is_split = True
            user_share = round(amount / total_people, 2)
            owe_match = re.search(r"(?i)([A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,5})\s+owe", clause)
            if owe_match:
                names = [n.strip() for n in re.split(r"[\s,&]+", owe_match.group(1)) if n.strip().lower() not in {"and", "aur", "for", "me"}]
            else:
                names = [f"Friend {i+1}" for i in range(total_people - 1)]
            for friend_name in names[: total_people - 1]:
                udhaar_friends.append(UdhaarIn(friend_name=friend_name, amount_owed=user_share))

        # Detect commute origin -> destination: "X se Y auto" or "from X to Y"
        commute_ctx: CommuteContextIn | None = None
        commute_match = re.search(
            r"(?i)(?:from\s+)?([A-Za-z0-9\s]{2,28}?)\s+(?:se|to)\s+([A-Za-z0-9\s]{2,28}?)\s+(auto|cab|uber|ola|rapido|metro)\b",
            clause,
        )
        if commute_match:
            origin = commute_match.group(1).strip()
            dest = commute_match.group(2).strip()
            mode = commute_match.group(3).lower()
            commute_ctx = CommuteContextIn(origin=origin, destination=dest, mode_taken=mode, city=city)

        # Extract line items for quick-comm mentions like "Blinkit 240: chips 50, milk 68, handling 39"
        line_items: list[LineItemIn] = []
        convenience_fee = 0.0
        item_pairs = re.findall(r"([A-Za-z][A-Za-z0-9'\s&]{1,28}?)\s+(?:₹|rs\.?)?\s*(\d+(?:\.\d{1,2})?)", clause)
        if ":" in clause and len(item_pairs) >= 2:
            after_colon = clause.split(":", 1)[1]
            for name, pr in re.findall(r"([A-Za-z][A-Za-z0-9'\s&]{1,28}?)\s+(?:₹|rs\.?)?\s*(\d+(?:\.\d{1,2})?)", after_colon):
                nm = name.strip(" ,.-")
                price_val = float(pr)
                tier = classify_line_item_tier(nm)
                if tier == "fee":
                    convenience_fee += price_val
                line_items.append(LineItemIn(item_name=nm, quantity=1, price=price_val, item_tier=tier))  # type: ignore[arg-type]
        else:
            # Infer simple unpriced items mentioned alongside quick-commerce
            low = clause.lower()
            found_items = [k for k in (*STAPLE_ITEM_KEYWORDS, *JUNK_ITEM_KEYWORDS) if re.search(rf"\b{re.escape(k)}\b", low)]
            if found_items and any(m in low for m in QUICK_COMM_MERCHANTS):
                est_each = round(amount / len(found_items), 2)
                for it in found_items:
                    line_items.append(LineItemIn(item_name=it.title(), quantity=1, price=est_each, item_tier=classify_line_item_tier(it)))  # type: ignore[arg-type]

        # Pick clean merchant name
        low_clause = clause.lower()
        merchant = None
        for known in (
            "Blinkit", "Zepto", "Swiggy Instamart", "Instamart", "Zomato", "Swiggy",
            "Uber", "Ola", "Rapido", "Metro", "Auto", "Apollo Pharmacy", "DMart", "Chai", "Coffee", "Meghana Foods",
        ):
            if known.lower() in low_clause:
                merchant = known
                break
        if not merchant:
            words = [w for w in re.findall(r"[A-Za-z]+", clause) if w.lower() not in {"aaj", "subah", "shaam", "dopahar", "mein", "se", "ka", "ki", "ke", "paid", "for", "rupaye", "rupees", "laga", "mangwaya", "kiya"}]
            merchant = " ".join(words[:3]).title() if words else "General Expense"

        cat, tier = infer_category_and_tier(merchant, clause, line_items)
        candidates.append(
            ParsedExpenseCandidate(
                merchant=merchant,
                description=clause[:260],
                amount=round(amount, 2),
                user_share_amount=round(user_share, 2),
                category=cat,
                intent_tier=tier,  # type: ignore[arg-type]
                convenience_fee_total=round(convenience_fee, 2),
                is_split=is_split,
                line_items=line_items,
                udhaar_friends=udhaar_friends,
                commute=commute_ctx,
            )
        )
    return candidates


async def parse_expenses_with_sarvam(
    raw_text: str,
    *,
    city: str = "Bengaluru",
    source_modality: str = "manual",
    use_sarvam: bool = True,
) -> tuple[list[ParsedExpenseCandidate], str, str]:
    """Parse 1 or many Indian expenses using Sarvam-105B (with privacy redaction & heuristic fallback).

    Returns (candidates, redacted_input, model_used).
    """
    redacted = redact_sensitive_sms(raw_text)
    if source_modality == "sms":
        sms_res = parse_sms_batch(redacted)
        if sms_res:
            return sms_res, redacted, "deterministic-sms-parser"
        sms_lines = [ln.strip() for ln in re.split(r"[\r\n]+", redacted) if ln.strip()]
        if sms_lines and all(_sms_line_is_skipped(ln) for ln in sms_lines):
            # Only credits / OTPs / promos: nothing to log, and never hand them to a fallback parser
            return [], redacted, "deterministic-sms-parser"

    if not use_sarvam or not sarvam_gateway.is_configured:
        return heuristic_parse_expenses(redacted, city=city), redacted, "heuristic"

    normalized = normalize_indian_slang(redacted)
    system_prompt = (
        "You are an expert pan-India multilingual personal-finance expense extractor for Kanjoos-e-Azam. "
        "Given input in ANY of the 22 scheduled Indian languages or English — in native scripts (Tamil, Telugu, "
        "Kannada, Bengali, Marathi, Gujarati, Malayalam, Punjabi, Odia, Assamese, Hindi, Urdu, Nepali, etc.) OR "
        "regional code-mix (Tanglish, Tenglish, Kanglish, Benglish, Marathish, Manglish, Gujlish, Hinglish) — "
        "extract ALL expenses into strict JSON. "
        "Normalize ALL Indian currency words (roobai, rupayalu, rupayi, taka, rupaye, rupiya, bucks) and regional "
        "number phrases (dedh sau=150, dhai sau=250, nooru=100, irunooru=200, eksho=100, shambhar=100, 2k=2000) into numeric INR. "
        "IMPORTANT: Always keep distinct purchases/merchants (e.g., morning coffee, auto ride, Zomato lunch) as SEPARATE "
        "entries in the `expenses` array — NEVER sum or merge two different purchases into one expense. "
        "Only populate `commute` with real origin and destination if explicitly mentioned in the input (never copy the city prompt). "
        "If someone splits a group payment ('paid 2400 for 4 people...'), set is_split=true, amount=2400, "
        "user_share_amount=600, and populate udhaar_friends. "
        "If an auto/cab/metro trip mentions origin and destination, populate commute {origin, destination, mode_taken}. "
        "If a Blinkit/Zepto/Instamart/grocery order lists multiple items or handling/delivery fees, populate line_items "
        "with item_tier in ['need','want','impulse','fee'] and set convenience_fee_total. "
        "Valid categories: food_delivery, quick_commerce, groceries, dining, commute, bills, shopping, entertainment, health, other. "
        "Valid intent_tier: need, want, impulse. "
        "Return ONLY a JSON object with key 'expenses' containing a list of expense objects. No markdown."
    )
    user_prompt = f"User city: {city}\nInput text: {normalized}"

    try:
        parsed, model_used = await sarvam_gateway.chat_json(
            [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt},
            ],
            model="sarvam-105b",
            reasoning_effort="none",
            max_tokens=1400,
        )
        raw_list = parsed.get("expenses", []) if isinstance(parsed, dict) else parsed
        candidates: list[ParsedExpenseCandidate] = []
        for item in raw_list:
            amt = float(item.get("amount") or 0)
            if amt <= 0:
                continue
            share = float(item.get("user_share_amount") or amt)
            if share <= 0 or share > amt:
                share = amt
            line_items = [
                LineItemIn(
                    item_name=str(li.get("item_name", "Item"))[:150],
                    quantity=max(0.1, float(li.get("quantity") or 1)),
                    price=max(0.0, float(li.get("price") or 0)),
                    item_tier=li.get("item_tier") if li.get("item_tier") in {"need", "want", "impulse", "fee"} else classify_line_item_tier(str(li.get("item_name", ""))),
                )
                for li in (item.get("line_items") or [])
            ]
            udhaar = [
                UdhaarIn(friend_name=str(u.get("friend_name", "Friend"))[:110], amount_owed=float(u.get("amount_owed")))
                for u in (item.get("udhaar_friends") or [])
                if float(u.get("amount_owed") or 0) > 0
            ]
            commute_raw = item.get("commute")
            commute_ctx = None
            if isinstance(commute_raw, dict) and commute_raw.get("origin") and commute_raw.get("destination"):
                commute_ctx = CommuteContextIn(
                    origin=str(commute_raw["origin"]),
                    destination=str(commute_raw["destination"]),
                    mode_taken=str(commute_raw.get("mode_taken") or "auto").lower(),
                    city=str(commute_raw.get("city") or city),
                )
            cat = str(item.get("category") or "other")
            tier = str(item.get("intent_tier") or "want")
            if tier not in {"need", "want", "impulse"}:
                tier = "want"
            candidates.append(
                ParsedExpenseCandidate(
                    merchant=str(item.get("merchant") or "Expense")[:150],
                    description=str(item.get("description") or "")[:280],
                    amount=round(amt, 2),
                    user_share_amount=round(share, 2),
                    category=cat,
                    intent_tier=tier,  # type: ignore[arg-type]
                    convenience_fee_total=max(0.0, round(float(item.get("convenience_fee_total") or 0), 2)),
                    is_split=bool(item.get("is_split") or udhaar),
                    line_items=line_items,
                    udhaar_friends=udhaar,
                    commute=commute_ctx,
                )
            )
        if candidates:
            return candidates, redacted, model_used
    except Exception:
        pass

    return heuristic_parse_expenses(redacted, city=city), redacted, "heuristic-fallback"
