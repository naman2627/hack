"""API tests for CONTRACT.md. Run from backend/:  python -m pytest tests -q"""

from __future__ import annotations

import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

BACKEND = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND))

import extractor as ex  # noqa: E402
import main  # noqa: E402

# These keys, in this order, on every Visit.
CONTRACT_KEYS = [
    "id",
    "timestamp",
    "client_name",
    "visit_summary",
    "discussed",
    "promised",
    "next_steps",
    "missing_info",
    "risk_alert",
    "sentiment",
    "is_due_today",
    "whatsapp_draft",
    "transcript",
]


@pytest.fixture()
def client(monkeypatch) -> TestClient:
    # Never call a paid API from a test, whatever backend/.env holds.
    for key in ("SARVAM_API_KEY", "OPENAI_API_KEY", "STT_PROVIDER"):
        monkeypatch.setattr(ex, key, "")
    main.VISITS.clear()
    with TestClient(main.app) as c:
        yield c
    main.VISITS.clear()


def submit(client: TestClient, transcript: str):
    return client.post("/api/visits/process", json={"transcript": transcript})


def test_visit_matches_contract(client: TestClient) -> None:
    assert client.get("/api/visits").json() == []
    visit = submit(client, "Gupta ji ke kirana store gaya.").json()
    assert list(visit) == CONTRACT_KEYS
    assert list(visit["promised"]) == ["order_items", "payment_amount", "payment_due_date"]
    assert client.get("/api/visits").json() == [visit]


def test_ids_are_unique_and_newest_is_first(client: TestClient) -> None:
    ids = [submit(client, f"Gupta ji se mila {n}").json()["id"] for n in range(3)]
    assert len(set(ids)) == 3
    assert [v["id"] for v in client.get("/api/visits").json()] == ids[::-1]


def test_due_today_lists_only_due_visits(client: TestClient) -> None:
    due = submit(client, "Payment aaj shaam tak clear karenge").json()
    submit(client, "Payment kal tak clear karenge")
    assert client.get("/api/visits/due-today").json() == [due]


def test_samples_can_be_submitted(client: TestClient) -> None:
    samples = client.get("/api/samples").json()
    assert len(samples) == 2
    for sample in samples:
        assert submit(client, sample["transcript"]).status_code == 200


def test_error_shapes(client: TestClient) -> None:
    res = client.post("/api/visits/process", json={})
    assert res.status_code == 400
    assert res.json() == {
        "error": {"code": "BAD_REQUEST", "message": "Provide an audio file or a transcript."}
    }
    assert client.get("/api/nope").json()["error"]["code"] == "NOT_FOUND"

    res = client.post("/api/visits/process", files={"file": ("a.webm", b"audio")})
    assert (res.status_code, res.json()["error"]["code"]) == (502, "TRANSCRIPTION_FAILED")


def test_stray_word_is_not_a_visit(client: TestClient) -> None:
    res = submit(client, "\u0939\u093e\u0901\u0964")
    assert (res.status_code, res.json()["error"]["code"]) == (422, "NOT_A_VISIT")
    assert client.get("/api/visits").json() == []


def test_500_carries_cors_headers(client: TestClient, monkeypatch) -> None:
    def boom(_: str) -> dict:
        raise RuntimeError("boom")

    monkeypatch.setattr(main, "extract", boom)
    res = client.post(
        "/api/visits/process",
        json={"transcript": "Gupta ji se mila"},
        headers={"Origin": "https://example.com"},
    )
    assert res.status_code == 500
    assert res.headers.get("access-control-allow-origin") == "*"
    assert res.json()["error"]["code"] == "INTERNAL_ERROR"
