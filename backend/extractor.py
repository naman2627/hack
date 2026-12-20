"""VoiceCRM - speech to text, then transcript to visit report.

SARVAM_API_KEY alone runs both steps. OPENAI_API_KEY is an optional backup for both.
With no key, transcripts (the sample notes) still work through the rules in part 3,
but recordings raise TranscriptionError: a report is never invented for real audio.

Public API:
    transcribe(audio_bytes, filename) -> str
    extract(transcript)               -> dict of the report fields in CONTRACT.md
    stt_mode()                        -> "live" | "mock" | "off"
    llm_mode()                        -> "live" | "mock"
"""

from __future__ import annotations

import array
import io
import json
import logging
import mimetypes
import os
import re
import wave
from concurrent.futures import ThreadPoolExecutor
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

SARVAM_STT_URL = "https://api.sarvam.ai/speech-to-text"
SARVAM_CHAT_URL = "https://api.sarvam.ai/v1/chat/completions"
OPENAI_STT_URL = "https://api.openai.com/v1/audio/transcriptions"
OPENAI_CHAT_URL = "https://api.openai.com/v1/chat/completions"

# Overridable because providers retire model names.
SARVAM_MODEL = os.getenv("SARVAM_MODEL", "").strip() or "saaras:v4"
SARVAM_LANGUAGE_CODE = os.getenv("SARVAM_LANGUAGE_CODE", "").strip() or "hi-IN"
SARVAM_CHAT_MODEL = os.getenv("SARVAM_CHAT_MODEL", "").strip() or "sarvam-105b"
OPENAI_STT_MODEL = os.getenv("OPENAI_STT_MODEL", "").strip() or "whisper-1"
OPENAI_CHAT_MODEL = os.getenv("OPENAI_CHAT_MODEL", "").strip() or "gpt-4o-mini"

# Two steps with two providers each must finish inside the frontend's 90 s limit.
HTTP_TIMEOUT = 20

# Sarvam accepts at most 30 s of audio per request.
MAX_CHUNK_SECONDS = 28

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
    return "live" if (SARVAM_API_KEY or OPENAI_API_KEY) else "off"


def llm_mode() -> str:
    return "live" if (SARVAM_API_KEY or OPENAI_API_KEY) else "mock"


# ==========================================================================
# 1. Speech to text
# ==========================================================================
class TranscriptionError(Exception):
    """The audio could not be turned into text. The message is shown to the rep."""


class ExtractionError(Exception):
    """The transcript could not be turned into a report. Shown to the rep."""


class NotAVisitError(Exception):
    """The note has nothing about a shop visit. Shown to the rep."""

    def __init__(self) -> None:
        super().__init__(
            "This note does not describe a shop visit. Say the shop, the order and the payment."
        )


def transcribe(audio_bytes: bytes, filename: str) -> str:
    """Transcribe Hinglish audio, trying each configured provider in turn.

    The canned transcript is only returned when STT_PROVIDER=mock. Returns "" if a
    provider worked but heard no speech.
    """
    mode = stt_mode()
    if mode == "mock":
        return MOCK_TRANSCRIPT
    if mode == "off":
        raise TranscriptionError(
            "Recordings need a speech key. Add SARVAM_API_KEY to backend/.env, then try again."
        )

    providers = []
    if SARVAM_API_KEY:
        providers.append(_sarvam_stt)
    if OPENAI_API_KEY:
        providers.append(_openai_stt)
    if STT_PROVIDER == "openai":
        providers.reverse()

    heard_silence = False
    reason = ""
    for provider in providers:
        try:
            text = provider(audio_bytes, filename)
        except Exception as exc:
            logger.warning("%s failed: %s", provider.__name__, _describe(exc))
            reason = reason or _reason(exc)
            continue
        if text:
            return text
        heard_silence = True

    if heard_silence:
        return ""
    raise TranscriptionError(reason or "Could not transcribe the audio. Please try again.")


def _describe(exc: Exception) -> str:
    """The provider's own explanation, for the server log."""
    response = getattr(exc, "response", None)
    return f"{exc} {response.text[:300]}" if response is not None else str(exc)


def _reason(exc: Exception) -> str:
    """What the rep can do about a provider error, or "" if nothing specific."""
    status = getattr(getattr(exc, "response", None), "status_code", None)
    if status in (401, 403):
        return "The API key was rejected. Check the keys in backend/.env."
    if status in (402, 429):
        return "The API credits or rate limit are used up. Check the provider's dashboard."
    return ""


