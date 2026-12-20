"""VoiceBeat - STT wrapper + LLM structured extraction + deterministic mock fallback.

Offline-safe by design: with zero environment variables set, every function here
returns a valid, realistic result. The demo never hard-fails on a missing key.

Public API:
    transcribe(audio_bytes, filename) -> str
    extract(transcript)               -> dict matching the frozen Visit contract
    stt_mode()                        -> "live" | "mock"
    llm_mode()                        -> "live" | "mock"
"""

from __future__ import annotations

import json
import logging
import os
import re
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

import requests
from dotenv import load_dotenv

# Real environment variables win over backend/.env.
load_dotenv(Path(__file__).parent / ".env")

logger = logging.getLogger("uvicorn.error")

# India Standard Time is a fixed UTC+5:30 offset with no DST, so we hardcode it
# rather than depend on the tz database being present on Windows.
IST = timezone(timedelta(hours=5, minutes=30))

SARVAM_API_KEY = os.getenv("SARVAM_API_KEY", "").strip()
OPENAI_API_KEY = os.getenv("OPENAI_API_KEY", "").strip()
# "openai" or "sarvam" picks which is tried first; "mock" forces mock STT.
STT_PROVIDER = os.getenv("STT_PROVIDER", "").strip().lower()

# Fix 2: the old v2 model id is retired. Current values are "saaras:v4"
# (default, recommended) and "saaras:v3" (legacy).
SARVAM_MODEL = os.getenv("SARVAM_MODEL", "").strip() or "saaras:v4"
# Fix 3: this is a Hinglish product, so let Sarvam auto-detect rather than
# forcing Hindi. "unknown" is Sarvam's documented auto-detect value.
SARVAM_LANGUAGE_CODE = os.getenv("SARVAM_LANGUAGE_CODE", "").strip() or "unknown"
# Fix 5: Sarvam's sync REST endpoint is documented for clips under 30s; longer
# audio belongs on their Batch API. Judge by byte size rather than decoding.
try:
    SARVAM_MAX_BYTES = int(os.getenv("SARVAM_MAX_BYTES", "") or 600000)
except ValueError:
    SARVAM_MAX_BYTES = 600000

SARVAM_STT_URL = "https://api.sarvam.ai/speech-to-text"
OPENAI_STT_URL = "https://api.openai.com/v1/audio/transcriptions"
OPENAI_CHAT_URL = "https://api.openai.com/v1/chat/completions"

HTTP_TIMEOUT = 25

MOCK_TRANSCRIPT = (
    "Aaj Sharma ji ki dukaan pe gaya tha. Unhone 20 cartons classic SKU maange hain. "
    "Naye trade scheme ke baare mein bhi poocha, kaafi interested lag rahe the. "
    "Payment Friday tak kar denge bola unhone. Mujhe dispatch confirm karna hai "
    "aur scheme ka PDF bhejna hai."
)


def today_ist() -> date:
    """Today's date in Asia/Kolkata."""
    return datetime.now(IST).date()


def is_iso_date(value: Any) -> bool:
    """True only for a real calendar date written as YYYY-MM-DD."""
    if not isinstance(value, str) or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", value):
        return False
    try:
        date.fromisoformat(value)
    except ValueError:
        return False
    return True


def stt_mode() -> str:
    if STT_PROVIDER == "mock":
        return "mock"
    return "live" if (SARVAM_API_KEY or OPENAI_API_KEY) else "mock"


def llm_mode() -> str:
    return "live" if OPENAI_API_KEY else "mock"


# ==========================================================================
# 1. Speech to text
# ==========================================================================
class TranscriptionError(Exception):
    """Every configured speech-to-text provider failed."""


# Fix 4: Safari and every iOS browser hand us .mp4/.m4a, not .webm. Sending the
# wrong Content-Type makes providers reject otherwise valid audio.
AUDIO_MIME_TYPES = {
    ".webm": "audio/webm",
    ".mp4": "audio/mp4",
    ".m4a": "audio/mp4",
    ".mp3": "audio/mpeg",
    ".wav": "audio/wav",
    ".ogg": "audio/ogg",
}


def audio_mime_type(filename: str) -> str:
    """MIME type for an audio filename, by extension."""
    return AUDIO_MIME_TYPES.get(Path(filename or "").suffix.lower(), "application/octet-stream")


