// GET /api/spots and GET /api/spots/:id, as described in client/src/api/contract.ts.
import { Router } from 'express';
import { supabase } from '../db.js';
import { ApiError } from '../errors.js';
import { filterSpots, toDetail, toSummary } from '../spots/format.js';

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

  if (req.query.saved === 'true') {
    // Needs auth and a saved-spots table (contract "Backend ask" 2); neither exists yet.
    throw new ApiError(501, 'not_implemented', 'Saved spots are not available yet.');
  }

  const { data, error } = await supabase.rpc('list_spots', {
    center_lat: lat,
    center_lng: lng,
    max_distance_mi: maxDistanceMi,
    max_bortle: maxBortle,
  });
  if (error) throw error;

  res.json(
    filterSpots(data.map(toSummary), {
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

  // The rest is keyed by the row's uuid. All three queries run at the same time.
  const [reviews, fieldUpdates, heroPhoto] = await Promise.all([
    supabase
      .from('reviews')
      .select('id, rating_access, rating_darkness, rating_safety, body, created_at, users(id, username)')
      .eq('spot_id', row.id)
      .order('created_at', { ascending: false })
      .limit(4),
    supabase
      .from('status_updates')
      .select('id, message, created_at, users(id, username)')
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
  ]);
  for (const result of [reviews, fieldUpdates, heroPhoto]) if (result.error) throw result.error;

  res.json(toDetail(row, { reviews: reviews.data, fieldUpdates: fieldUpdates.data, heroPhoto: heroPhoto.data }));
});