def _audio_part(audio_bytes: bytes, filename: str) -> Dict[str, Any]:
    # mimetypes calls .webm and .mp4 video, but browsers record audio into them.
    mime = (mimetypes.guess_type(filename)[0] or "audio/webm").replace("video/", "audio/")
    return {"file": (filename, audio_bytes, mime)}


def _sarvam_stt(audio_bytes: bytes, filename: str) -> str:
    chunks = _split_wav(audio_bytes)
    if len(chunks) == 1:
        return _sarvam_stt_chunk(chunks[0], filename)
    with ThreadPoolExecutor(max_workers=4) as pool:
        texts = pool.map(lambda chunk: _sarvam_stt_chunk(chunk, filename), chunks)
        return " ".join(text for text in texts if text)


def _sarvam_stt_chunk(audio_bytes: bytes, filename: str) -> str:
    resp = requests.post(
        SARVAM_STT_URL,
        headers={"api-subscription-key": SARVAM_API_KEY},
        files=_audio_part(audio_bytes, filename),
        data={"model": SARVAM_MODEL, "mode": "codemix", "language_code": SARVAM_LANGUAGE_CODE},
        timeout=HTTP_TIMEOUT,
    )
    resp.raise_for_status()
    return (resp.json()["transcript"] or "").strip()


def _openai_stt(audio_bytes: bytes, filename: str) -> str:
    resp = requests.post(
        OPENAI_STT_URL,
        headers={"Authorization": f"Bearer {OPENAI_API_KEY}"},
        files=_audio_part(audio_bytes, filename),
        data={"model": OPENAI_STT_MODEL},
        timeout=HTTP_TIMEOUT,
    )
    resp.raise_for_status()
    return (resp.json()["text"] or "").strip()


def _split_wav(audio_bytes: bytes) -> List[bytes]:
    """Cut a long 16-bit mono WAV (what the frontend sends) at its quiet moments.

    Anything else is returned whole.
    """
    try:
        with wave.open(io.BytesIO(audio_bytes)) as source:
            if source.getsampwidth() != 2 or source.getnchannels() != 1:
                return [audio_bytes]
            rate = source.getframerate()
            samples = array.array("h", source.readframes(source.getnframes()))
    except (wave.Error, EOFError, ValueError):
        return [audio_bytes]

    limit = MAX_CHUNK_SECONDS * rate
    if len(samples) <= limit:
        return [audio_bytes]

    window = rate // 5
    chunks = []
    start = 0
    while len(samples) - start > limit:
        # The quietest 0.2 s within the last 8 s, so words are not cut in half.
        cut = min(
            range(start + limit - 8 * rate, start + limit - window, window),
            key=lambda i: sum(map(abs, samples[i : i + window])),
        ) + window // 2
        chunks.append(samples[start:cut])
        start = cut
    chunks.append(samples[start:])
    return [_wav_bytes(chunk, rate) for chunk in chunks]


def _wav_bytes(samples: array.array, rate: int) -> bytes:
    buffer = io.BytesIO()
    with wave.open(buffer, "wb") as out:
        out.setnchannels(1)
        out.setsampwidth(2)
        out.setframerate(rate)
        out.writeframes(samples.tobytes())
    return buffer.getvalue()


# ==========================================================================
# 2. Structured extraction
# ==========================================================================
SENTIMENTS = ("Positive", "Neutral", "At-Risk")

