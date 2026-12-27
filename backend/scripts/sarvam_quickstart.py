"""Minimal official Sarvam AI SDK quickstart verification script.

Reads SARVAM_API_KEY from the repository root .env (never hardcoded or printed)
and runs a single chat completion using `sarvam-105b-conversations`.
"""

from __future__ import annotations

import os
from pathlib import Path
from dotenv import load_dotenv
from sarvamai import SarvamAI


def main() -> None:
    env_path = Path(__file__).resolve().parents[2] / ".env"
    load_dotenv(env_path)

    api_key = os.environ.get("SARVAM_API_KEY", "").strip().strip('"').strip("'")
    if not api_key:
        raise SystemExit("SARVAM_API_KEY is missing in .env. Please paste your key into .env and re-run.")

    client = SarvamAI(api_subscription_key=api_key)
    response = client.chat.completions(
        model="sarvam-105b-conversations",
        messages=[
            {
                "role": "system",
                "content": "You are Kanjoos-e-Azam, a witty Indian daily expense buddy. Reply in one crisp Hinglish sentence.",
            },
            {
                "role": "user",
                "content": "Bhai, maine raat ke 11:45 PM pe Blinkit se 240 rupaye ka chips aur cold drink mangwaya.",
            },
        ],
        max_tokens=120,
    )
    print(response.choices[0].message.content)


if __name__ == "__main__":
    main()
