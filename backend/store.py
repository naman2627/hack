"""Where visits are kept.

With SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY set, visits live in Supabase and every
request carries the user's own login token, so the database's row level security decides
what they can see. Without them there is no login and visits go to backend/visits.json.

A row is {id, created_at, report, whatsapp_draft, done_steps}. See schema.sql.
"""

from __future__ import annotations

import base64
import json
import logging
import os
import threading
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional

import requests

# Importing extractor also loads backend/.env.
import extractor  # noqa: F401

logger = logging.getLogger("uvicorn.error")

SUPABASE_URL = os.getenv("SUPABASE_URL", "").strip().rstrip("/").removesuffix("/rest/v1")
SUPABASE_KEY = os.getenv("SUPABASE_PUBLISHABLE_KEY", "").strip()

LOCAL_FILE = Path(__file__).parent / "visits.json"
HTTP_TIMEOUT = 15

Row = Dict[str, Any]


class StoreError(Exception):
    """Visits could not be read or saved. The message is shown to the user."""

    status = 503
    code = "DATABASE_ERROR"


class LoginRequired(StoreError):
    status = 401
    code = "LOGIN_REQUIRED"

    def __init__(self) -> None:
        super().__init__("Your login has ended. Please log out and log in again.")


class VisitNotFound(StoreError):
    status = 404
    code = "NOT_FOUND"

    def __init__(self) -> None:
        super().__init__("This visit was not found.")


def check_config() -> None:
    """Refuse to start half configured, or with a key that must never reach a browser."""
    if bool(SUPABASE_URL) != bool(SUPABASE_KEY):
        raise RuntimeError("Set both SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY in backend/.env, or neither.")
    if _is_secret(SUPABASE_KEY):
        raise RuntimeError(
            "SUPABASE_PUBLISHABLE_KEY holds a secret key, which gives anyone full access. "
            "Use the publishable (or anon) key instead."
        )


def _is_secret(key: str) -> bool:
    if key.startswith("sb_secret_"):
        return True
    try:
        payload = key.split(".")[1]
        claims = json.loads(base64.urlsafe_b64decode(payload + "=" * (-len(payload) % 4)))
        return claims.get("role") == "service_role"
    except (IndexError, ValueError, AttributeError):
        return False


def open_store(token: str) -> "SupabaseStore | LocalStore":
    if not SUPABASE_URL:
        return LocalStore()
    if not token:
        raise LoginRequired
    return SupabaseStore(token)


class SupabaseStore:
    def __init__(self, token: str) -> None:
        self.token = token

    def _call(self, method: str, path: str, **kwargs: Any) -> Any:
        try:
            resp = requests.request(
                method,
                f"{SUPABASE_URL}{path}",
                headers={
                    "apikey": SUPABASE_KEY,
                    "Authorization": f"Bearer {self.token}",
                    "Prefer": "return=representation",
                },
                timeout=HTTP_TIMEOUT,
                **kwargs,
            )
        except requests.RequestException as exc:
            logger.warning("Supabase unreachable: %s", exc)
            raise StoreError("The database could not be reached. Please try again.") from exc
        if resp.ok:
            return resp.json()

        logger.warning("Supabase error %s: %s", resp.status_code, resp.text[:300])
        if "PGRST205" in resp.text:
            raise StoreError("The visits table is missing. Run backend/schema.sql in Supabase.")
        if resp.status_code in (401, 403) and "42501" not in resp.text:
            raise LoginRequired
        raise StoreError("The database refused the request. Please try again.")

    def check_login(self) -> None:
        """Ask Supabase whether the token is valid, before paying for any AI call."""
        self._call("GET", "/auth/v1/user")

    def list(self) -> List[Row]:
        return self._call("GET", "/rest/v1/visits", params={"select": "*", "order": "created_at.desc"})

    def add(self, visit_id: str, report: Dict[str, Any], whatsapp_draft: str) -> Row:
        row = {"id": visit_id, "report": report, "whatsapp_draft": whatsapp_draft}
        return self._call("POST", "/rest/v1/visits", json=row)[0]

    def update(self, visit_id: str, changes: Dict[str, Any]) -> Row:
        rows = self._call("PATCH", "/rest/v1/visits", params={"id": f"eq.{visit_id}"}, json=changes)
        if not rows:
            raise VisitNotFound
        return rows[0]


_local_lock = threading.Lock()


class LocalStore:
    """One JSON file, newest last. For running without Supabase."""

    def check_login(self) -> None:
        pass

    def _read(self) -> List[Row]:
        return json.loads(LOCAL_FILE.read_text(encoding="utf-8")) if LOCAL_FILE.exists() else []

    def _write(self, rows: List[Row]) -> None:
        # Replacing the file in one step means a crash cannot leave it half written.
        draft = LOCAL_FILE.with_suffix(".tmp")
        draft.write_text(json.dumps(rows, ensure_ascii=False, indent=1), encoding="utf-8")
        draft.replace(LOCAL_FILE)

    def list(self) -> List[Row]:
        with _local_lock:
            return self._read()[::-1]

    def add(self, visit_id: str, report: Dict[str, Any], whatsapp_draft: str) -> Row:
        row = {
            "id": visit_id,
            "created_at": datetime.now(timezone.utc).isoformat(),
            "report": report,
            "whatsapp_draft": whatsapp_draft,
            "done_steps": [],
        }
        with _local_lock:
            self._write([*self._read(), row])
        return row

    def update(self, visit_id: str, changes: Dict[str, Any]) -> Row:
        with _local_lock:
            rows = self._read()
            row: Optional[Row] = next((r for r in rows if r["id"] == visit_id), None)
            if row is None:
                raise VisitNotFound
            row.update(changes)
            self._write(rows)
        return row