EXTRACTION_PROMPT = """You turn a field sales rep's voice note about a shop visit into a report for an FMCG distributor's CRM. The note is Hinglish and may mix Devanagari and Roman script.

Write every field in Roman script and simple English, except whatsapp_draft. Use only what the note says: never guess an amount, date, product or name. Use null (or an empty array) for anything not mentioned.

- client_name: the shop's name, e.g. "Sharma Kirana Store". If only the owner is named, use that, e.g. "Sharma ji".
- visit_summary: one sentence under 20 words: the order, the payment and any problem, leaving out whatever the note does not mention.
- discussed: short points that were talked about, apart from the order and payment themselves.
- order_items: everything that was ordered, with quantities, in one string, e.g. "40 cartons Maggi, 5 boxes Vim". If visit_summary mentions an order, this must too.
- payment_amount: rupees promised or received, as a whole number ("pandrah hazaar" is 15000, "dedh lakh" is 150000). Do not calculate it from prices.
- payment_due_date: when the payment was promised.
- payment_received: true only if the note says this payment has already been received or collected ("paise mil gaye", "payment de diya"). False if it is promised, pending or still to be collected.
- next_steps: everything the rep or distributor must do, including calls, documents to send and the next visit. If the note has an order, include delivering it; if it has none, do not mention delivery. Never add a step "if applicable". Each is a short action with its due_date, or null if the note gives no date for it.
- risk_alert: a short reason this shop or payment could be lost, such as a competitor's cheaper rate, a complaint or overdue dues. Otherwise null.
- sentiment: "At-Risk" if there is a risk_alert, "Positive" if the shopkeeper was clearly happy or ordering gladly, otherwise "Neutral".
- whatsapp_draft: a polite message to the shopkeeper in Roman-script Hinglish, under 400 characters, starting "Namaste <name> ji,". Confirm the order and payment. Never mention the risk or internal notes.
- is_visit_note: true if the note mentions any shop, shopkeeper, order, payment, delivery or visit, even briefly or if nothing was sold. False only for a greeting, a mic test or unrelated talk.

Write each date exactly as one of: today, tomorrow, day after tomorrow, monday, tuesday, wednesday, thursday, friday, saturday, sunday, next week, in <number> days. Only for a calendar date such as "25 tarikh" use YYYY-MM-DD. Do not convert weekdays to calendar dates."""

VISIT_WORDS = re.compile(
    r"\d|\b(?:dukaa?n|shop|store|traders|agency|kirana|malik|order|payment|paisa|paise|udhaar|carton|peti"
    r"|box|delivery|dispatch|stock|maal|scheme)"
    r"|दुकान|शॉप|स्टोर|ट्रेडर्स|एजेंसी|किराना|मालिक|ऑर्डर|आर्डर|पेमेंट|पैस|उधार|कार्टन|पेटी|डिलीवरी|स्टॉक|माल|स्कीम",
    re.I,
)

MONEY_WORDS = re.compile(
    r"\bpa(?:y|id|is)|udhaar|\bdues?\b|pending|baa?ki|₹|rupee|rupaye|पेमेंट|पैस|उधार|बाकी|बकाया|रुपय", re.I
)

INVENTED_DELIVERY = re.compile(r"\bdeliver.*\border|\bif (?:applicable|any)\b|^deliver (?:the )?goods\b", re.I)

_TEXT = {"type": ["string", "null"]}


def _object(**properties: Any) -> Dict[str, Any]:
    return {
        "type": "object",
        "properties": properties,
        "required": list(properties),
        "additionalProperties": False,
    }


REPORT_SCHEMA = _object(
    client_name=_TEXT,
    visit_summary={"type": "string"},
    discussed={"type": "array", "items": {"type": "string"}},
    order_items=_TEXT,
    payment_amount={"type": ["integer", "null"]},
    payment_due_date=_TEXT,
    payment_received={"type": "boolean"},
    next_steps={"type": "array", "items": _object(action={"type": "string"}, due_date=_TEXT)},
    risk_alert=_TEXT,
    sentiment={"type": "string", "enum": list(SENTIMENTS)},
    whatsapp_draft={"type": "string"},
    is_visit_note={"type": "boolean"},
)


def extract(transcript: str) -> Dict[str, Any]:
    """Transcript -> the report fields. main.py adds id, timestamp, transcript, is_due_today."""
    # Speech models hear a stray "haan" in silence, and report models then invent a visit.
    if len(transcript.split()) < 3:
        raise NotAVisitError

    providers = []
    if SARVAM_API_KEY:
        providers.append(_sarvam_chat)
    if OPENAI_API_KEY:
        providers.append(_openai_chat)

    reason = ""
    for provider in providers:
        try:
            return _finish(json.loads(provider(transcript)), transcript)
        except NotAVisitError:
            raise
        except Exception as exc:
            logger.warning("%s failed: %s", provider.__name__, _describe(exc))
            reason = reason or _reason(exc)

    # The rules only read Roman script, so on Hindi script they would return a blank report.
    if re.search(r"[\u0900-\u097F]", transcript):
        raise ExtractionError(reason or "Could not build the report from this note. Please try again.")
    return rule_based_extract(transcript)


def _resolve_date(value: Any) -> Optional[str]:
    """Turn the model's day word into a date. Models miscount days, so code does it."""
    if not isinstance(value, str):
        return None
    word = value.strip().lower()
    if is_iso_date(word):
        return word
    if word == "today":
        return today_ist().isoformat()
    days = re.fullmatch(r"in (\d{1,3}) days?", word)
    if days:
        return (today_ist() + timedelta(days=int(days.group(1)))).isoformat()
    return _date_in(word)


