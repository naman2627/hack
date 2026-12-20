<div align="center">

<img src="frontend/public/favicon.svg" alt="" width="72" />

# VoiceCRM

**Bas bolo, report taiyaar.** Just speak, and the report is ready.

A sales rep records a Hinglish voice note after a shop visit. VoiceCRM turns it into a
structured visit report, a WhatsApp follow-up and a payment record the manager can track.

![React](https://img.shields.io/badge/React_18-20232A?logo=react)
![Vite](https://img.shields.io/badge/Vite_6-646CFF?logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-0F172A?logo=tailwindcss)
![FastAPI](https://img.shields.io/badge/FastAPI-009688?logo=fastapi&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-1C1C1C?logo=supabase)
![Sarvam AI](https://img.shields.io/badge/Speech_%26_report-Sarvam_AI-F26B3A)

</div>

![VoiceCRM split view: the recorder, payment totals, visits and the open report](docs/screenshots/split-view.png)

## Contents

[The problem](#the-problem) ·
[What it does](#what-it-does) ·
[Screenshots](#screenshots) ·
[Research](#research) ·
[How it works](#how-it-works) ·
[Built with](#built-with) ·
[Get started](#get-started) ·
[API](#api) ·
[Security](#security-and-privacy) ·
[Testing](#testing) ·
[Limits and next steps](#limits-and-next-steps)

## The problem

Field reps for FMCG (everyday packaged goods) distributors visit shop after shop. At each one
they hear an order, a payment promise and often a complaint. Typing all of that into a CRM form
on a phone is slow, so it gets done late, from memory, or not at all. The manager then cannot
see who promised to pay, how much, or by when.

Reps already have a fast way to pass this on: they talk, in the mix of Hindi and English they
use all day. VoiceCRM starts from that.

> **The rep says:** "Verma ji ki dukaan gaya tha. 10 carton premium chahiye, pandrah hazaar
> Friday tak denge. Doosri company sasta rate de rahi hai."
>
> **VoiceCRM records:** Verma ji · 10 cartons premium · ₹15,000 · due Friday · **At-Risk**, a
> competitor is offering a lower rate. It also drafts the WhatsApp follow-up.

## What it does

**For the rep**

- Record a note of up to 90 seconds, or upload an audio file.
- Speak Hindi, English or both. Amounts such as "dedh lakh" and dates such as "parso" are understood.
- Get a report with the order, payment, due date, next steps, risks and anything left unsaid.
- Edit the drafted WhatsApp message, then open it in WhatsApp with one tap.

**For the manager**

- See all promised money split into **Cleared**, **Pending** and **Overdue**.
- Press **Mark Cleared** when the money arrives, or **Undo** after a mistake.
- See every promise due today, and the shops at risk.
- Search visits, or filter them by risk and payment promise.

**For both**

- Log in and find past visits still there.
- Use it on a laptop, tablet or phone.

## Screenshots

| Manager dashboard | Report ready |
| --- | --- |
| ![Manager dashboard with payment totals and lists](docs/screenshots/manager-dashboard.png) | ![Pop-up showing the order, payment and due date](docs/screenshots/report-ready.png) |

| Record on a phone | Manager on a phone | Report on a phone |
| --- | --- | --- |
| ![Recorder on a phone](docs/screenshots/phone-record.png) | ![Payments tab on a phone](docs/screenshots/phone-manager.png) | ![Visit report on a phone](docs/screenshots/phone-report.png) |

The shops and amounts shown are made up.

## Research

This is desk research from published sources. We have not yet run our own study with reps.

| What we found | What it meant for VoiceCRM |
| --- | --- |
| Small shops are still where most FMCG is sold. Traditional trade held **81%** of sales in April to June 2026 [[1]](#sources), across more than **1.4 crore (14 million)** kirana stores [[2]](#sources). | Build for the rep who visits kirana shops, not for an office sales team. |
| Sales reps worldwide say **70%** of their time goes on work other than selling [[3]](#sources). | Remove the form. The rep speaks once and checks the result. |
| On a phone, speaking was about **3 times faster** than typing in English, with **20.4%** fewer errors [[4]](#sources). | Make the microphone the main control on the screen. |
| Mixed Hindi and English is hard for speech recognition. The baseline for a 2021 research challenge on mixed-language Indian speech got about **32%** of words wrong [[5]](#sources). | Use a speech model built for Indian languages, in its mixed-language mode. |
| Distributors reportedly give shops **30 to 60 days** of credit on margins of **3% to 5%** [[6]](#sources). | Treat a payment promise as something to track until it is cleared, not as a line in a note. |

**How to read these numbers.** Estimates of the kirana share vary: the report behind [2] puts it
at 75% to 80%. Source [3] covers many industries in 27 countries, not Indian field sales alone. The study in [4] had 32 participants and
also tested Mandarin, but not Hindi. Speech models have improved since [5]. Sources [1] and [6]
are company blogs, and [1] quotes NielsenIQ.

### What we learned while building

| Problem we hit | What we did |
| --- | --- |
| The language model miscounted dates, such as which day "Monday" falls on. | The model only names the day. Our code works out the date, in India time. |
| A greeting or silence could produce an invented order. | Notes that are not about a visit are refused with a clear message. |
| Sarvam accepts at most 30 seconds of audio in one request [[7]](#sources). | Longer notes are cut at quiet moments, so words are not split, and sent in parallel. |
| Browsers record in different formats. | The browser converts every recording to 16 kHz mono WAV first. |
| The model added a delivery step even when nothing was ordered. | Code removes it when the note has no order. |

### Sources

1. NielsenIQ FMCG Quarterly Snapshot, Q2 2026, quoted in [Online FMCG Statistics India](https://www.clickpost.ai/blog/online-fmcg-statistics-india), ClickPost.
2. [India prepares for DigiDukaan expansion to digitise 1.4 crore kirana stores](https://www.tribuneindia.com/news/bharat-commerce-chintan-shivir/india-prepares-for-digidukaan-expansion-to-digitise-1-4-crore-kirana-stores), ANI in The Tribune, June 2026.
3. [State of Sales 2024](https://www.salesforce.com/news/stories/sales-ai-statistics-2024/), Salesforce. Survey of 5,500 sales professionals.
4. Ruan et al., [Speech Is 3x Faster than Typing for English and Mandarin Text Entry on Mobile Devices](https://hci.stanford.edu/research/speech/), Stanford, University of Washington and Baidu, 2016.
5. Diwan et al., [Multilingual and code-switching ASR challenges for low resource Indian languages](https://arxiv.org/abs/2104.00235), 2021. 32.45% word error rate, across Hindi-English and Bengali-English.
6. [The Invisible Industry Between Factory and Your Kirana](https://www.kotakneo.com/investing-guide/insights/fmcg-distributor-disruption-quick-commerce/), Kotak Neo.
7. [Speech-to-Text REST API](https://docs.sarvam.ai/api/api-guides-tutorials/speech-to-text/rest-api), Sarvam AI documentation.

## How it works

```mermaid
flowchart TD
    A["Rep records a Hinglish note"] --> B["Browser converts it to WAV"]
    B --> C["FastAPI backend"]
    C --> D["Sarvam saaras:v4<br/>speech to text"]
    D --> E["Sarvam 105B<br/>text to report fields"]
    E --> F["Our code checks the fields<br/>and works out the dates"]
    F --> G[("Supabase<br/>saved visits")]
    G --> H["Rep: report and WhatsApp draft"]
    G --> I["Manager: payments and due today"]
```

1. **Listen.** Sarvam's `saaras:v4` writes down the note, keeping Hindi and English mixed as spoken.
2. **Understand.** `sarvam-105b` fills a fixed set of fields. The instructions tell it to leave
   anything the rep did not say empty, not to guess.
3. **Check.** Our code resolves dates, drops invented steps and lists missing information.
4. **Save.** The visit is stored under the rep's account.
5. **Follow up.** Payment status is worked out each time from the due date, so a promise becomes
   **Overdue** on its own.

If Sarvam fails and an OpenAI key is set, the backend tries `whisper-1` and `gpt-4o-mini`. With
no language model at all, a rule-based extractor still handles the sample notes.

## Built with

| Part | Tools | Why |
| --- | --- | --- |
| Interface | React 18, Vite 6, Tailwind CSS 3 | Fast to build, one code base for laptop and phone |
| Icons and fonts | Lucide, Inter, Montserrat | Clear at small sizes, and served with the app |
| Recording | MediaRecorder and Web Audio, built into the browser | No app to install |
| Backend | Python, FastAPI, Pydantic, Uvicorn | Checks every request and response against one shape |
| Speech to text | Sarvam AI `saaras:v4` | Made for Indian languages, with a mixed-language mode |
| Report writing | Sarvam AI `sarvam-105b` | Same provider and key, and returns fixed fields |
| Backup AI | OpenAI `whisper-1`, `gpt-4o-mini` | Optional second provider |
| Login and database | Supabase (Postgres) | Login and per-user access rules in one place |
| Sending | WhatsApp `wa.me` links | No business account or key needed |
| Tests | Pytest | |

### Project structure

```
hack/
├── CONTRACT.md              API shape, shared by both sides
├── docs/screenshots/        Images in this file
├── backend/
│   ├── main.py              API endpoints
│   ├── extractor.py         Speech to text, report fields, dates
│   ├── store.py             Saves visits in Supabase or a local file
│   ├── schema.sql           Database table and access rules
│   ├── sample_visits/       Two notes for "Try Sample"
│   └── tests/
└── frontend/src/
    ├── App.jsx              Views and saving
    ├── api.js               Every call to the backend
    ├── audio.js             Converts recordings to WAV
    ├── auth.js              Supabase login
    └── components/          Recorder, report, dashboard, payments, login
```

## Get started

You need Python 3 (built with 3.13), Node.js 22 or newer, and a [Sarvam API key](https://dashboard.sarvam.ai).

**1. Get the code**

```bash
git clone https://github.com/naman2627/hack.git
cd hack
```

**2. Start the backend** (port 8000)

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env             # then paste SARVAM_API_KEY into .env
python -m uvicorn main:app --reload --reload-include .env --port 8000
```

**3. Start the frontend** (port 5173), in a second terminal

```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:5173 and allow the microphone.

**4. Turn on login (optional).** Follow the four steps in
[`backend/README.md`](backend/README.md#login-and-database). Without them the app opens with no
login and saves visits to a file on your computer.

### Settings in `backend/.env`

| Name | Needed? | Purpose |
| --- | --- | --- |
| `SARVAM_API_KEY` | For recordings | Speech to text and the report |
| `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` | For login | Set both or neither. Never the secret key |
| `OPENAI_API_KEY` | No | Backup if Sarvam fails |

The other optional settings are explained in [`backend/.env.example`](backend/.env.example).

**No key yet?** Press **Try Sample**. It works without a microphone, a key or the backend.

## API

| Method | Path | What it does |
| --- | --- | --- |
| `POST` | `/api/visits/process` | Turns audio or text into a saved visit |
| `GET` | `/api/visits` | Lists visits, newest first |
| `PATCH` | `/api/visits/{id}` | Saves the draft, ticked steps or cleared payment |
| `GET` | `/api/visits/due-today` | Lists visits that need action today |
| `GET` | `/api/samples` | Lists the sample notes |
| `GET` | `/api/config` | Tells the frontend which login to use |
| `GET` | `/api/health` | Shows whether speech and report writing are live |

Every field and error is described in [`CONTRACT.md`](CONTRACT.md). With the backend running,
you can try the API at http://localhost:8000/docs.

## Security and privacy

- **Visits are private to each account.** Postgres row level security enforces this in the
  database, not only in the app.
- **Provider keys stay on the server.** The browser only receives Supabase's publishable key,
  which is meant to be public.
- **Keys and local data stay out of Git.** `.env` and `visits.json` are ignored.
- **Audio is not stored by VoiceCRM.** It is sent to the speech provider, and the written
  transcript is saved with the visit.

## Testing

```bash
cd backend
pip install -r requirements.txt -r requirements-dev.txt
python -m pytest tests -q
```

These 35 tests need no keys or network. During development we also checked:

| Check | Result |
| --- | --- |
| Text notes through the live Sarvam model: 11 notes, 8 runs each | 88 of 88 reports matched what we expected |
| Greetings, mic tests and other unrelated notes | 20 of 20 refused |
| Layout in Chrome at 4 phone sizes, a tablet and a phone held sideways | No sideways scrolling or cut-off text |

We wrote these notes ourselves, so this is not a measure of accuracy on real field recordings.

## Limits and next steps

**Today**

- The app runs on your own computer. It is not hosted yet.
- Each account sees only its own visits, so a manager and their reps must share an account to
  see the same list.
- "Payment mil gaya" in a new note creates a new cleared visit. It does not clear an older one.
- WhatsApp opens with the message filled in. The rep still presses send.
- Recording needs an internet connection.

**Next**

1. Host it, so reps can open a link on their phones.
2. Add teams, with separate manager and rep roles.
3. Match a new payment to the shop's earlier promise.
4. Remind the rep on the day a payment is due.
5. Test with working reps in noisy shops, and measure time saved.

## Team

Built at a hackathon by the [contributors to this repository](https://github.com/naman2627/hack/graphs/contributors).
