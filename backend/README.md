# VoiceCRM - Backend

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env             # then paste SARVAM_API_KEY into .env
python -m uvicorn main:app --reload --reload-include .env --port 8000
```

`SARVAM_API_KEY` is the only key needed. It runs speech to text and the report.
`OPENAI_API_KEY` is an optional backup for both. Without any key, "Try Sample" still
works but recordings return an error.

`GET /api/health` shows `live`, `mock` or `off` for each step. If a provider fails,
the reason is in the server log.

Sarvam takes at most 30 seconds of audio per request. The frontend sends WAV, and the
backend splits longer notes at quiet moments.

The API is described in [`CONTRACT.md`](../CONTRACT.md). Visits are kept in memory.

Tests: `pip install -r requirements-dev.txt`, then `python -m pytest tests -q`
