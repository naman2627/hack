"""VoiceCRM - FastAPI app, CORS, in-memory store. The API is described in CONTRACT.md.

Run:  python -m uvicorn main:app --reload --port 8000
Recordings need a key in backend/.env. Sample notes work without one.
"""

from __future__ import annotations

import json
import logging
from contextlib import asynccontextmanager
from datetime import datetime
from pathlib import Path
from typing import Any, AsyncIterator, Dict, List, Literal, Optional
from uuid import uuid4

from fastapi import FastAPI, HTTPException, Request
from fastapi.concurrency import run_in_threadpool
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel
from starlette.exceptions import HTTPException as StarletteHTTPException

from extractor import (
    IST,
    ExtractionError,
    NotAVisitError,
    TranscriptionError,
    extract,
    llm_mode,
    stt_mode,
    today_ist,
    transcribe,
)


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    load_samples()
    yield


app = FastAPI(title="VoiceCRM API", version="2.0.0", lifespan=lifespan)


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
    transcript: str


class Sample(BaseModel):
    id: str
    label: str
    transcript: str


# ==========================================================================
# In-memory store
# ==========================================================================
VISITS: List[Visit] = []
SAMPLES: List[Sample] = []


def stamp(visit: Visit) -> Visit:
    """Compute is_due_today at RESPONSE time: a promise or next step is due, or overdue (IST)."""
    dates = [visit.promised.payment_due_date, *(step.due_date for step in visit.next_steps)]
    today = today_ist().isoformat()
    visit.is_due_today = any(d is not None and d <= today for d in dates)
    return visit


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


@app.exception_handler(NotAVisitError)
async def not_a_visit(_: Request, exc: NotAVisitError) -> JSONResponse:
    return error_response(422, "NOT_A_VISIT", str(exc))


@app.exception_handler(RequestValidationError)
async def validation_error(_: Request, exc: RequestValidationError) -> JSONResponse:
    return error_response(422, "VALIDATION_ERROR", str(exc.errors()[:1]))


# ==========================================================================
# Endpoints
# ==========================================================================
@app.post("/api/visits/process", response_model=Visit)
async def process_visit(request: Request) -> Visit:
    """Accepts multipart field `file`, or JSON {"transcript": "..."}."""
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
    visit = Visit(
        id=next_id(),
        timestamp=datetime.now(IST).strftime("%I:%M %p"),
        transcript=transcript,
        **fields,
    )
    stamp(visit)
    VISITS.append(visit)
    return visit


# NOTE: declared before any /api/visits/{visit_id} route so the literal path wins.
@app.get("/api/visits/due-today", response_model=List[Visit])
def visits_due_today() -> List[Visit]:
    return [v for v in (stamp(x) for x in reversed(VISITS)) if v.is_due_today]


@app.get("/api/visits", response_model=List[Visit])
def list_visits() -> List[Visit]:
    return [stamp(v) for v in reversed(VISITS)]


@app.get("/api/samples", response_model=List[Sample])
def list_samples() -> List[Sample]:
    return SAMPLES


@app.get("/api/health")
def health() -> Dict[str, str]:
    return {"status": "ok", "stt": stt_mode(), "llm": llm_mode()}
