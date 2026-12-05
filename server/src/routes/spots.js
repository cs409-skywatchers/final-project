// GET /api/spots and GET /api/spots/:id, as described in client/src/api/contract.ts.
import { sampleAtlas } from '../../../skywindow-map/skywindow_data/sample-atlas.mjs';
import { Router } from 'express';
import { supabase } from '../db.js';
import { ApiError } from '../errors.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { NEAREST_MAX_MI, editSpotSchema, fieldsFrom, newSpotSchema, pickNearest, toInsertRow, toUpdateRow } from '../spots/create.js';
import { SPOT_KINDS, coverPhotos, filterSpots, toDetail, toSummary } from '../spots/format.js';
import { PHOTO_BUCKET } from '../photos/format.js';
import { findSpot } from '../spots/resolve.js';
import { searchTerms, toMatch } from '../spots/search.js';
import { deleteSpot } from '../deletion.js';

export const spotsRouter = Router();

/** Reads an optional number from the query string; 400 when it isn't one or is out of range. */
function numberParam(query, key, { required = false, min = -Infinity, max = Infinity } = {}) {
  const raw = query[key];
  if (raw === undefined || raw === '') {
    if (required) throw new ApiError(400, 'bad_request', `${key} is required.`, { [key]: 'Required.' });
    return null;
  }
  const n = Number(raw);
  if (!Number.isFinite(n) || n < min || n > max) {
    throw new ApiError(400, 'bad_request', `${key} must be a number from ${min} to ${max}.`, {
      [key]: `Must be a number from ${min} to ${max}.`,
    });
  }
  return n;
}

/** ?kind=campground,parking_lot -> a list of kinds; null when omitted; 400 for a kind that isn't one. */
function kindsParam(query) {
  const raw = query.kind;
  if (raw === undefined || raw === '') return null;
  const kinds = String(raw).split(',');
  const bad = kinds.find((k) => !SPOT_KINDS.includes(k));
  if (bad) {
    const message = `kind must be one or more of ${SPOT_KINDS.join(', ')}, separated by commas.`;
    throw new ApiError(400, 'bad_request', message, { kind: message });
  }
  return kinds;
}

const originOf = (query) => ({
  lat: numberParam(query, 'lat', { required: true, min: -90, max: 90 }),
  lng: numberParam(query, 'lng', { required: true, min: -180, max: 180 }),
});

// GET /spots?lat&lng[&maxDistanceMi][&maxBortle][&kind=a,b][&free=true][&overnightParking=yes][&cellService=yes][&saved=true]
spotsRouter.get('/', async (req, res) => {
  const { lat, lng } = originOf(req.query);
  const maxDistanceMi = numberParam(req.query, 'maxDistanceMi', { min: 0 });
  const maxBortle = numberParam(req.query, 'maxBortle', { min: 1, max: 9 });
  const kinds = kindsParam(req.query);

  let savedIds = null;
  if (req.query.saved === 'true') {
    await new Promise((resolve) => requireAuth(req, res, resolve));
    const saved = await supabase.from('saved_spots').select('spot_id').eq('user_id', req.userId);
    if (saved.error) throw saved.error;
    savedIds = new Set(saved.data.map((row) => row.spot_id));
  }

  const { data, error } = await supabase.rpc('list_spots', {
    center_lat: lat,
    center_lng: lng,
    max_distance_mi: maxDistanceMi,
    max_bortle: maxBortle,
  });
  if (error) throw error;
  const rows = savedIds ? data.filter((row) => savedIds.has(row.id)) : data;

  // Member-added spots have no catalogue photo, so their card shows one a Member posted there.
  const memberIds = rows.filter((row) => row.source_id == null).map((row) => row.id);
  let covers = new Map();
  if (memberIds.length) {
    const photos = await supabase
      .from('photos')
      .select('spot_id, kind, storage_path, caption, created_at, users(username)')
      .in('spot_id', memberIds);
    if (photos.error) throw photos.error;
    covers = coverPhotos(photos.data, (path) => supabase.storage.from(PHOTO_BUCKET).getPublicUrl(path).data.publicUrl);
  }

  res.json(
      filterSpots(rows.map((row) => toSummary(row, { coverPhoto: covers.get(row.id) })), {
        overnightParking: req.query.overnightParking === 'yes',
        cellService: req.query.cellService === 'yes',
        kinds,
        free: req.query.free === 'true',
      })
  );
});

// GET /spots/search?q&lat&lng -> { spots: SpotMatch[] }: up to 8 spots whose name (or park) has every word typed.
// Registered before /:id so "search" is not read as a spot id.
spotsRouter.get('/search', async (req, res) => {
  const { phrase, words } = searchTerms(req.query.q);
  const { lat, lng } = originOf(req.query);
  const { data, error } = await supabase.rpc('find_spots', {
    words, phrase, center_lat: lat, center_lng: lng, max_results: 8,
  });
  if (error) throw error;
  res.json({ spots: data.map(toMatch) });
});