def transcribe(audio_bytes: bytes, filename: str) -> str:
    """Transcribe Hinglish audio, trying each configured provider in turn.

    The canned transcript is only ever returned in mock mode. In live mode a
    failure raises TranscriptionError, so we never invent a visit. Returns ""
    if a provider worked but heard no speech.
    """
    if stt_mode() == "mock":
        return MOCK_TRANSCRIPT

    providers = []
    if SARVAM_API_KEY:
        # Fix 5: oversized clips exceed Sarvam's sync endpoint; go straight to Whisper.
        if len(audio_bytes) > SARVAM_MAX_BYTES:
            logger.info(
                "Audio is %d bytes (> SARVAM_MAX_BYTES=%d); skipping Sarvam.",
                len(audio_bytes), SARVAM_MAX_BYTES,
            )
        else:
            providers.append(_try_sarvam)
    if OPENAI_API_KEY:
        providers.append(_try_whisper)
    if STT_PROVIDER == "openai":
        providers.reverse()

    heard_silence = False
    for provider in providers:
        text = provider(audio_bytes, filename)
        if text:
            return text
        if text is not None:
            heard_silence = True

    if heard_silence:
        return ""
    raise TranscriptionError("Could not transcribe the audio. Please try again.")


def _try_sarvam(audio_bytes: bytes, filename: str) -> Optional[str]:
    try:
        resp = requests.post(
            SARVAM_STT_URL,
            headers={"api-subscription-key": SARVAM_API_KEY},
            files={"file": (filename, audio_bytes, audio_mime_type(filename))},
            data={"model": SARVAM_MODEL, "language_code": SARVAM_LANGUAGE_CODE},
            timeout=HTTP_TIMEOUT,
        )
        resp.raise_for_status()
        return resp.json()["transcript"].strip()
    except Exception as exc:
        logger.warning("Sarvam STT failed: %s", exc)
        return None


def _try_whisper(audio_bytes: bytes, filename: str) -> Optional[str]:
    try:
        resp = requests.post(
            OPENAI_STT_URL,
            headers={"Authorization": f"Bearer {OPENAI_API_KEY}"},
            files={"file": (filename, audio_bytes, audio_mime_type(filename))},
            data={"model": "whisper-1"},
            timeout=HTTP_TIMEOUT,
        )
        resp.raise_for_status()
        return resp.json()["text"].strip()
    except Exception as exc:
        logger.warning("Whisper STT failed: %s", exc)
        return None


# ==========================================================================
# 2. Structured extraction
# ==========================================================================
EXTRACTION_SCHEMA_PROMPT = """You extract structured FMCG sales-visit reports from Hinglish voice-note transcripts.

Return ONLY a JSON object with exactly these keys and types:
  shop_name: string
  products_discussed: array of strings
  order_summary: string
  promises: array of strings
  next_steps: array of strings
  follow_up_date: string in YYYY-MM-DD format
  whatsapp_draft: string, Hinglish, polite, under 400 chars, starting "Namaste <name> ji,"

Rules:
- Never return null. Use "" for empty strings and [] for empty arrays.
- follow_up_date must be a real date. Resolve relative words against TODAY.
- Keep Hinglish phrasing natural in whatsapp_draft."""


def extract(transcript: str) -> Dict[str, Any]:
    """Transcript -> the extractable Visit fields.

    Returns a dict with exactly: shop_name, products_discussed, order_summary,
    promises, next_steps, follow_up_date, whatsapp_draft.
    (id/transcript/is_due_today are added by main.py.)
    """
    if OPENAI_API_KEY:
        result = _try_llm_extract(transcript)
        if result:
            return result
    return rule_based_extract(transcript)


def _try_llm_extract(transcript: str) -> Optional[Dict[str, Any]]:
    try:
        resp = requests.post(
            OPENAI_CHAT_URL,
            headers={
                "Authorization": f"Bearer {OPENAI_API_KEY}",
                "Content-Type": "application/json",
            },
            json={
                "model": "gpt-4o-mini",
                "response_format": {"type": "json_object"},
                "temperature": 0,
                "messages": [
                    {
                        "role": "system",
                        "content": f"{EXTRACTION_SCHEMA_PROMPT}\n\nTODAY is {today_ist().isoformat()}.",
                    },
                    {"role": "user", "content": transcript},
                ],
            },
            timeout=HTTP_TIMEOUT,
        )
        resp.raise_for_status()
        raw = resp.json()["choices"][0]["message"]["content"]
        return _coerce(json.loads(raw), transcript)
    except Exception:
        return None


