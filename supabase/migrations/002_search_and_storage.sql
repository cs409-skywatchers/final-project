-- SkyWindow step 3: spot search function + photo storage bucket
-- Run once in Supabase: Dashboard -> SQL Editor -> New query -> paste -> Run.

-------------------------------------------------------------------------------
-- search_spots: the query behind the map.
--
-- Every parameter is optional, so the API can combine them freely:
--   * center_lat/center_lng (+ radius_km)  -> "within 50 km of me", sorted nearest first
--   * min/max lat/lng                       -> "spots inside the part of the map I'm looking at"
--   * max_bortle, require_*                 -> the filter toggles
--
-- Returns one row per spot: map-pin fields + distance + average ratings.
-------------------------------------------------------------------------------
create or replace function public.search_spots(
  center_lat                double precision default null,
  center_lng                double precision default null,
  radius_km                 double precision default null,
  min_lat                   double precision default null,
  min_lng                   double precision default null,
  max_lat                   double precision default null,
  max_lng                   double precision default null,
  max_bortle                smallint         default null,
  require_overnight_parking boolean          default false,
  require_cell_service      boolean          default false,
  max_results               integer          default 200
)
returns table (
  id                    uuid,
  name                  text,
  lat                   double precision,
  lng                   double precision,
  bortle                smallint,
  has_overnight_parking boolean,
  has_cell_service      boolean,
  distance_m            double precision,
  review_count          integer,
  avg_access            numeric,
  avg_darkness          numeric,
  avg_safety            numeric
)
-- distance_m is null when no center was given.
-- "stable" = read-only, which lets Postgres optimize it.
-- search_path = where to find our tables and the PostGIS functions.
language sql stable set search_path = public, extensions
as $$
  with center as (
    -- Turn the lat/lng parameters into a geography point (note: PostGIS wants lng first).
    select case
      when center_lat is not null and center_lng is not null
      then st_setsrid(st_makepoint(center_lng, center_lat), 4326)::geography
    end as point
  )
  select
    s.id,
    s.name,
    st_y(s.location::geometry) as lat,
    st_x(s.location::geometry) as lng,
    s.bortle,
    s.has_overnight_parking,
    s.has_cell_service,
    st_distance(s.location, c.point) as distance_m,
    r.review_count,
    r.avg_access,
    r.avg_darkness,
    r.avg_safety
  from spots s
  cross join center c
  -- For each spot, compute its review stats.
  left join lateral (
    select
      count(*)::integer                   as review_count,
      round(avg(rv.rating_access),   1)   as avg_access,
      round(avg(rv.rating_darkness), 1)   as avg_darkness,
      round(avg(rv.rating_safety),   1)   as avg_safety
    from reviews rv
    where rv.spot_id = s.id
  ) r on true
  where
    -- Distance filter (uses the GIST index on spots.location).
    (radius_km is null or c.point is null
       or st_dwithin(s.location, c.point, radius_km * 1000))
    -- Map viewport filter: only spots inside the visible rectangle.
    and (min_lat is null or min_lng is null or max_lat is null or max_lng is null
       or s.location && st_makeenvelope(min_lng, min_lat, max_lng, max_lat, 4326)::geography)
    -- Filter toggles.
    and (max_bortle is null or s.bortle <= max_bortle)
    and (not require_overnight_parking or s.has_overnight_parking)
    and (not require_cell_service or s.has_cell_service is true)
  order by distance_m nulls last, s.created_at desc
  limit least(greatest(max_results, 1), 500);  -- never return more than 500 pins
$$;

-- By default Postgres lets EVERYONE run new functions. Lock it to the backend only.
revoke execute on function public.search_spots from public, anon, authenticated;
grant  execute on function public.search_spots to service_role;

-------------------------------------------------------------------------------
-- PHOTOS BUCKET (Supabase Storage)
--
-- public = true  -> anyone can VIEW a photo by its URL (guests can browse galleries).
-- Uploading/deleting still requires the service_role key, i.e. must go through our API.
-------------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'photos',
  'photos',
  true,
  10485760,                                          -- 10 MB per file
  array['image/jpeg', 'image/png', 'image/webp']     -- formats every browser can display
)
on conflict (id) do nothing;