// GET /spots/:id?lat&lng. :id is a catalogue id ("atlas:10000167") or a uuid.
spotsRouter.get('/:id', async (req, res) => {
  const { lat, lng } = originOf(req.query);

  const { data: row, error } = await supabase.rpc('get_spot', {
    spot_key: req.params.id,
    center_lat: lat,
    center_lng: lng,
  });
  if (error) throw error;
  if (!row) throw new ApiError(404, 'not_found', 'No Spot has that id.');

  // The rest is keyed by the row's uuid. All four queries run at the same time.
  const [reviews, fieldUpdates, heroPhoto, creator] = await Promise.all([
    supabase
      .from('reviews')
      .select('id, rating_access, rating_darkness, rating_safety, body, camera_settings, visited_on, created_at, updated_at, users(id, username)')
      .eq('spot_id', row.id)
      .order('created_at', { ascending: false })
      .limit(4),
    supabase
      .from('status_updates')
      .select('id, kind, message, created_at, updated_at, users(id, username)')
      .eq('spot_id', row.id)
      .order('created_at', { ascending: false })
      .limit(3),
    supabase
      .from('photos')
      .select('camera_model, focal_length_mm, aperture, shutter_seconds, iso')
      .eq('spot_id', row.id)
      .eq('kind', 'night')
      .order('created_at', { ascending: true })
      .limit(1)
      .maybeSingle(),
    // Who added the Spot. spots reaches users two ways (created_by, and saved_spots), so name the column. null for catalogue spots.
    supabase.from('spots').select('users!created_by(id, username)').eq('id', row.id).maybeSingle(),
  ]);
  for (const result of [reviews, fieldUpdates, heroPhoto, creator]) if (result.error) throw result.error;

  res.json(toDetail(row, {
    reviews: reviews.data, fieldUpdates: fieldUpdates.data, heroPhoto: heroPhoto.data, addedBy: creator.data?.users ?? null,
  }));
});

// DELETE /spots/:id -> 204. 403 unless the caller added the Spot; 409 once other Members have posted there.
spotsRouter.delete('/:id', requireAuth, async (req, res) => {
  const spot = await findSpot(req.params.id);
  await deleteSpot(supabase, spot.id, req.userId);
  res.status(204).end();
});

// PATCH /spots/:id -> 204. The Member who added the Spot changes its details; only the fields sent change.
// 403 for catalogue Spots and other Members' Spots.
spotsRouter.patch('/:id', requireAuth, async (req, res) => {
  const raw = req.body ?? {};
  const parsed = editSpotSchema.safeParse(raw);
  if (!parsed.success) {
    throw new ApiError(422, 'invalid_field', 'Check the highlighted fields.', fieldsFrom(parsed.error));
  }
  const spot = await findSpot(req.params.id);
  const changes = toUpdateRow(parsed.data, raw);
  if (!Object.keys(changes).length) {
    throw new ApiError(400, 'bad_request', 'Send at least one field to change.');
  }
  // Matching created_by in the update itself means a Spot changing hands in between can't be edited.
  const { data, error } = await supabase
    .from('spots')
    .update(changes)
    .eq('id', spot.id)
    .eq('created_by', req.userId)
    .select('id');
  if (error) throw error;
  if (!data.length) throw new ApiError(403, 'forbidden', 'Only the member who added this Spot can edit it.');
  res.status(204).end();
});

// POST /spots → 201 SpotSummary (distanceMi 0). A new Spot from a logged-in Member.
// Sample sky brightness at the pin. A nearby catalogue site supplies the state and
// the fallback estimate when the atlas is unavailable.
spotsRouter.post('/', requireAuth, async (req, res) => {
  const parsed = newSpotSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    throw new ApiError(422, 'invalid_field', 'Check the highlighted fields.', fieldsFrom(parsed.error));
  }
  const body = parsed.data;

  // Look close first; widen only when nothing is nearby (a small search returns a small list).
  let nearest = null;
  for (const radius of [25, NEAREST_MAX_MI]) {
    const { data, error } = await supabase.rpc('list_spots', {
      center_lat: body.lat,
      center_lng: body.lng,
      max_distance_mi: radius,
    });
    if (error) throw error;
    nearest = pickNearest(data);
    if (nearest) break;
  }
  if (!nearest) {
    const message = `SkyWindow can only place Spots within ${NEAREST_MAX_MI} miles of a known Spot.`;
    throw new ApiError(422, 'invalid_field', message, { lat: message, lng: message });
  }

  const pinBortle = await sampleAtlas(body.lat, body.lng);
  const { data: row, error } = await supabase
    .from('spots')
    .insert(toInsertRow(body, req.userId, nearest, pinBortle))
    .select('id, source_id, name, state, kind, bortle, bortle_at_pin, has_overnight_parking, has_cell_service, entrance_fee')
    .single();
  if (error) throw error;

  res.status(201).json(toSummary({ ...row, lat: body.lat, lng: body.lng, distance_m: 0, review_count: 0 }));
});
