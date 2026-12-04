-------------------------------------------------------------------------------
-- delete_member_spot: DELETE /api/spots/:id in one transaction.
--
-- A Member may delete a Spot they added only while nobody else has posted a
-- Review, Photo or Field update there. Checking in the server and then deleting
-- left a gap: a post made between the two would be deleted with the Spot.
--
-- Locking the spot row FOR UPDATE closes it. Inserting a review, photo or
-- status update takes a KEY SHARE lock on the spot it references (the foreign
-- key check), which conflicts with FOR UPDATE. So a post already in flight
-- commits first and the check below sees it, and a new post waits until the
-- delete commits, then fails its foreign key check instead of being lost.
--
-- Returns { status, paths }:
--   status 'deleted'   + the storage paths of the deleted photos, for the server to remove
--   status 'not_found' | 'forbidden' | 'conflict' and paths []
-------------------------------------------------------------------------------
create or replace function public.delete_member_spot(spot_uuid uuid, member uuid)
returns jsonb
language plpgsql
set search_path = public
as $$
declare
  owner uuid;
  paths jsonb;
begin
  select created_by into owner from spots where id = spot_uuid for update;
  if not found then
    return jsonb_build_object('status', 'not_found', 'paths', '[]'::jsonb);
  end if;
  if owner is null or owner <> member then
    return jsonb_build_object('status', 'forbidden', 'paths', '[]'::jsonb);
  end if;

  if exists (select 1 from reviews        where spot_id = spot_uuid and user_id <> member)
  or exists (select 1 from photos         where spot_id = spot_uuid and user_id <> member)
  or exists (select 1 from status_updates where spot_id = spot_uuid and user_id <> member) then
    return jsonb_build_object('status', 'conflict', 'paths', '[]'::jsonb);
  end if;

  select coalesce(jsonb_agg(storage_path) filter (where storage_path is not null), '[]'::jsonb)
    into paths
    from photos where spot_id = spot_uuid;

  -- Cascades to the Spot's reviews, photos, status updates and saves.
  delete from spots where id = spot_uuid;
  return jsonb_build_object('status', 'deleted', 'paths', paths);
end;
$$;

-- Backend only, like the other spot RPCs.
revoke execute on function public.delete_member_spot(uuid, uuid) from public, anon, authenticated;
grant  execute on function public.delete_member_spot(uuid, uuid) to service_role;
