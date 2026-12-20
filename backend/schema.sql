-- VoiceCRM database. Paste into Supabase > SQL Editor and press Run. Safe to run again.

create table if not exists public.visits (
  id text primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  report jsonb not null,
  whatsapp_draft text not null default '',
  done_steps integer[] not null default '{}'
);

-- Added later: null until the payment is marked as cleared.
alter table public.visits add column if not exists payment_cleared_at timestamptz;

create index if not exists visits_user_created on public.visits (user_id, created_at desc);

-- Only logged-in users get in, and each one sees only their own visits.
alter table public.visits enable row level security;
revoke all on public.visits from anon, authenticated;
grant select, insert on public.visits to authenticated;
grant update (whatsapp_draft, done_steps, payment_cleared_at) on public.visits to authenticated;

drop policy if exists "Read own visits" on public.visits;
create policy "Read own visits" on public.visits
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "Add own visits" on public.visits;
create policy "Add own visits" on public.visits
  for insert to authenticated with check ((select auth.uid()) = user_id);

drop policy if exists "Update own visits" on public.visits;
create policy "Update own visits" on public.visits
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
