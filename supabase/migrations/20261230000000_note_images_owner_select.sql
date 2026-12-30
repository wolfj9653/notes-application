-- Lets a signed-in user see (list) the images in their OWN folder of the note-images bucket.
--
-- Why: deleting an object needs the row to be visible to the caller. The bucket had an
-- owner-delete policy but no owner-select policy, so the API's remove() call returned success
-- with an empty list and deleted nothing: "Delete forever" left the note's images behind, still
-- reachable by their public URL. Found by the 2026-12-30 isolation test.
--
-- Scope: own folder only (<user id>/...). Other users' folders stay invisible, and the bucket
-- is public, so reading an image by its URL is unchanged. Safe to re-run.

drop policy if exists "Users can read their own note images" on storage.objects;
create policy "Users can read their own note images"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'note-images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

notify pgrst, 'reload schema';
