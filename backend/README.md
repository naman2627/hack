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

The API is described in [`CONTRACT.md`](../CONTRACT.md). 

## Login and database

1. Create a project at https://supabase.com/dashboard.
2. In **SQL Editor**, run [`schema.sql`](schema.sql).
3. Put the project URL and the **publishable** key in `.env` as `SUPABASE_URL` and
   `SUPABASE_PUBLISHABLE_KEY`. Never use the secret key: the browser receives this one.
4. For a demo, turn off **Confirm email** under Authentication > Sign In / Providers > Email.
   Supabase's built-in mail only sends a couple of messages an hour.

Row level security in `schema.sql` keeps each user's visits private. With both values empty
there is no login, and visits go to `visits.json` (not in git).

Tests: `pip install -r requirements-dev.txt`, then `python -m pytest tests -q`
