"""Feature 4: Purpose-Annotated Monthly Spending Statement Emailer & Bank CSV Forensic Audit.

Unlike cryptic bank statements ('UPI/DR/98212/ZOMATO ₹420'), Kanjoos-e-Azam builds & emails
a rich Purpose-Annotated HTML + CSV Monthly Statement showing EVERY expense's human description,
split line items, Need/Want/Impulse tier, Convenience Tax, Top Money Leaks, and a 60-second
spoken Monthly Money Roast powered by Sarvam AI.
"""

from __future__ import annotations

import csv
import html
import io
import smtplib
from email.mime.application import MIMEApplication
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText
from typing import Any

from app.config import get_settings
from app.engines.budget import compute_daily_budget
from app.models import Expense, User
from app.sarvam.client import sarvam_gateway
from app.sarvam.languages import LANGUAGE_MAP, PERSONA_SPEAKER_CONFIG


_CSV_FORMULA_PREFIXES = ("=", "+", "-", "@", "\t", "\r")


def _csv_safe(value: str | None) -> str:
    """Neutralise spreadsheet formula injection in free-text cells (prefix a single quote)."""
    text = "" if value is None else str(value)
    return f"'{text}" if text.startswith(_CSV_FORMULA_PREFIXES) else text


def _esc(value: object) -> str:
    return html.escape("" if value is None else str(value), quote=True)


def build_annotated_csv(expenses: list[Expense]) -> str:
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(
        [
            "Date",
            "Merchant",
            "Purpose / Description",
            "Category",
            "Intent Tier",
            "Total Bill (INR)",
            "My Share (INR)",
            "Convenience Tax (INR)",
            "Line Items Breakdown",
            "Source",
        ]
    )
    for e in sorted(expenses, key=lambda x: x.occurred_at, reverse=True):
        items_str = "; ".join(f"{li.item_name} (₹{int(li.price)} {li.item_tier})" for li in e.line_items)
        writer.writerow(
            [
                e.occurred_at.strftime("%Y-%m-%d %H:%M") if e.occurred_at else "",
                _csv_safe(e.merchant),
                _csv_safe(e.description or f"{e.category} spend"),
                e.category,
                e.intent_tier,
                round(e.amount, 2),
                round(e.user_share_amount, 2),
                round(e.convenience_fee_total or 0, 2),
                _csv_safe(items_str),
                e.source_modality,
            ]
        )
    return buf.getvalue()


def build_annotated_html_email(user: User, expenses: list[Expense], budget: dict[str, Any], roast_text: str) -> str:
    rows_html = []
    for e in sorted(expenses, key=lambda x: x.occurred_at, reverse=True)[:40]:
        dt = e.occurred_at.strftime("%d %b, %I:%M %p") if e.occurred_at else ""
        items_note = ""
        if e.line_items:
            items_note = "<br/><small style='color:#6b655e;'>Items: " + ", ".join(
                f"{_esc(li.item_name)} (₹{int(li.price)} · {_esc(li.item_tier)})" for li in e.line_items
            ) + "</small>"
        tier_color = {"need": "#047857", "want": "#B45309", "impulse": "#BE123C"}.get(e.intent_tier, "#333")
        rows_html.append(
            f"<tr>"
            f"<td style='padding:8px;border-bottom:1px solid #eae2d6;font-size:12px;'>{dt}</td>"
            f"<td style='padding:8px;border-bottom:1px solid #eae2d6;font-size:13px;'><strong>{_esc(e.merchant)}</strong><br/>"
            f"<span style='color:#444;'>{_esc(e.description or 'Personal spend')}</span>{items_note}</td>"
            f"<td style='padding:8px;border-bottom:1px solid #eae2d6;font-size:12px;color:{tier_color};font-weight:700;'>{_esc(e.intent_tier.upper())}</td>"
            f"<td style='padding:8px;border-bottom:1px solid #eae2d6;font-size:13px;text-align:right;font-weight:700;'>₹{int(e.user_share_amount)}</td>"
            f"</tr>"
        )

    return f"""
    <html>
      <body style="font-family:Arial,sans-serif;background:#FAF7F2;color:#1C1917;padding:20px;">
        <div style="max-width:680px;margin:0 auto;background:#fff;border-radius:18px;border:1px solid #EAE2D6;overflow:hidden;">
          <div style="background:#122620;color:#fff;padding:22px;">
            <h2 style="margin:0;">₹ Kanjoos-e-Azam — Purpose-Annotated Spending Statement</h2>
            <p style="margin:6px 0 0;color:#A7F3D0;font-size:13px;">
              Prepared for {_esc(user.name)} ({_esc(user.city)}) · Why you spent every rupee (not cryptic bank codes!)
            </p>
          </div>
          <div style="padding:20px;">
            <div style="background:#FFF7ED;border:1px solid #FED7AA;border-radius:12px;padding:14px;margin-bottom:18px;">
              <strong style="color:#EA580C;">🎙️ Munim-ji Monthly Money Roast:</strong>
              <p style="margin:6px 0 0;font-size:14px;">{_esc(roast_text)}</p>
            </div>
            <table style="width:100%;margin-bottom:18px;border-collapse:collapse;">
              <tr>
                <td style="padding:10px;background:#FAF7F2;border-radius:8px;"><strong>Month Total</strong><br/>₹{int(budget['spent_month_total'])}</td>
                <td style="padding:10px;background:#FFF1F2;border-radius:8px;"><strong>Impulse Spend</strong><br/>₹{int(budget['impulse_spend_month'])}</td>
                <td style="padding:10px;background:#F5F3FF;border-radius:8px;"><strong>Convenience Tax</strong><br/>₹{int(budget['convenience_tax_month'])}</td>
              </tr>
            </table>
            <table style="width:100%;border-collapse:collapse;">
              <thead>
                <tr style="background:#FAF7F2;text-align:left;">
                  <th style="padding:8px;font-size:12px;">Date</th>
                  <th style="padding:8px;font-size:12px;">Merchant & Purpose</th>
                  <th style="padding:8px;font-size:12px;">Bucket</th>
                  <th style="padding:8px;font-size:12px;text-align:right;">My Share</th>
                </tr>
              </thead>
              <tbody>{''.join(rows_html)}</tbody>
            </table>
          </div>
        </div>
      </body>
    </html>
    """