def _chat(url: str, headers: Dict[str, str], transcript: str, **options: Any) -> str:
    resp = requests.post(
        url,
        headers=headers,
        json={
            "response_format": {
                "type": "json_schema",
                "json_schema": {"name": "visit_report", "strict": True, "schema": REPORT_SCHEMA},
            },
            "messages": [
                {
                    "role": "system",
                    "content": f"{EXTRACTION_PROMPT}\n\nToday is {today_ist():%A %Y-%m-%d}.",
                },
                {"role": "user", "content": transcript},
            ],
            **options,
        },
        timeout=HTTP_TIMEOUT,
    )
    resp.raise_for_status()
    return resp.json()["choices"][0]["message"]["content"]


def _sarvam_chat(transcript: str) -> str:
    # Reasoning is on by default; a null effort turns it off, which keeps this quick.
    return _chat(
        SARVAM_CHAT_URL,
        {"api-subscription-key": SARVAM_API_KEY, "Authorization": f"Bearer {SARVAM_API_KEY}"},
        transcript,
        model=SARVAM_CHAT_MODEL,
        reasoning_effort=None,
        temperature=0,
    )


def _openai_chat(transcript: str) -> str:
    return _chat(
        OPENAI_CHAT_URL,
        {"Authorization": f"Bearer {OPENAI_API_KEY}"},
        transcript,
        model=OPENAI_CHAT_MODEL,
    )


def _finish(data: Dict[str, Any], transcript: str) -> Dict[str, Any]:
    """Clean a model's answer and shape it into the report fields."""

    def text(value: Any) -> Optional[str]:
        cleaned = value.strip() if isinstance(value, str) else ""
        return None if cleaned.lower() in ("", "null", "none", "n/a", "not mentioned") else cleaned

    # The model sometimes doubts a real note, so plain evidence in the words overrules it.
    if data.get("is_visit_note") is False and not VISIT_WORDS.search(transcript):
        raise NotAVisitError

    amount = data.get("payment_amount")
    if isinstance(amount, bool) or not isinstance(amount, (int, float)) or amount <= 0:
        amount = None

    due = _resolve_date(data.get("payment_due_date"))

    # Models like to add "promised to pay" to any order. Without a word about money,
    # drop their summary so one is built from the fields instead.
    summary = text(data.get("visit_summary"))
    if summary and not (amount or due or MONEY_WORDS.search(transcript)) and MONEY_WORDS.search(summary):
        summary = None

    order_items = text(data.get("order_items"))
    steps = [
        {"action": text(step.get("action")), "due_date": _resolve_date(step.get("due_date"))}
        for step in data.get("next_steps") or []
        if text(step.get("action"))
    ]
    if not order_items:
        # Models like to add a delivery to every note, even one with nothing to deliver.
        steps = [s for s in steps if not INVENTED_DELIVERY.search(s["action"])]

    risk = text(data.get("risk_alert"))
    sentiment = data.get("sentiment")
    if sentiment not in SENTIMENTS:
        sentiment = "At-Risk" if risk else "Neutral"

    return _report(
        client_name=text(data.get("client_name")),
        visit_summary=summary,
        discussed=[item for item in map(text, data.get("discussed") or []) if item],
        order_items=order_items,
        payment_amount=int(amount) if amount else None,
        payment_due_date=due,
        payment_received=data.get("payment_received") is True,
        next_steps=steps,
        risk_alert=risk,
        sentiment=sentiment,
        whatsapp_draft=text(data.get("whatsapp_draft")),
        contact=_extract_contact(transcript),
    )


def _report(
    *,
    client_name: Optional[str],
    visit_summary: Optional[str],
    discussed: List[str],
    order_items: Optional[str],
    payment_amount: Optional[int],
    payment_due_date: Optional[str],
    payment_received: bool,
    next_steps: List[Dict[str, Optional[str]]],
    risk_alert: Optional[str],
    sentiment: str,
    whatsapp_draft: Optional[str],
    contact: str,
) -> Dict[str, Any]:
    """Assemble the report. Missing info is worked out here so it always matches the fields."""
    missing = [
        label
        for label, value in (
            ("Shop name not mentioned", client_name),
            ("Order not mentioned", order_items),
            ("Payment amount not mentioned", payment_amount),
            ("Payment date not mentioned", payment_due_date or payment_received),
        )
        if not value
    ]
    return {
        "client_name": client_name or "Unknown Shop",
        "visit_summary": visit_summary
        or _build_summary(order_items, payment_amount, payment_due_date, risk_alert),
        "discussed": discussed,
        "promised": {
            "order_items": order_items,
            "payment_amount": payment_amount,
            "payment_due_date": payment_due_date,
        },
        "payment_received": payment_received and bool(payment_amount or payment_due_date),
        "next_steps": next_steps,
        "missing_info": missing,
        "risk_alert": risk_alert,
        "sentiment": sentiment,
        "whatsapp_draft": whatsapp_draft
        or _build_whatsapp_draft(contact, order_items, payment_amount, payment_due_date),
    }


