-- SkyWindow: members edit what they posted, and the search bar finds spots by name.
-- Run in Supabase: Dashboard -> SQL Editor -> New query -> paste -> Run. Safe to re-run.
-- Apply this before deploying the server that uses it (the field update routes read updated_at).

-------------------------------------------------------------------------------
-- 1. FIELD UPDATES CAN BE EDITED. updated_at stays null until the author edits one,
-- the same as reviews.updated_at (migration 005).
-------------------------------------------------------------------------------
alter table status_updates add column if not exists updated_at timestamptz;

-------------------------------------------------------------------------------
-- 2. get_spot also returns description, parking_capacity and access_hours
-- (gate and lot hours, e.g. "Closes at 10:00 PM"). The columns have existed since 001;
-- members can now fill them in when they add or edit a spot.
-- Same signature and return type, so "create or replace" updates it in place.
-------------------------------------------------------------------------------
create or replace function public.get_spot(
  spot_key   text,
  center_lat double precision,
  center_lng double precision
)
returns jsonb
language sql stable set search_path = public, extensions
as $$
  with center as (
    select st_setsrid(st_makepoint(center_lng, center_lat), 4326)::geography as point
  )
  select jsonb_build_object(
    'id',                    s.id,
    'source_id',             s.source_id,
    'catalogue_evidence',    s.catalogue_evidence,
    'name',                  s.name,
    'description',           s.description,
    'state',                 s.state,
    'kind',                  s.kind,
    'lat',                   st_y(s.location::geometry),
    'lng',                   st_x(s.location::geometry),
    'bortle',                s.bortle,
    'bortle_at_pin',         s.bortle_at_pin,
    'has_overnight_parking', s.has_overnight_parking,
    'has_cell_service',      s.has_cell_service,
    'entrance_fee',          s.entrance_fee,
    'distance_m',            st_distance(s.location, c.point),
    'access_tips',           s.access_tips,
    'terrain',               s.terrain,
    'horizon_notes',         s.horizon_notes,
    'parking_notes',         s.parking_notes,
    'access_hours',          s.access_hours,
    'parking_capacity',      s.parking_capacity,
    'hazards',               s.hazards,
    'viewing_directions',    s.viewing_directions,
    'review_count',          r.review_count,
    'avg_access',            r.avg_access,
    'avg_darkness',          r.avg_darkness,
    'avg_safety',            r.avg_safety,
    'photo_count',           (select count(*) from photos p where p.spot_id = s.id)
  )
  from spots s
  cross join center c
  left join lateral (
    select count(*)::integer    as review_count,
           avg(rating_access)   as avg_access,
           avg(rating_darkness) as avg_darkness,
           avg(rating_safety)   as avg_safety
    from reviews rv
    where rv.spot_id = s.id
  ) r on true
  -- source_id is indexed (unique). The id::text comparison scans the table, which
  -- is a few milliseconds at this size.
  where s.source_id = spot_key or s.id::text = spot_key
  limit 1;
$$;

revoke execute on function public.get_spot from public, anon, authenticated;
grant  execute on function public.get_spot to service_role;

-------------------------------------------------------------------------------
-- 3. find_spots: the spots whose name (or, for catalogue sites, recreation area)
-- contains every word typed, for the search bar. Names that start with the whole
-- phrase come first, then names that contain it, then the rest; nearest first within each.
-- The server escapes % and _ in the words. A scan of every spot takes a few
-- milliseconds at this size (about 6,400 rows), so there is no trigram index.
-------------------------------------------------------------------------------
create or replace function public.find_spots(
  words       text[],
  phrase      text,
  center_lat  double precision,
  center_lng  double precision,
  max_results integer default 8
)
returns table (
  id              uuid,
  source_id       text,
  name            text,
  state           text,
  kind            text,
  lat             double precision,
  lng             double precision,
  distance_m      double precision,
  recreation_area text
)
language sql stable set search_path = public, extensions
as $$
  with center as (
    select st_setsrid(st_makepoint(center_lng, center_lat), 4326)::geography as point
  )
  select s.id, s.source_id, s.name, s.state, s.kind,
         st_y(s.location::geometry), st_x(s.location::geometry),
         st_distance(s.location, c.point),
         s.catalogue_evidence->>'recreationArea'
  from spots s
  cross join center c
  where not exists (
    select 1 from unnest(words) w
    where not (s.name ilike '%' || w || '%'
               or coalesce(s.catalogue_evidence->>'recreationArea', '') ilike '%' || w || '%')
  )
  order by case when s.name ilike phrase || '%' then 0
                when s.name ilike '%' || phrase || '%' then 1
                else 2 end,
           st_distance(s.location, c.point)
  limit least(greatest(max_results, 1), 20);
$$;

revoke execute on function public.find_spots from public, anon, authenticated;
grant  execute on function public.find_spots to service_role;
