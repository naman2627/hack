# VoiceBeat - Backend

```bash
cd backend
python -m venv .venv

# macOS / Linux
source .venv/bin/activate
# Windows
.venv\Scripts\activate

pip install -r requirements.txt
python -m uvicorn main:app --reload --port 8000
```

Runs with **zero environment variables** - STT and extraction fall back to a
deterministic mock, so the demo never hard-fails. Set `SARVAM_API_KEY` or
`OPENAI_API_KEY`, in the environment or in `backend/.env` (copy `.env.example`),
to go live. In live mode, audio that cannot be transcribed returns an error, never
the mock transcript. Check which mode you are in at `GET /api/health`.

## Endpoints

| Method | Path | Returns |
| --- | --- | --- |
| `POST` | `/api/visits/process` | one Visit - multipart `file`, or JSON `{"transcript": "..."}` |
| `GET` | `/api/visits` | bare array of Visits, newest first |
| `GET` | `/api/visits/due-today` | bare array of Visits where `is_due_today` is true |
| `GET` | `/api/samples` | 2 items: `{id, label, transcript}` for the demo button |
| `GET` | `/api/health` | `{status, stt, llm}` |

Errors always return `{"error": {"code": "...", "message": "..."}}`.

## Demo warning

`sample_visits/visit_02.json` has `follow_up_date` hardcoded to **2026-12-20**
(today in Asia/Kolkata when generated) so "Promises Due Today" is never empty on
stage. **If the demo slips past midnight IST, bump that date** - otherwise it just
shows as overdue (`is_due_today` is `follow_up_date <= today`, so it stays true).