# ==========================================================================
# 3. Rule-based Hinglish extractor, for running without any key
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


def _clauses(text: str) -> List[str]:
    """Split into clauses, so a payment's date is not taken from the delivery's."""
    return [c for c in re.split(r"(?<!\brs)\.(?!\d)|,(?!\d)|[;!?\n]|\b(?:aur|and|lekin|but)\b", text) if c.strip()]


def rule_based_extract(transcript: str) -> Dict[str, Any]:
    text = transcript.lower()
    clauses = _clauses(text)
    contact = _extract_contact(transcript)

    order_items = _extract_order(text)
    amount = _extract_amount(text)
    payment_date = _first_date(clauses, *PAYMENT_WORDS)
    risk = _extract_risk(clauses)

    return _report(
        client_name=_extract_shop_name(transcript, contact),
        visit_summary=None,
        discussed=_extract_discussed(text),
        order_items=order_items,
        payment_amount=amount,
        payment_due_date=payment_date,
        payment_received=_payment_received(clauses),
        next_steps=_extract_next_steps(text, clauses, payment_date),
        risk_alert=risk,
        sentiment=_extract_sentiment(clauses, risk, order_items),
        whatsapp_draft=None,
        contact=contact,
    )


PAYMENT_WORDS = ("payments?", "paisa", "paise", "udhaar", "dues?", r"clear kar\w*", "de denge")
DELIVERY_WORDS = (r"dispatch\w*", r"deliver\w*", r"bhej\w*")
NEGATIONS = ("nahi", "nahin", "no", "not")

