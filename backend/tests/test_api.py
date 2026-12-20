"""API-level tests for the frozen contract.

Run from backend/:  python -m pytest tests/ -q
"""

from __future__ import annotations

import sys
from datetime import timedelta
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

BACKEND = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND))

import extractor as ex  # noqa: E402
import main  # noqa: E402

# The frozen contract: these keys, in this order, on every Visit.
CONTRACT_KEYS = [
    "id",
    "transcript",
    "shop_name",
    "products_discussed",
    "order_summary",
    "promises",
    "next_steps",
    "follow_up_date",
    "is_due_today",
    "whatsapp_draft",
]


@pytest.fixture()
def client() -> TestClient:
    # The context manager runs the lifespan handler, which seeds the store.
    with TestClient(main.app) as c:
        yield c


def assert_contract(visit: dict) -> None:
    """Exact key set, exact order, and no nulls anywhere."""
    assert list(visit.keys()) == CONTRACT_KEYS
    nulls = [k for k, v in visit.items() if v is None]
    assert nulls == [], f"null values: {nulls}"


# --------------------------------------------------------------------------
# Contract key set and order
# --------------------------------------------------------------------------
def test_list_visits_matches_contract(client: TestClient) -> None:
    body = client.get("/api/visits").json()
    assert isinstance(body, list) and body, "expected a bare, non-empty array"
    for visit in body:
        assert_contract(visit)


def test_process_transcript_matches_contract(client: TestClient) -> None:
    res = client.post("/api/visits/process", json={"transcript": "Gupta ji ke kirana store gaya."})
    assert res.status_code == 200
    assert_contract(res.json())


def test_process_is_not_wrapped(client: TestClient) -> None:
    body = client.post("/api/visits/process", json={"transcript": "Verma ji se mila."}).json()
    assert "data" not in body and "id" in body


# --------------------------------------------------------------------------
# No nulls, even for a transcript that yields nothing extractable
# --------------------------------------------------------------------------
def test_empty_extraction_still_has_no_nulls(client: TestClient) -> None:
    body = client.post("/api/visits/process", json={"transcript": "..."}).json()
    assert_contract(body)
    assert body["products_discussed"] == [] and body["promises"] == []
    assert ex.is_iso_date(body["follow_up_date"])


# --------------------------------------------------------------------------
# 400 error shape
# --------------------------------------------------------------------------
def test_400_error_shape(client: TestClient) -> None:
    res = client.post("/api/visits/process", json={})
    assert res.status_code == 400
    assert res.json() == {
        "error": {"code": "BAD_REQUEST", "message": "Provide an audio file or a transcript."}
    }


def test_404_also_uses_the_error_shape(client: TestClient) -> None:
    res = client.get("/api/nope")
    assert res.status_code == 404
    assert res.json()["error"]["code"] == "NOT_FOUND"


# --------------------------------------------------------------------------
# due-today reflects the IST date
# --------------------------------------------------------------------------
def test_due_today_reflects_ist_date(client: TestClient) -> None:
    today = ex.today_ist().isoformat()
    due = client.get("/api/visits/due-today").json()
    assert isinstance(due, list)
    for visit in due:
        assert_contract(visit)
        assert visit["follow_up_date"] <= today
        assert visit["is_due_today"] is True

    # The seeded sample dated today must be in there (fix 10).
    assert any(v["follow_up_date"] == today for v in due)

    # Nothing dated in the future may appear.
    everything = client.get("/api/visits").json()
    future = [v["id"] for v in everything if v["follow_up_date"] > today]
    assert not set(future) & {v["id"] for v in due}


def test_seeded_dates_are_relative_to_today(client: TestClient) -> None:
    """Fix 10: the seeder rewrites dates, so the JSON files never go stale."""
    today = ex.today_ist()
    dates = sorted(v["follow_up_date"] for v in client.get("/api/visits").json())
    assert dates == [today.isoformat(), (today + timedelta(days=5)).isoformat()]


# --------------------------------------------------------------------------
# A 500 must carry CORS headers (fix 1)
# --------------------------------------------------------------------------
def test_500_carries_cors_headers() -> None:
    """ServerErrorMiddleware sits outside CORSMiddleware, so an unhandled error
    would otherwise reach the browser as a CORS failure instead of our JSON."""

    @main.app.get("/api/_test_boom")
    def _boom() -> dict:
        raise RuntimeError("boom")

    try:
        with TestClient(main.app, raise_server_exceptions=False) as c:
            res = c.get("/api/_test_boom", headers={"Origin": "https://x.vercel.app"})
            assert res.status_code == 500
            assert res.headers.get("access-control-allow-origin") == "*"
            assert res.json()["error"]["code"] == "INTERNAL_ERROR"
    finally:
        main.app.router.routes = [
            r for r in main.app.router.routes if getattr(r, "path", "") != "/api/_test_boom"
        ]
