-- SkyWindow step 4: hold the catalogue spots (the static map data) in `spots`.
-- Run in Supabase: Dashboard -> SQL Editor -> New query -> paste -> Run.
-- Every statement is safe to re-run, so pasting the whole file again is fine.
--
-- The map pins come from skywindow-map/data/spots.ndjson. Reviews and photos
-- reference spots.id, so each catalogue spot is imported as a row here
-- (server/scripts/import-catalogue.js). The columns below are what that import
-- and client/src/api/contract.ts need.

-------------------------------------------------------------------------------
-- source_id: the catalogue id, e.g. "atlas:10000167" or "nps-lot:005E60FE-...".
--   * catalogue spots -> source_id = the catalogue "_id"
--   * user-added spots -> null
-- The API uses it as the Spot id the client sees ("atlas:233496" in the contract).
-- unique: a catalogue spot can't be imported twice, and the import can upsert with
-- "on conflict (source_id)". Postgres allows many nulls in a unique column, so
-- user-added spots never clash. The constraint also indexes the column.
-------------------------------------------------------------------------------
alter table spots add column if not exists source_id text unique;

-------------------------------------------------------------------------------
-- state and kind: every SpotSummary in the contract has them.
-- kind is null for user-added spots (the Add a spot form doesn't ask for one).
-------------------------------------------------------------------------------
alter table spots add column if not exists state text check (char_length(state) = 2); -- "WY"
alter table spots add column if not exists kind  text
  check (kind in ('campground', 'parking_lot', 'state_park_reference'));

-------------------------------------------------------------------------------
-- bortle: the estimate comes in half steps (4.5 = between classes 4 and 5).
-- numeric(2,1) holds 1.0-9.9; the check keeps it to whole or half numbers.
-- The existing "between 1 and 9" check still applies.
-------------------------------------------------------------------------------
alter table spots alter column bortle type numeric(2, 1);
alter table spots drop constraint if exists spots_bortle_half_step;
alter table spots add constraint spots_bortle_half_step check (bortle * 2 = trunc(bortle * 2));

-------------------------------------------------------------------------------
-- has_overnight_parking: null = unknown (the contract's first "Backend ask").
-- Almost no catalogue spot says either way, so false must mean "no", not "unknown".
-------------------------------------------------------------------------------
alter table spots alter column has_overnight_parking drop not null;
alter table spots alter column has_overnight_parking drop default;

-------------------------------------------------------------------------------
-- search_spots (from 002) returned bortle as smallint, so it would fail now that
-- the column is numeric. A function's return type can't be changed in place, so
-- drop and recreate it. Same behaviour as before, plus:
--   * bortle / max_bortle are numeric (half steps)
--   * returns source_id, state and kind, which the API needs for SpotSummary
-------------------------------------------------------------------------------
drop function if exists public.search_spots(
  double precision, double precision, double precision,
  double precision, double precision, double precision, double precision,
  smallint, boolean, boolean, integer
);

create or replace function public.search_spots(
  center_lat                double precision default null,
  center_lng                double precision default null,
  radius_km                 double precision default null,
  min_lat                   double precision default null,
  min_lng                   double precision default null,
  max_lat                   double precision default null,
  max_lng                   double precision default null,
  max_bortle                numeric          default null,
  require_overnight_parking boolean          default false,
  require_cell_service      boolean          default false,
  max_results               integer          default 200
)
returns table (
  id                    uuid,
  source_id             text,
  name                  text,
  state                 text,
  kind                  text,
  lat                   double precision,
  lng                   double precision,
  bortle                numeric,
  has_overnight_parking boolean,
  has_cell_service      boolean,
  distance_m            double precision,
  review_count          integer,
  avg_access            numeric,
  avg_darkness          numeric,
  avg_safety            numeric
)
language sql stable set search_path = public, extensions
as $$
  with center as (
    select case
      when center_lat is not null and center_lng is not null
      then st_setsrid(st_makepoint(center_lng, center_lat), 4326)::geography
    end as point
  )
  select
    s.id,
    s.source_id,
    s.name,
    s.state,
    s.kind,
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
    (radius_km is null or c.point is null
       or st_dwithin(s.location, c.point, radius_km * 1000))
    and (min_lat is null or min_lng is null or max_lat is null or max_lng is null
       or s.location && st_makeenvelope(min_lng, min_lat, max_lng, max_lat, 4326)::geography)
    and (max_bortle is null or s.bortle <= max_bortle)
    -- "is true" so unknown (null) is dropped, as the contract's yes-only filters expect.
    and (not require_overnight_parking or s.has_overnight_parking is true)
    and (not require_cell_service or s.has_cell_service is true)
  order by distance_m nulls last, s.created_at desc
  limit least(greatest(max_results, 1), 500);
$$;

revoke execute on function public.search_spots from public, anon, authenticated;
grant  execute on function public.search_spots to service_role;
