-- SkyWindow initial schema
-- Run once in Supabase: Dashboard -> SQL Editor -> New query -> paste -> Run.

-- PostGIS adds geographic types (points on Earth) and distance functions.
-- Supabase keeps extensions in their own "extensions" schema.
create extension if not exists postgis with schema extensions;

-------------------------------------------------------------------------------
-- USERS: accounts for our own Express auth (NOT Supabase Auth).
-- We store only a bcrypt hash, never the plain password.
-------------------------------------------------------------------------------
create table users (
  id            uuid primary key default gen_random_uuid(),
  email         text not null,
  username      text not null unique check (char_length(username) between 3 and 30),
  password_hash text not null,
  created_at    timestamptz not null default now()
);
-- Case-insensitive uniqueness: "A@x.com" and "a@x.com" are the same account.
create unique index users_email_lower_idx on users (lower(email));

-------------------------------------------------------------------------------
-- SPOTS: a stargazing location (one pin on the map).
-------------------------------------------------------------------------------
create table spots (
  id                    uuid primary key default gen_random_uuid(),
  created_by            uuid references users(id) on delete set null, -- keep the spot if the user leaves
  name                  text not null check (char_length(name) between 1 and 120),
  description           text,

  -- geography(Point, 4326) = a longitude/latitude point on the globe (4326 = GPS coordinates).
  -- Distances on geography are in meters and account for the Earth's curvature.
  location              extensions.geography(Point, 4326) not null,

  bortle                smallint check (bortle between 1 and 9),  -- 1 = darkest sky, 9 = city

  -- Ground logistics (the filters + spot detail page)
  has_overnight_parking boolean not null default false,
  parking_notes         text,        -- e.g. "24/7 lot" or "roadside pullout, fits 3 cars"
  parking_capacity      integer check (parking_capacity >= 0),
  has_cell_service      boolean,     -- null = unknown
  entrance_fee          numeric(6, 2) check (entrance_fee >= 0), -- null = unknown, 0 = free
  access_hours          text,        -- curfews / gate times, e.g. "Gate locks 10pm"
  access_tips           text,        -- "Park at pullout 200m past mile marker 4"
  terrain               text,        -- "flat grass" vs "rocky ledge"
  horizon_notes         text,        -- obstructions
  safety_hazards        text,

  created_at            timestamptz not null default now()
);
-- GIST is the index type for geographic data; it makes "spots within X km" fast.
create index spots_location_idx on spots using gist (location);
create index spots_bortle_idx   on spots (bortle);

-------------------------------------------------------------------------------
-- REVIEWS: 1-5 star ratings in three categories plus a written review.
-------------------------------------------------------------------------------
create table reviews (
  id               uuid primary key default gen_random_uuid(),
  spot_id          uuid not null references spots(id) on delete cascade, -- delete spot => delete its reviews
  user_id          uuid not null references users(id) on delete cascade,
  rating_access    smallint not null check (rating_access   between 1 and 5),
  rating_darkness  smallint not null check (rating_darkness between 1 and 5),
  rating_safety    smallint not null check (rating_safety   between 1 and 5),
  body             text,
  visited_on       date,
  created_at       timestamptz not null default now(),
  unique (spot_id, user_id)  -- one review per user per spot, so averages can't be spammed
);
create index reviews_spot_idx on reviews (spot_id);

-------------------------------------------------------------------------------
-- STATUS UPDATES: short, timestamped field alerts ("Road washed out").
-------------------------------------------------------------------------------
create table status_updates (
  id         uuid primary key default gen_random_uuid(),
  spot_id    uuid not null references spots(id) on delete cascade,
  user_id    uuid not null references users(id) on delete cascade,
  message    text not null check (char_length(message) between 1 and 280),
  created_at timestamptz not null default now()
);
-- Matches the query "latest updates for this spot".
create index status_updates_spot_time_idx on status_updates (spot_id, created_at desc);

-------------------------------------------------------------------------------
-- PHOTOS: the image file lives in Supabase Storage; this row stores its path
-- plus the camera settings used to take it.
-------------------------------------------------------------------------------
create table photos (
  id               uuid primary key default gen_random_uuid(),
  spot_id          uuid not null references spots(id) on delete cascade,
  user_id          uuid not null references users(id) on delete cascade,
  review_id        uuid references reviews(id) on delete set null, -- optional link to a review
  storage_path     text not null unique,  -- e.g. "spots/<spot_id>/<photo_id>.jpg"
  kind             text not null check (kind in ('daytime', 'night')),
  caption          text,

  -- Camera metadata (all optional; filled from EXIF or typed by the user)
  camera_model     text,
  lens             text,
  focal_length_mm  numeric(6, 1) check (focal_length_mm > 0),
  aperture         numeric(4, 1) check (aperture > 0),        -- f-number, e.g. 2.8
  shutter_seconds  numeric(10, 6) check (shutter_seconds > 0), -- 1/250 s = 0.004, 25 s = 25
  iso              integer check (iso > 0),
  taken_at         timestamptz,

  created_at       timestamptz not null default now()
);
create index photos_spot_kind_idx on photos (spot_id, kind);

-------------------------------------------------------------------------------
-- PERMISSIONS
-- RLS is on (auto-enabled) with no policies, so the public "anon" key sees nothing.
-- Only our backend's service_role key may touch these tables.
-------------------------------------------------------------------------------
alter table users          enable row level security;
alter table spots          enable row level security;
alter table reviews        enable row level security;
alter table status_updates enable row level security;
alter table photos         enable row level security;

grant select, insert, update, delete on users, spots, reviews, status_updates, photos to service_role;
