-- SkyWindow step 5: the queries behind GET /spots and GET /spots/:id.
-- Run in Supabase: Dashboard -> SQL Editor -> New query -> paste -> Run. Safe to re-run.
--
-- Why functions that return one jsonb value instead of rows?
--   * Supabase caps every query at 1000 rows, and GET /spots returns every match
--     (up to all 6,393 spots). A single jsonb value isn't affected by that cap.
--   * spots.location comes back from a plain select as binary (WKB). Here PostGIS
--     turns it into lat/lng and measures distances in the database.
-- The server (server/src/spots/format.js) turns these rows into the contract's shapes.

-------------------------------------------------------------------------------
-- list_spots: every spot within max_distance_mi of the center and at or below
-- max_bortle (both optional), with distance and review averages.
-- The yes-only filters (overnight parking, cell service) are applied by the server,
-- because it also has to count the spots they hide ("hiddenUnknown").
-------------------------------------------------------------------------------
create or replace function public.list_spots(
  center_lat      double precision,
  center_lng      double precision,
  max_distance_mi double precision default null,
  max_bortle      numeric          default null
)
returns jsonb
language sql stable set search_path = public, extensions
as $$
  with center as (
    select st_setsrid(st_makepoint(center_lng, center_lat), 4326)::geography as point
  ),
  ratings as (
    select spot_id,
           count(*)::integer    as review_count,
           avg(rating_access)   as avg_access,
           avg(rating_darkness) as avg_darkness,
           avg(rating_safety)   as avg_safety
    from reviews
    group by spot_id
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',                    s.id,
    'source_id',             s.source_id,
    'name',                  s.name,
    'state',                 s.state,
    'kind',                  s.kind,
    'lat',                   st_y(s.location::geometry),
    'lng',                   st_x(s.location::geometry),
    'bortle',                s.bortle,
    'has_overnight_parking', s.has_overnight_parking,
    'has_cell_service',      s.has_cell_service,
    'entrance_fee',          s.entrance_fee,
    'distance_m',            st_distance(s.location, c.point),
    'review_count',          coalesce(r.review_count, 0),
    'avg_access',            r.avg_access,
    'avg_darkness',          r.avg_darkness,
    'avg_safety',            r.avg_safety
  )), '[]'::jsonb)
  from spots s
  cross join center c
  left join ratings r on r.spot_id = s.id
  where (max_distance_mi is null or st_dwithin(s.location, c.point, max_distance_mi * 1609.344))
    and (max_bortle is null or s.bortle <= max_bortle);
$$;

-------------------------------------------------------------------------------
-- get_spot: one spot by the id the client uses, which is the catalogue id
-- ("atlas:10000167") for catalogue spots and the uuid for user-added ones.
-- Returns null when no spot matches (the server answers 404).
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
    'name',                  s.name,
    'state',                 s.state,
    'kind',                  s.kind,
    'lat',                   st_y(s.location::geometry),
    'lng',                   st_x(s.location::geometry),
    'bortle',                s.bortle,
    'has_overnight_parking', s.has_overnight_parking,
    'has_cell_service',      s.has_cell_service,
    'entrance_fee',          s.entrance_fee,
    'distance_m',            st_distance(s.location, c.point),
    'access_tips',           s.access_tips,
    'terrain',               s.terrain,
    'horizon_notes',         s.horizon_notes,
    'parking_notes',         s.parking_notes,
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

-- Backend only, like search_spots.
revoke execute on function public.list_spots from public, anon, authenticated;
revoke execute on function public.get_spot   from public, anon, authenticated;
grant  execute on function public.list_spots to service_role;
grant  execute on function public.get_spot   to service_role;
