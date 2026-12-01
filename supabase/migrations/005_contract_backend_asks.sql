-- SkyWindow step 6: the remaining "Backend asks" from client/src/api/contract.ts.
-- Run in Supabase: Dashboard -> SQL Editor -> New query -> paste -> Run. Safe to re-run.

-------------------------------------------------------------------------------
-- 1. SAVED SPOTS (Backend ask 2): a member's bookmarks, private to them.
-- One row per (member, spot); the primary key makes saving twice a no-op and
-- makes "my saved spots" fast. The spot_id index makes deleting a spot fast
-- (its saved rows are removed by the cascade).
-------------------------------------------------------------------------------
create table if not exists saved_spots (
  user_id    uuid not null references users(id) on delete cascade,
  spot_id    uuid not null references spots(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, spot_id)
);
create index if not exists saved_spots_spot_idx on saved_spots (spot_id);

alter table saved_spots enable row level security;
grant select, insert, update, delete on saved_spots to service_role;

-------------------------------------------------------------------------------
-- 2. KIND ON FIELD UPDATES (Backend ask 3). Existing rows become 'other'.
-------------------------------------------------------------------------------
alter table status_updates add column if not exists kind text not null default 'other'
  check (kind in ('road_access', 'new_lighting', 'gate_closure', 'weather_ground', 'other'));

-------------------------------------------------------------------------------
-- 3. STRUCTURED HAZARDS AND VIEWING DIRECTIONS (Backend ask 4).
-- null = unknown, '{}' (empty array) = none reported. "<@" means "every item is
-- one of these". The old free-text safety_hazards column stays for now.
-------------------------------------------------------------------------------
alter table spots add column if not exists hazards text[]
  check (hazards <@ array['steep_drop_offs', 'uneven_footing', 'wildlife', 'flooding', 'hunting_season', 'unlit_trail']);
alter table spots add column if not exists viewing_directions text[]
  check (viewing_directions <@ array['north', 'east', 'south', 'west']);

-------------------------------------------------------------------------------
-- 4. REVIEWS: camera settings text and an edit timestamp (Backend ask 5).
-- updated_at stays null until the review is edited.
-------------------------------------------------------------------------------
alter table reviews add column if not exists camera_settings text;
alter table reviews add column if not exists updated_at timestamptz;

-------------------------------------------------------------------------------
-- 5. get_spot (from 004) now also returns hazards and viewing_directions.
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
  where s.source_id = spot_key or s.id::text = spot_key
  limit 1;
$$;

-- "create or replace" keeps the grants from 004; repeated here so this file stands alone.
revoke execute on function public.get_spot from public, anon, authenticated;
grant  execute on function public.get_spot to service_role;