# Words after a quantity that are grammar, not part of the product's name.
ORDER_NOISE = {
    "ka", "ki", "ke", "ko", "maange", "maanga", "mange", "order", "chahiye", "diya", "diye", "hain",
    "hai", "bhi", "aur", "and", "bola", "unhone", "liye", "lenge", "bhejna", "kal", "tak",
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
    return ""


def _extract_order(text: str) -> Optional[str]:
    """'20 cartons classic SKU maange hain' -> '20 cartons classic SKU'."""
    items: List[str] = []
    for m in re.finditer(rf"(\d+)\s*({UNIT_WORDS})((?:\s+[a-z]+){{0,3}})", text):
        unit = "cartons" if m.group(2).startswith("peti") else m.group(2)
        product = []
        for word in m.group(3).split():
            if word in ORDER_NOISE:
                if product:
                    break
                continue
            product.append("SKU" if word == "sku" else word)
        item = " ".join([m.group(1), unit, *product])
        if item not in items:
            items.append(item)
    return ", ".join(items) or None


def _extract_amount(text: str) -> Optional[int]:
    m = re.search(r"(\d+(?:\.\d+)?)\s*(hazaa?r|thousand|k|lakhs?)\b", text)
    if m:
        return int(float(m.group(1)) * (100000 if m.group(2).startswith("lakh") else 1000))
    m = re.search(r"(?:\brs\.?|\brupees|₹)\s*(\d[\d,]*)|(\d[\d,]{3,})\s*(?:ka|ki|ke|rs|rupees?|rupaye)\b", text)
    return int((m.group(1) or m.group(2)).replace(",", "")) or None if m else None


def _payment_received(clauses: List[str]) -> bool:
    received = (r"mil ga(?:ya|ye|yi)", r"de di(?:ya|ye)", r"clear kar di(?:ya|ye)", "received", "collected")
    return any(
        _has(c, *received)
        and not _has(c, *NEGATIONS)
        and (_has(c, *PAYMENT_WORDS) or _extract_amount(c) is not None)
        for c in clauses
    )


def _date_in(text: str) -> Optional[str]:
    """Resolve a Hinglish relative date, or None if the text has no date."""
    today = today_ist()

    def after(days: int) -> str:
        return (today + timedelta(days=days)).isoformat()

    # Named weekdays win: "aaj bola Friday tak" means Friday.
    for word, index in WEEKDAYS.items():
        if _has(text, word):
            return after((index - today.weekday()) % 7 or 7)
    if _has(text, "parso", "day after"):
        return after(2)
    if _has(text, "next week", "agle hafte", "agle week"):
        return after(7)
    if _has(text, "kal", "tomorrow"):
        return after(1)
    return today.isoformat() if _due_today(text) else None


def _first_date(clauses: List[str], *words: str) -> Optional[str]:
    """The date in the first clause that mentions one of the words."""
    return next((d for d in (_date_in(c) for c in clauses if _has(c, *words)) if d), None)


def _extract_discussed(text: str) -> List[str]:
    points = []
    if _has(text, "schemes?"):
        points.append("New trade scheme")
    if _has(text, "samples?"):
        points.append("Product samples")
    if _has(text, "stock"):
        points.append("Current stock level")
    if _has(text, "udhaar", "pending", r"baa?ki"):
        points.append("Pending dues")
    return points


def _extract_next_steps(
    text: str, clauses: List[str], payment_date: Optional[str]
) -> List[Dict[str, Optional[str]]]:
    steps = []
    if _has(text, *DELIVERY_WORDS):
        steps.append(("Confirm delivery", _first_date(clauses, *DELIVERY_WORDS)))
    if _has(text, "pdf"):
        steps.append(("Send scheme PDF", None))
    if _has(text, "calls?", "phone", r"baat kar\w*"):
        steps.append(("Call to confirm", _first_date(clauses, "calls?", "phone", r"baat kar\w*")))
    if _has(text, "dobara", "next visit", "phir aana", "visit karna"):
        steps.append(("Visit again", _first_date(clauses, "dobara", "next visit", "phir aana", "visit karna")))
    if payment_date:
        steps.append(("Collect payment", payment_date))
    return [{"action": action, "due_date": due} for action, due in steps]


def _extract_risk(clauses: List[str]) -> Optional[str]:
    signs = (
        ("Competitor offering a better deal", ("competitors?", "sasta", "saste", "cheaper")),
        ("May move to another distributor", (r"d(?:oo|u)sre? distributor", "switch")),
        ("Unhappy with service", ("complaints?", "shikayat", "naraa?z", r"late deliver\w*")),
        ("Old dues still pending", ("udhaar", "overdue")),
    )
    for label, words in signs:
        if any(_has(c, *words) and not _has(c, *NEGATIONS) for c in clauses):
            return label
    return None


def _extract_sentiment(clauses: List[str], risk: Optional[str], order_items: Optional[str]) -> str:
    if risk:
        return "At-Risk"
    happy = ("interested", "khush", "happy", "acc?ha", "badhiya")
    if order_items or any(_has(c, *happy) and not _has(c, *NEGATIONS) for c in clauses):
        return "Positive"
    return "Neutral"


def _rupees(amount: int) -> str:
    """15000 -> '₹15,000', 128000 -> '₹1,28,000'."""
    digits = str(amount)
    head, tail = digits[:-3], digits[-3:]
    head = re.sub(r"(?<=\d)(?=(?:\d\d)+$)", ",", head)
    return f"₹{head},{tail}" if head else f"₹{tail}"


def _day(iso_date: str) -> str:
    """'2026-12-25' -> '25 Dec'."""
    day = date.fromisoformat(iso_date)
    return f"{day.day} {day:%b}"


def _build_summary(
    order_items: Optional[str], amount: Optional[int], due: Optional[str], risk: Optional[str]
) -> str:
    parts = []
    if order_items:
        parts.append(f"Ordered {order_items}")
    if amount or due:
        payment = f"{_rupees(amount)} payment" if amount else "payment"
        parts.append(f"{payment} due {_day(due)}" if due else f"{payment} promised")
    if risk:
        parts.append(risk)
    summary = "; ".join(parts) or "No order or payment discussed"
    return f"{summary[0].upper()}{summary[1:]}."


def _build_whatsapp_draft(
    contact: str, order_items: Optional[str], amount: Optional[int], due: Optional[str]
) -> str:
    parts = [f"Namaste {contact} ji," if contact else "Namaste ji,"]
    if order_items:
        parts.append(f"aapka {order_items} ka order note kar liya hai.")
    else:
        parts.append("aaj milkar accha laga.")
    if amount or due:
        payment = f"{_rupees(amount)} payment" if amount else "Payment"
        parts.append(f"{payment} {_day(due)} ko collect kar lenge." if due else f"{payment} ki date bata dijiyega.")
    parts.append("Dhanyawad!")
    return " ".join(parts)
