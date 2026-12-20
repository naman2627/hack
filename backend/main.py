"""VoiceCRM - FastAPI app and CORS. Visits are kept by store.py. The API is described in CONTRACT.md.

Run:  python -m uvicorn main:app --reload --port 8000
Recordings need a key in backend/.env. Sample notes work without one.
"""

from __future__ import annotations

import json
import logging
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, AsyncIterator, Dict, List, Literal, Optional
from uuid import uuid4

from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi.concurrency import run_in_threadpool
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel
from starlette.exceptions import HTTPException as StarletteHTTPException

from extractor import (
    IST,
    MONEY_WORDS,
    ExtractionError,
    NotAVisitError,
    TranscriptionError,
    extract,
    llm_mode,
    stt_mode,
    today_ist,
    transcribe,
)

import store as visit_store
from store import StoreError, open_store


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    visit_store.check_config()
    load_samples()
    yield


app = FastAPI(title="VoiceCRM API", version="3.0.0", lifespan=lifespan)


# Unhandled errors must be caught here, inside CORSMiddleware. Starlette's own
# handler sits outside it, so browsers would report a CORS failure instead.
@app.middleware("http")
async def catch_unhandled(request: Request, call_next):
    try:
        return await call_next(request)
    except Exception as exc:
        logger.exception("Unhandled error")
        return error_response(500, "INTERNAL_ERROR", f"{type(exc).__name__}: {exc}")


app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

logger = logging.getLogger("uvicorn.error")

SAMPLES_DIR = Path(__file__).parent / "sample_visits"


# ==========================================================================
# Response models - key ORDER here is the key order in every response
# ==========================================================================
class Promised(BaseModel):
    order_items: Optional[str]
    payment_amount: Optional[int]
    payment_due_date: Optional[str]


class NextStep(BaseModel):
    action: str
    due_date: Optional[str]


class Visit(BaseModel):
    id: str
    date: str
    timestamp: str
    client_name: str
    visit_summary: str
    discussed: List[str]
    promised: Promised
    next_steps: List[NextStep]
    missing_info: List[str]
    risk_alert: Optional[str]
    sentiment: Literal["Positive", "Neutral", "At-Risk"]
    is_due_today: bool = False
    whatsapp_draft: str
    done_steps: List[int]
    payment_status: Optional[Literal["Pending", "Overdue", "Cleared"]] = None
    payment_cleared_on: Optional[str]
    transcript: str


class VisitChanges(BaseModel):
    whatsapp_draft: Optional[str] = None
    done_steps: Optional[List[int]] = None
    payment_cleared: Optional[bool] = None


class Sample(BaseModel):
    id: str
    label: str
    transcript: str


# ==========================================================================
# Visits and samples
# ==========================================================================
SAMPLES: List[Sample] = []


# Worked out from the row each time, so they are not saved inside the report.
NOT_IN_REPORT = {"id", "date", "timestamp", "is_due_today", "whatsapp_draft", "done_steps",
                 "payment_status", "payment_cleared_on", "payment_received"}


def to_visit(row: Dict[str, Any]) -> Visit:
    created = datetime.fromisoformat(row["created_at"]).astimezone(IST)
    # Missing from rows saved before this column existed.
    cleared_at = row.get("payment_cleared_at")
    visit = Visit(
        id=row["id"],
        date=created.date().isoformat(),
        timestamp=created.strftime("%I:%M %p"),
        whatsapp_draft=row["whatsapp_draft"],
        done_steps=row["done_steps"],
        payment_cleared_on=datetime.fromisoformat(cleared_at).astimezone(IST).date().isoformat()
        if cleared_at
        else None,
        **row["report"],
    )
    visit.payment_status = payment_status(visit)
    visit.is_due_today = is_due(visit)
    return visit


def payment_status(visit: Visit) -> Optional[str]:
    """None if the note had no payment in it."""
    due = visit.promised.payment_due_date
    if visit.promised.payment_amount is None and due is None:
        return None
    if visit.payment_cleared_on:
        return "Cleared"
    return "Overdue" if due is not None and due < today_ist().isoformat() else "Pending"


def is_due(visit: Visit) -> bool:
    """True if an uncleared payment or an open next step is due or overdue in India."""
    cleared = visit.payment_status == "Cleared"
    dates = [] if cleared else [visit.promised.payment_due_date]
    for index, step in enumerate(visit.next_steps):
        # "Collect payment" is finished once the payment is cleared, ticked or not.
        collected = cleared and (MONEY_WORDS.search(step.action) or "collect" in step.action.lower())
        if index not in visit.done_steps and not collected:
            dates.append(step.due_date)
    today = today_ist().isoformat()
    return any(d is not None and d <= today for d in dates)


def next_id() -> str:
    """Random, so an open page never mixes up visits from before and after a restart."""
    return f"visit_{uuid4().hex[:8]}"


def load_samples() -> None:
    """The "Try Sample" notes. They only become visits when someone submits them."""
    SAMPLES.clear()
    for path in sorted(SAMPLES_DIR.glob("*.json")):
        data: Dict[str, Any] = json.loads(path.read_text(encoding="utf-8"))
        SAMPLES.append(Sample(id=path.stem, **data))


