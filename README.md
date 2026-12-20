# VoiceBeat

Hinglish voice-note → structured visit report, for FMCG/distribution sales reps.

A rep records a Hinglish voice note after visiting a shop. The backend transcribes it
and extracts a structured visit report plus a WhatsApp follow-up draft. The frontend
shows the report card, an editable follow-up message, and a Manager Dashboard with
**Promises Due Today**.

## Split

| Folder | Owner | Stack |
| --- | --- | --- |
| `backend/` | Dev B | Python + FastAPI + Pydantic, in-memory store, CORS on |
| `frontend/` | Dev A | React + Vite + Tailwind + MediaRecorder API |

**[`CONTRACT.md`](./CONTRACT.md) is the single source of truth for the API.**
Neither side changes a JSON key without the other.

## Structure

```
hack/
├── CONTRACT.md                 # API contract — read this first
├── backend/
│   ├── main.py                 # FastAPI app + CORS + endpoints
│   ├── extractor.py            # STT wrapper + LLM extraction + mock fallback
│   ├── sample_visits/          # 2 pre-loaded Hinglish visits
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
python -m venv .venv
source .venv/bin/activate        # macOS / Linux
.venv\Scripts\activate           # Windows
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```

**Frontend** (port 5173):
```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:5173.

## API keys

Optional. Copy `backend/.env.example` to `backend/.env` and fill in what you have.
With no keys the backend runs on its mock extractor and still returns valid reports —
the demo never stalls.

## Demo safety

Two Hinglish sample visits ship in `backend/sample_visits/`. The frontend has a
**Use Sample** button so the stage demo works without a microphone, without a network,
and without API keys.