def _coerce(data: Dict[str, Any], transcript: str) -> Dict[str, Any]:
    """Force an LLM response into contract-safe types. Never null, never missing."""
    fallback = rule_based_extract(transcript)

    def as_str(key: str) -> str:
        v = data.get(key)
        return v.strip() if isinstance(v, str) and v.strip() else ""

    def as_list(key: str) -> List[str]:
        v = data.get(key)
        if isinstance(v, list):
            return [str(x).strip() for x in v if str(x).strip()]
        return []

    follow_up = as_str("follow_up_date")
    if not is_iso_date(follow_up):
        follow_up = fallback["follow_up_date"]

    return {
        "shop_name": as_str("shop_name") or fallback["shop_name"],
        "products_discussed": as_list("products_discussed"),
        "order_summary": as_str("order_summary"),
        "promises": as_list("promises"),
        "next_steps": as_list("next_steps"),
        "follow_up_date": follow_up,
        "whatsapp_draft": (as_str("whatsapp_draft") or fallback["whatsapp_draft"])[:400],
    }


# ==========================================================================
# 3. Deterministic rule-based Hinglish extractor (the always-works path)
# ==========================================================================
WEEKDAYS = {
    "monday": 0, "somvar": 0,
    "tuesday": 1, "mangalvar": 1,
    "wednesday": 2, "budhvar": 2,
    "thursday": 3, "guruvar": 3,
    "friday": 4, "shukravar": 4,
    "saturday": 5, "shanivar": 5,
    "sunday": 6, "ravivar": 6,
}

UNIT_WORDS = r"(?:cartons?|petiyaa?n|peti|box(?:es)?|cases?)\b"

# Words that can precede "dukaan"/"store" without being the shop's name.
NOT_SHOP_NAMES = {
    "unki", "unka", "unke", "inki", "inka", "inke", "uski", "uska", "uske", "iski", "iska", "iske",
    "meri", "mera", "mere", "apni", "apna", "apne", "hamari", "hamara", "hamare",
    "the", "this", "that", "his", "her", "their", "our",
    "badi", "bada", "chhoti", "choti", "nayi", "naya", "purani", "purana",
    "kirana", "general", "wali", "wala", "aur", "paas",
}


def _has(text: str, *patterns: str) -> bool:
    """Whole-word match, so "basically" does not count as "call"."""
    return re.search(rf"\b(?:{'|'.join(patterns)})\b", text) is not None


def _due_today(text: str) -> bool:
    """True if "aaj" is a deadline ("aaj shaam tak"), not just the day of the visit."""
    return re.search(
        r"\b(?:aaj|today)\s+(?:hi|shaam|sham|raat|tak|evening)\b"
        r"|\b(?:by|before)\s+today\b"
        r"|\b(?:aaj|today)\s+(?:\w+\s+){0,3}(?:denge|dega|degi|dunga|karenge|karega|karegi|karna|bhejna)\b",
        text,
    ) is not None


def rule_based_extract(transcript: str) -> Dict[str, Any]:
    text = transcript.lower()

    contact = _extract_contact(transcript)
    shop_name = _extract_shop_name(transcript, contact)
    products = _extract_products(text)
    order_summary = _extract_order_summary(text)
    promises = _extract_promises(text)
    next_steps = _extract_next_steps(text)
    follow_up_date = _extract_follow_up_date(text)

    return {
        "shop_name": shop_name,
        "products_discussed": products,
        "order_summary": order_summary,
        "promises": promises,
        "next_steps": next_steps,
        "follow_up_date": follow_up_date,
        "whatsapp_draft": _build_whatsapp_draft(
            contact, order_summary, promises, next_steps
        ),
    }


def _extract_contact(transcript: str) -> str:
    """'Sharma ji ki dukaan' -> 'Sharma'."""
    m = re.search(r"\b([A-Z][a-zA-Z]{2,})\s+ji\b", transcript)
    if m:
        return m.group(1)
    m = re.search(r"\b([a-zA-Z]{3,})\s+ji\b", transcript, re.I)
    if m:
        return m.group(1).title()
    return ""


def _extract_shop_name(transcript: str, contact: str) -> str:
    # "Verma ji ke kirana store" -> "Verma Kirana Store"
    m = re.search(
        r"\b([A-Za-z]{3,})\s+ji\s+k[aei]\s+(general store|kirana store|kirana|traders)\b",
        transcript,
        re.I,
    )
    if m:
        return f"{m.group(1).title()} {m.group(2).title()}"

    for m in re.finditer(
        r"\b([A-Za-z]{3,})\s+(general store|kirana store|kirana|traders|store|dukaan|shop)\b",
        transcript,
        re.I,
    ):
        if m.group(1).lower() not in NOT_SHOP_NAMES:
            return f"{m.group(1).title()} {m.group(2).title()}"
    if contact:
        return f"{contact} General Store"
    return "Unknown Shop"


