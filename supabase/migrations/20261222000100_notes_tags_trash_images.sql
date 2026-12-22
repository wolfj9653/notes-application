-- Adds tags, soft delete (trash) and image storage for notes.
-- Safe to re-run: it only adds what is missing.

-- ---------------------------------------------------------------------------
-- Tags and trash
-- ---------------------------------------------------------------------------
alter table public.notes
  add column if not exists tags text[] not null default '{}'
    check (cardinality(tags) <= 20);

-- A note with deleted_at set is in the trash.
alter table public.notes
  add column if not exists deleted_at timestamptz;

create index if not exists notes_user_id_deleted_at_idx
  on public.notes (user_id, deleted_at);

-- ---------------------------------------------------------------------------
-- Image storage: one public bucket, each user may only write to their own folder
-- (<user id>/<file>). File names are random UUIDs, so image URLs are unguessable.
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'note-images',
  'note-images',
  true,
  5242880, -- 5 MB
  array['image/png', 'image/jpeg', 'image/gif', 'image/webp']
)
on conflict (id) do nothing;

drop policy if exists "Users can upload note images to their own folder" on storage.objects;
create policy "Users can upload note images to their own folder"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'note-images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "Users can delete their own note images" on storage.objects;
create policy "Users can delete their own note images"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'note-images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

notify pgrst, 'reload schema';
