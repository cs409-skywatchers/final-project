-- Daily source records keep their UUIDs and links to reviews, photos and field updates.
alter table public.spots add column if not exists catalogue_evidence jsonb;

-- Older member spots used the nearest catalogue spot for their Bortle estimate.
alter table public.spots add column if not exists bortle_at_pin boolean not null default false;

create or replace function public.sync_catalogue(records jsonb)
returns integer language plpgsql set search_path = public, extensions as $$
declare
  imported integer;
begin
  if jsonb_typeof(records) is distinct from 'array' or jsonb_array_length(records) = 0 then
    raise exception 'Expected a nonempty catalogue';
  end if;
  if exists (select 1 from jsonb_array_elements(records) r where nullif(r->>'source_id','') is null) then
    raise exception 'Catalogue source_id is required';
  end if;
  insert into spots (source_id, name, state, kind, description, location, bortle,
    has_overnight_parking, parking_capacity, has_cell_service, entrance_fee, catalogue_evidence)
  select source_id, name, state, kind, description, location, bortle,
    has_overnight_parking, parking_capacity, has_cell_service, entrance_fee, catalogue_evidence
  from jsonb_populate_recordset(null::spots, records)
  on conflict (source_id) do update set
    name = excluded.name, state = excluded.state, kind = excluded.kind,
    description = excluded.description, location = excluded.location, bortle = excluded.bortle,
    has_overnight_parking = excluded.has_overnight_parking, parking_capacity = excluded.parking_capacity,
    has_cell_service = excluded.has_cell_service, entrance_fee = excluded.entrance_fee,
    catalogue_evidence = excluded.catalogue_evidence;
  get diagnostics imported = row_count;
  return imported;
end;
$$;

revoke execute on function public.sync_catalogue(jsonb) from public, anon, authenticated;
grant execute on function public.sync_catalogue(jsonb) to service_role;

-- Keep both existing spot RPC signatures and return the source evidence alongside their rows.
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
    'catalogue_evidence',    s.catalogue_evidence,
    'name',                  s.name,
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
    'catalogue_evidence',    s.catalogue_evidence,
    'name',                  s.name,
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

-- Backend only, like search_spots.
revoke execute on function public.list_spots from public, anon, authenticated;
revoke execute on function public.get_spot   from public, anon, authenticated;
grant  execute on function public.list_spots to service_role;
grant  execute on function public.get_spot   to service_role;
