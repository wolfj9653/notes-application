-- Server-side size limits, so a signed-in user can't store unbounded data.
-- "not valid" skips re-checking existing rows (none are expected to break the limits);
-- the limits apply to every new insert and update.
-- Safe to re-run.

alter table public.notes drop constraint if exists notes_body_length_check;
alter table public.notes
  add constraint notes_body_length_check
  check (char_length(body) <= 500000) not valid;

-- Each tag is at most 30 characters (the app already enforces this in the editor).
create or replace function public.tags_within_length(tags text[], max_len int)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(bool_and(char_length(t) between 1 and max_len), true)
  from unnest(tags) as t;
$$;

alter table public.notes drop constraint if exists notes_tags_length_check;
alter table public.notes
  add constraint notes_tags_length_check
  check (public.tags_within_length(tags, 30)) not valid;

notify pgrst, 'reload schema';
