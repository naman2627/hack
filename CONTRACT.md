# VoiceCRM - API Contract

**Single source of truth.** Neither side changes a JSON key without the other.

Backend base URL: `http://localhost:8000`

## Login

With Supabase set up, the frontend logs in with Supabase and sends
`Authorization: Bearer <access token>` on every `/api/visits` call. Without a valid token
the answer is 401 `LOGIN_REQUIRED`. Each user sees only their own visits. Without Supabase
there is no login and the header is not needed.

## Visit object

Every endpoint that returns a visit returns exactly these keys, with no wrapper:

```json
{
  "id": "visit_3f9a1c20",
  "date": "2026-12-20",
  "timestamp": "10:15 AM",
  "client_name": "Verma Kirana Store",
  "visit_summary": "Ordered 10 cartons premium SKU; ₹15,000 payment due 25 Dec.",
  "discussed": ["Current stock level"],
  "promised": {
    "order_items": "10 cartons premium SKU",
    "payment_amount": 15000,
    "payment_due_date": "2026-12-25"
  },
  "next_steps": [{ "action": "Collect payment", "due_date": "2026-12-25" }],
  "missing_info": [],
  "risk_alert": "Old dues still pending",
  "sentiment": "At-Risk",
  "is_due_today": false,
  "whatsapp_draft": "Namaste Verma ji, ...",
  "done_steps": [],
  "payment_status": "Pending",
  "payment_cleared_on": null,
  "transcript": "Verma ji ke kirana store gaya tha..."
}
```

| Field | Type | Rule |
| --- | --- | --- |
| `id` | str | `visit_` plus 8 random characters |
| `date` | str | day of the visit, `YYYY-MM-DD`, India time |
| `timestamp` | str | when the note was processed, India time, e.g. `10:15 AM` |
| `client_name` | str | `"Unknown Shop"` if not mentioned |
| `visit_summary` | str | one sentence |
| `discussed` | list[str] | `[]` if nothing |
| `promised.order_items` | str or null | |
| `promised.payment_amount` | int or null | rupees |
| `promised.payment_due_date` | str or null | `YYYY-MM-DD` |
| `next_steps` | list of `{action, due_date}` | `due_date` is `YYYY-MM-DD` or null |
| `missing_info` | list[str] | which of shop, order, amount and payment date are missing |
| `risk_alert` | str or null | short reason the shop or payment may be lost |
| `sentiment` | str | `Positive`, `Neutral` or `At-Risk` |
| `is_due_today` | bool | at response time: an uncleared payment or an open next step is due today or overdue, in India time |
| `whatsapp_draft` | str | Roman-script Hinglish |
| `done_steps` | list[int] | positions in `next_steps` that are ticked off |
| `payment_status` | str or null | `Pending`, `Overdue` (due date has passed) or `Cleared`. A note that says the money was received starts as `Cleared`. Null if no payment was mentioned |
| `payment_cleared_on` | str or null | `YYYY-MM-DD` |
| `transcript` | str | what the rep said |

## Endpoints

| Method | Path | Request | Response |
| --- | --- | --- | --- |
| `POST` | `/api/visits/process` | multipart field `file`, **or** JSON `{"transcript": "..."}` | one Visit, also added to the list |
| `GET` | `/api/visits` | - | array of Visits, newest first |
| `PATCH` | `/api/visits/{id}` | JSON with any of `whatsapp_draft`, `done_steps`, `payment_cleared` (bool) | the updated Visit |
| `GET` | `/api/config` | - | `{"supabase_url","supabase_key"}`, both null when login is off |
| `GET` | `/api/visits/due-today` | - | array of Visits where `is_due_today` is true |
| `GET` | `/api/samples` | - | array of `{id, label, transcript}` for "Try Sample" |
| `GET` | `/api/health` | - | `{"status":"ok","stt":"live\|mock\|off","llm":"live\|mock"}` |

Visits are saved in Supabase, or in `backend/visits.json` without it.

## Error shape

Every 4xx and 5xx:

```json
{ "error": { "code": "BAD_REQUEST", "message": "Provide an audio file or a transcript." } }
```

`message` is shown to the rep. Codes: `BAD_REQUEST` (400), `LOGIN_REQUIRED` (401), `NOT_FOUND` (404),
`VALIDATION_ERROR` (422), `NOT_A_VISIT` (422, nothing about a shop in the note), `INTERNAL_ERROR` (500), `DATABASE_ERROR` (503), `TRANSCRIPTION_FAILED` (502),
`EXTRACTION_FAILED` (502).

## Without a key

Sample notes still work, through a rule-based extractor. A recording returns
`TRANSCRIPTION_FAILED`: a report is never invented for real audio. For a canned
transcript instead, set `STT_PROVIDER=mock`.
