// GET /api/spots and GET /api/spots/:id, as described in client/src/api/contract.ts.
import { sampleAtlas } from '../../../skywindow-map/skywindow_data/sample-atlas.mjs';
import { Router } from 'express';
import { supabase } from '../db.js';
import { ApiError } from '../errors.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { NEAREST_MAX_MI, fieldsFrom, newSpotSchema, pickNearest, toInsertRow } from '../spots/create.js';
import { filterSpots, toDetail, toSummary } from '../spots/format.js';
import { findSpot } from '../spots/resolve.js';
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

const originOf = (query) => ({
  lat: numberParam(query, 'lat', { required: true, min: -90, max: 90 }),
  lng: numberParam(query, 'lng', { required: true, min: -180, max: 180 }),
});

// GET /spots?lat&lng[&maxDistanceMi][&maxBortle][&overnightParking=yes][&cellService=yes][&saved=true]
spotsRouter.get('/', async (req, res) => {
  const { lat, lng } = originOf(req.query);
  const maxDistanceMi = numberParam(req.query, 'maxDistanceMi', { min: 0 });
  const maxBortle = numberParam(req.query, 'maxBortle', { min: 1, max: 9 });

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

  res.json(
      filterSpots((savedIds ? data.filter((row) => savedIds.has(row.id)) : data).map(toSummary), {
        overnightParking: req.query.overnightParking === 'yes',
        cellService: req.query.cellService === 'yes',
      })
  );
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
      .select('id, rating_access, rating_darkness, rating_safety, body, camera_settings, created_at, updated_at, users(id, username)')
      .eq('spot_id', row.id)
      .order('created_at', { ascending: false })
      .limit(4),
    supabase
      .from('status_updates')
      .select('id, kind, message, created_at, users(id, username)')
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