async def generate_and_email_statement(
    *,
    user: User,
    expenses: list[Expense],
    recipient_email: str,
    include_audio_roast: bool = False,
    use_sarvam: bool = True,
) -> dict[str, Any]:
    budget = compute_daily_budget(user, expenses)
    top_cats = list(budget["category_breakdown"].items())[:3]
    roast_text = (
        f"This month you spent ₹{int(budget['spent_month_total'])}, including ₹{int(budget['convenience_tax_month'])} "
        f"in hidden delivery & handling fees and ₹{int(budget['impulse_spend_month'])} on impulse buys. "
        f"Top spend category: {top_cats[0][0] if top_cats else 'general'}."
    )
    model_used = "fallback"

    if use_sarvam and sarvam_gateway.is_configured:
        lang_info = LANGUAGE_MAP.get(user.preferred_language, LANGUAGE_MAP["en-IN"])
        persona_cfg = PERSONA_SPEAKER_CONFIG.get(user.persona, PERSONA_SPEAKER_CONFIG["witty_friend"])
        style = lang_info["codemix_label"] if user.speech_style == "codemix" else lang_info["name"]
        try:
            res = await sarvam_gateway.chat_conversational(
                [
                    {
                        "role": "system",
                        "content": f"{persona_cfg['system_tone']} Write a sharp, witty 3-sentence Monthly Money Report Card in {style}.",
                    },
                    {
                        "role": "user",
                        "content": (
                            f"Total spent: ₹{int(budget['spent_month_total'])}. Convenience Tax: ₹{int(budget['convenience_tax_month'])}. "
                            f"Impulse spend: ₹{int(budget['impulse_spend_month'])}. Top categories: {top_cats}. "
                            f"Claimed savings: ₹{int(user.total_claimed_savings)}."
                        ),
                    },
                ],
                max_tokens=220,
            )
            if res["content"]:
                roast_text = res["content"]
                model_used = res["model"]
        except Exception:
            pass

    audio_roast = None
    if include_audio_roast and use_sarvam and sarvam_gateway.is_configured:
        try:
            audio_roast = await sarvam_gateway.text_to_speech(
                roast_text, language_code=user.preferred_language, persona=user.persona
            )
        except Exception:
            pass

    csv_content = build_annotated_csv(expenses)
    html_body = build_annotated_html_email(user, expenses, budget, roast_text)

    # Attempt real SMTP delivery if configured in .env; otherwise return preview_ready cleanly!
    settings = get_settings()
    delivery_mode = "preview_ready"
    delivery_note = "SMTP not configured in .env — full HTML email preview & CSV download generated below!"

    if settings.smtp_configured and settings.is_demo_email(user.email):
        delivery_note = "Shared demo accounts get a preview only (no email is sent). HTML preview & CSV ready below."
    elif settings.smtp_configured:
        try:
            msg = MIMEMultipart("mixed")
            msg["Subject"] = f"Kanjoos-e-Azam Annotated Spending Statement — ₹{int(budget['spent_month_total'])}"
            msg["From"] = settings.smtp_from_email or settings.smtp_user
            msg["To"] = recipient_email
            msg.attach(MIMEText(html_body, "html", "utf-8"))
            att = MIMEApplication(csv_content.encode("utf-8"), Name="kanjoos_annotated_statement.csv")
            att["Content-Disposition"] = 'attachment; filename="kanjoos_annotated_statement.csv"'
            msg.attach(att)

            with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=15) as srv:
                srv.starttls()
                srv.login(settings.smtp_user, settings.smtp_password)
                srv.send_message(msg)
            delivery_mode = "smtp_sent"
            delivery_note = f"Annotated HTML statement + CSV emailed to {recipient_email}!"
        except Exception as exc:
            delivery_mode = "preview_ready"
            delivery_note = f"SMTP delivery failed ({exc}) — HTML preview & CSV ready for direct download."

    return {
        "recipient_email": recipient_email,
        "delivery_mode": delivery_mode,
        "delivery_note": delivery_note,
        "expense_count": len(expenses),
        "roast_text": roast_text,
        "model_used": model_used,
        "audio_roast": audio_roast,
        "csv_content": csv_content,
        "html_preview": html_body,
    }


