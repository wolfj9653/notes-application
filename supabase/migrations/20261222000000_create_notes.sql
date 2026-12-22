-- Notes: one row per note, owned by a Supabase Auth user, protected by Row Level Security.
-- Written to be safe to re-run: it only creates what is missing.

create table if not exists public.notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null default '' check (char_length(title) <= 255),
  body text not null default '',
  pinned boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Listing a user's notes, pinned first, newest edits first.
create index if not exists notes_user_id_updated_at_idx
  on public.notes (user_id, pinned desc, updated_at desc);

-- Keep updated_at current on every update. "or replace" because other apps
-- sharing this Supabase project may already define the same helper.
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists notes_set_updated_at on public.notes;
create trigger notes_set_updated_at
  before update on public.notes
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Row Level Security: users can only touch their own notes.
-- (select auth.uid()) is wrapped so Postgres evaluates it once per query.
-- ---------------------------------------------------------------------------
alter table public.notes enable row level security;

drop policy if exists "Users can read their own notes" on public.notes;
create policy "Users can read their own notes"
  on public.notes for select
  to authenticated
  using (user_id = (select auth.uid()));

drop policy if exists "Users can create their own notes" on public.notes;
create policy "Users can create their own notes"
  on public.notes for insert
  to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists "Users can update their own notes" on public.notes;
create policy "Users can update their own notes"
  on public.notes for update
  to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

drop policy if exists "Users can delete their own notes" on public.notes;
create policy "Users can delete their own notes"
  on public.notes for delete
  to authenticated
  using (user_id = (select auth.uid()));

-- Let signed-in users reach the table through the API. Row Level Security
-- (above) still limits each user to their own rows. Signed-out visitors
-- (the anon role) get no access.
grant select, insert, update, delete on public.notes to authenticated;

-- Make the API notice the new table right away.
notify pgrst, 'reload schema';