def _extract_products(text: str) -> List[str]:
    products: List[str] = []

    for m in re.finditer(rf"(\d+)\s*({UNIT_WORDS})\s*([a-z]+(?:\s+[a-z]+)?)?", text):
        qty, unit, tail = m.group(1), m.group(2), (m.group(3) or "").strip()
        noise = {"ka", "ki", "ke", "maange", "order", "chahiye", "diya", "hain", "hai", "bhi", "aur"}
        tail_words = [w for w in tail.split() if w not in noise]
        descriptor = " ".join(tail_words[:2]).strip()
        descriptor = re.sub(r"\bsku\b", "SKU", descriptor)
        label = f"{qty} {unit} {descriptor}".strip() if descriptor else f"{qty} {unit}"
        if label not in products:
            products.append(label)

    if "scheme" in text and "New trade scheme" not in products:
        products.append("New trade scheme")
    if _has(text, "samples?"):
        products.append("Product samples")

    return products


def _extract_order_summary(text: str) -> str:
    m = re.search(rf"(\d+)\s*({UNIT_WORDS})", text)
    if not m:
        return ""
    unit = "cartons" if m.group(2).startswith(("carton", "peti")) else m.group(2)
    return f"{m.group(1)} {unit} requested"


def _extract_promises(text: str) -> List[str]:
    promises: List[str] = []

    money = re.search(r"(?:rs\.?|rupees?|₹)\s*([\d,]+)|([\d,]{4,})\s*(?:ka|rupees?)", text)
    pending = _has(text, "udhaar", "baa?ki", "pending", "balance")

    for word in WEEKDAYS:
        if _has(text, word) and _has(text, "payments?", "paisa", "paise", "pay", "clear", "de denge"):
            promises.append(f"Payment by {word.title()}")
            break
    else:
        if _has(text, "payments?", "paisa", "paise", r"clear kar\w*"):
            if _due_today(text):
                promises.append("Payment to be cleared today")
            elif _has(text, "kal", "tomorrow"):
                promises.append("Payment to be cleared tomorrow")
            else:
                promises.append("Payment promised")

    if pending:
        amount = ""
        if money:
            amount = (money.group(1) or money.group(2) or "").strip()
        promises.append(
            f"Pending dues of Rs {amount} to be cleared" if amount else "Pending dues to be cleared"
        )

    return promises


def _extract_next_steps(text: str) -> List[str]:
    steps: List[str] = []
    if _has(text, r"dispatch\w*", r"deliver\w*", r"bhej\w*"):
        steps.append("Confirm dispatch")
    if _has(text, "schemes?", "pdf"):
        steps.append("Send scheme PDF")
    if _has(text, "calls?", "phone", r"baat kar\w*"):
        steps.append("Call to confirm")
    if _has(text, "dobara", "next visit", "phir aana", "visit karna"):
        steps.append("Schedule follow-up visit")
    return steps


def _extract_follow_up_date(text: str) -> str:
    """Resolve Hinglish relative dates. Default: today + 2 days. Never empty."""
    today = today_ist()

    # Named weekdays win: "aaj ... Payment Friday tak" means Friday, not today.
    # The "aaj" there describes the visit, not the follow-up.
    for word, idx in WEEKDAYS.items():
        if re.search(rf"\b{word}\b", text):
            ahead = (idx - today.weekday()) % 7 or 7
            return (today + timedelta(days=ahead)).isoformat()

    if re.search(r"\b(parso|day after)\b", text):
        return (today + timedelta(days=2)).isoformat()
    if re.search(r"\b(next week|agle hafte|agle week)\b", text):
        return (today + timedelta(days=7)).isoformat()
    if re.search(r"\b(kal|tomorrow)\b", text):
        return (today + timedelta(days=1)).isoformat()
    if _due_today(text):
        return today.isoformat()

    return (today + timedelta(days=2)).isoformat()


def _build_whatsapp_draft(
    contact: str, order_summary: str, promises: List[str], next_steps: List[str]
) -> str:
    name = contact if contact else "Sir"
    parts = [f"Namaste {name} ji,"]

    if order_summary:
        parts.append(f"aapka order ({order_summary.replace(' requested', '')}) note kar liya hai.")
    else:
        parts.append("aaj ki mulaqat ke liye dhanyawad.")

    if promises:
        parts.append(f"{promises[0]} - confirm kar dijiyega.")
    if next_steps:
        parts.append(f"Main {next_steps[0].lower()} kar deta hoon.")

    parts.append("Koi bhi zarurat ho to bataiyega. Dhanyawad!")
    return " ".join(parts)[:400]