def audit_bank_csv_with_purposes(csv_text: str, known_expenses: list[Expense]) -> dict[str, Any]:
    """Cross-reference cryptic bank CSV rows against Kanjoos purpose descriptions."""
    reader = csv.DictReader(io.StringIO(csv_text.strip()))
    matched: list[dict[str, Any]] = []
    unmatched: list[dict[str, Any]] = []
    total_debits = 0.0
    used_expense_ids: set[int] = set()  # each logged expense explains at most one bank row
    headers = {str(h).strip().lower() for h in (reader.fieldnames or [])}
    debit_col = "debit" if "debit" in headers else ("withdrawal" if "withdrawal" in headers else None)

    for row in reader:
        low_row = {str(k).strip().lower(): str(v or "").strip() for k, v in row.items()}
        narration = low_row.get("description") or low_row.get("narration") or low_row.get("particulars") or low_row.get("merchant") or "Bank Txn"
        # With a Debit/Withdrawal column, an empty cell means a credit row: never fall back to Amount.
        amt_raw = low_row.get(debit_col, "") if debit_col else (low_row.get("amount") or "0")
        if not amt_raw:
            continue
        amt_clean = amt_raw.replace(",", "").replace("₹", "").replace("INR", "").strip()
        try:
            amt = float(amt_clean)
        except ValueError:
            continue
        if amt <= 0:
            continue
        total_debits += amt

        # Match against Kanjoos logged expenses by amount (±₹2) and merchant keyword overlap
        best_match = None
        for exp in known_expenses:
            if id(exp) in used_expense_ids:
                continue
            if abs(exp.amount - amt) <= 2.0 or abs(exp.user_share_amount - amt) <= 2.0:
                if any(tok in narration.lower() for tok in exp.merchant.lower().split() if len(tok) >= 3) or abs(exp.amount - amt) < 0.01:
                    best_match = exp
                    used_expense_ids.add(id(exp))
                    break

        if best_match:
            matched.append(
                {
                    "bank_narration": narration,
                    "amount_inr": round(amt, 2),
                    "annotated_merchant": best_match.merchant,
                    "annotated_purpose": best_match.description or f"{best_match.category} ({best_match.intent_tier})",
                    "intent_tier": best_match.intent_tier,
                }
            )
        else:
            unmatched.append({"bank_narration": narration, "amount_inr": round(amt, 2), "status": "needs_purpose_tag"})

    return {
        "total_bank_debits_inr": round(total_debits, 2),
        "matched_with_purpose_count": len(matched),
        "unannotated_bank_rows_count": len(unmatched),
        "matched_rows": matched,
        "unannotated_rows": unmatched,
    }
