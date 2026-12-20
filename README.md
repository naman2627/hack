# VoiceCRM

Hinglish voice-note → structured visit report, for FMCG/distribution sales reps.

A rep records a Hinglish voice note after visiting a shop. The backend transcribes it
and extracts a structured visit report plus a WhatsApp follow-up draft. The frontend
shows the report card, an editable follow-up message, and a Manager Dashboard with
**Promises Due Today**.

## Split

| Folder | Owner | Stack |
| --- | --- | --- |
| `backend/` | Dev B | Python + FastAPI + Pydantic, Supabase login and storage, CORS on |
| `frontend/` | Dev A | React + Vite + Tailwind + MediaRecorder API |

**[`CONTRACT.md`](./CONTRACT.md) is the single source of truth for the API.**
Neither side changes a JSON key without the other.

## Structure

```
hack/
├── CONTRACT.md                 # API contract — read this first
├── backend/
│   ├── main.py                 # FastAPI app + CORS + endpoints
│   ├── schema.sql              # Supabase table and access rules
│   ├── store.py                # saves visits in Supabase, or a local file
│   ├── extractor.py            # STT wrapper + LLM extraction + rule-based fallback
│   ├── sample_visits/          # 2 Hinglish notes for "Try Sample"
│   ├── requirements.txt
│   └── .env.example
└── frontend/
    ├── src/
    │   ├── App.jsx
    │   ├── api.js              # calls http://localhost:8000
    │   └── components/         # VoiceRecorder, ReportCard, WhatsAppDraft, ManagerDashboard
    └── package.json
```

## Run it

Two terminals.

**Backend** (port 8000):
```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements.txt
python -m uvicorn main:app --reload --reload-include .env --port 8000
```

**Frontend** (port 5173):
```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:5173.

## API keys

Copy `backend/.env.example` to `backend/.env` and paste in `SARVAM_API_KEY`. That one key
covers speech to text and the report. `OPENAI_API_KEY` is an optional backup. Sending on
WhatsApp needs no key: the button opens WhatsApp with the message filled in.

## Login and saved data

Login and the database run on Supabase. The four setup steps are in
[`backend/README.md`](backend/README.md#login-and-database). Without them the app opens
without login and saves visits to a local file.

## Demo safety

Two Hinglish sample notes ship in `backend/sample_visits/`. The frontend has a
**Try Sample** button so the stage demo works without a microphone, without a network,
and without API keys.