# ==========================================================================
# Global error shape - every 4xx/5xx
# ==========================================================================
def error_response(status: int, code: str, message: str) -> JSONResponse:
    return JSONResponse(
        status_code=status,
        content={"error": {"code": code, "message": message}},
    )


# Starlette's class, not FastAPI's subclass: the framework raises it directly for
# unknown paths, wrong methods and malformed multipart bodies.
@app.exception_handler(StarletteHTTPException)
async def http_error(_: Request, exc: StarletteHTTPException) -> JSONResponse:
    codes = {400: "BAD_REQUEST", 404: "NOT_FOUND", 405: "METHOD_NOT_ALLOWED", 415: "UNSUPPORTED_MEDIA_TYPE"}
    return error_response(exc.status_code, codes.get(exc.status_code, "ERROR"), str(exc.detail))


@app.exception_handler(TranscriptionError)
async def transcription_error(_: Request, exc: TranscriptionError) -> JSONResponse:
    return error_response(502, "TRANSCRIPTION_FAILED", str(exc))


@app.exception_handler(ExtractionError)
async def extraction_error(_: Request, exc: ExtractionError) -> JSONResponse:
    return error_response(502, "EXTRACTION_FAILED", str(exc))


@app.exception_handler(StoreError)
async def store_error(_: Request, exc: StoreError) -> JSONResponse:
    return error_response(exc.status, exc.code, str(exc))


@app.exception_handler(NotAVisitError)
async def not_a_visit(_: Request, exc: NotAVisitError) -> JSONResponse:
    return error_response(422, "NOT_A_VISIT", str(exc))


@app.exception_handler(RequestValidationError)
async def validation_error(_: Request, exc: RequestValidationError) -> JSONResponse:
    return error_response(422, "VALIDATION_ERROR", str(exc.errors()[:1]))


# ==========================================================================
# Endpoints
# ==========================================================================
def user_store(request: Request):
    """The logged-in user's visits, from the "Authorization: Bearer <token>" header."""
    scheme, _, token = (request.headers.get("authorization") or "").partition(" ")
    return open_store(token.strip() if scheme.lower() == "bearer" else "")


@app.get("/api/config")
def config() -> Dict[str, Optional[str]]:
    """What the login page needs. The publishable key is meant to be public."""
    return {
        "supabase_url": visit_store.SUPABASE_URL or None,
        "supabase_key": visit_store.SUPABASE_KEY or None,
    }


@app.post("/api/visits/process", response_model=Visit)
async def process_visit(request: Request, store=Depends(user_store)) -> Visit:
    """Accepts multipart field `file`, or JSON {"transcript": "..."}."""
    await run_in_threadpool(store.check_login)
    content_type = (request.headers.get("content-type") or "").lower()
    transcript = ""

    if "multipart/form-data" in content_type:
        form = await request.form()
        upload = form.get("file")
        if upload is not None and hasattr(upload, "read"):
            audio = await upload.read()
            if not audio:
                raise HTTPException(status_code=400, detail="The audio file is empty.")
            # Provider calls block, so keep them off the event loop.
            transcript = await run_in_threadpool(transcribe, audio, upload.filename or "note.webm")
            if not transcript:
                raise HTTPException(status_code=400, detail="No speech detected in the audio.")
        elif isinstance(form.get("transcript"), str):
            transcript = str(form.get("transcript")).strip()
    else:
        try:
            body = await request.json()
        except Exception:
            body = None
        if isinstance(body, dict) and isinstance(body.get("transcript"), str):
            transcript = body["transcript"].strip()

    if not transcript:
        raise HTTPException(status_code=400, detail="Provide an audio file or a transcript.")

    fields = await run_in_threadpool(extract, transcript)
    report = {key: value for key, value in fields.items() if key not in NOT_IN_REPORT}
    report["transcript"] = transcript
    row = {"id": next_id(), "report": report, "whatsapp_draft": fields["whatsapp_draft"]}
    if fields["payment_received"]:
        row["payment_cleared_at"] = datetime.now(timezone.utc).isoformat()
    return to_visit(await run_in_threadpool(store.add, row))


@app.get("/api/visits/due-today", response_model=List[Visit])
def visits_due_today(store=Depends(user_store)) -> List[Visit]:
    return [v for v in map(to_visit, store.list()) if v.is_due_today]


@app.get("/api/visits", response_model=List[Visit])
def list_visits(store=Depends(user_store)) -> List[Visit]:
    return [to_visit(row) for row in store.list()]


@app.patch("/api/visits/{visit_id}", response_model=Visit)
def update_visit(visit_id: str, changes: VisitChanges, store=Depends(user_store)) -> Visit:
    values = changes.model_dump(exclude_none=True)
    if not values:
        raise HTTPException(status_code=400, detail="Nothing to save.")
    if "payment_cleared" in values:
        cleared = values.pop("payment_cleared")
        values["payment_cleared_at"] = datetime.now(timezone.utc).isoformat() if cleared else None
    return to_visit(store.update(visit_id, values))


@app.get("/api/samples", response_model=List[Sample])
def list_samples() -> List[Sample]:
    return SAMPLES


@app.get("/api/health")
def health() -> Dict[str, str]:
    return {"status": "ok", "stt": stt_mode(), "llm": llm_mode()}
