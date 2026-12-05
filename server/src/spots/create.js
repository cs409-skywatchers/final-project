// POST /spots: checking the request and building the row. Pure functions (no database),
// tested in server/test/create.test.js. The route is in server/src/routes/spots.js.
import { z } from 'zod';

// The contract's Hazard and Direction values; migration 005 enforces the same lists.
export const HAZARDS = ['steep_drop_offs', 'uneven_footing', 'wildlife', 'flooding', 'hunting_season', 'unlit_trail'];
export const DIRECTIONS = ['north', 'east', 'south', 'west'];

/** A new spot uses the nearest catalogue spot within this distance for its state and fallback Bortle. */
export const NEAREST_MAX_MI = 250;

const answer = z.enum(['yes', 'no', 'unknown'], { error: 'Choose yes, no or unknown.' });

// Optional text: trimmed; empty, null or missing become null.
const note = (max) =>
  z
    .string()
    .trim()
    .max(max, `Use at most ${max} characters.`)
    .nullish()
    .transform((v) => v || null);

// Optional list: duplicates dropped; null or missing stay null (unknown), [] = none reported.
const list = (values) =>
  z
    .array(z.enum(values, { error: `Each item must be one of: ${values.join(', ')}.` }))
    .nullish()
    .transform((v) => (v == null ? null : [...new Set(v)]));

export const newSpotSchema = z.object({
  name: z.string({ error: 'Name the Spot.' }).trim().min(1, 'Name the Spot.').max(120, 'Use at most 120 characters.'),
  lat: z.number({ error: 'Must be a number.' }).min(-90, 'Must be from -90 to 90.').max(90, 'Must be from -90 to 90.'),
  lng: z.number({ error: 'Must be a number.' }).min(-180, 'Must be from -180 to 180.').max(180, 'Must be from -180 to 180.'),
  overnightParking: answer,
  cellService: answer,
  terrain: note(500),
  horizon: note(500),
  parkingNote: note(500),
  // When the gate or lot closes (and opens), e.g. "Closes at 10:00 PM · opens at 6:00 AM".
  accessHours: note(120),
  // What the spot is like, in the words of the member who added it.
  description: note(2000),
  parkingCapacity: z
    .number({ error: 'Must be a whole number.' })
    .int('Must be a whole number.')
    .min(0, 'Must be 0 or more.')
    .max(10000, 'Must be at most 10000.')
    .nullish()
    .transform((v) => v ?? null),
  gettingThere: note(2000),
  hazards: list(HAZARDS),
  viewingDirections: list(DIRECTIONS),
});

/** zod issues -> the contract's { fieldName: message } map (first message per field). */
export function fieldsFrom(error) {
  const fields = {};
  for (const issue of error.issues) {
    const key = issue.path[0];
    if (key !== undefined && !(key in fields)) fields[key] = issue.message;
  }
  return fields;
}

/** "yes" / "no" / "unknown" -> true / false / null. */
export const fromAnswer = (a) => (a === 'yes' ? true : a === 'no' ? false : null);

/**
 * The closest catalogue spot with a Bortle estimate, from list_spots rows.
 * User-added spots are skipped: their Bortle is itself borrowed.
 */
export function pickNearest(rows) {
  let best = null;
  for (const r of rows) {
    if (r.source_id == null || r.bortle == null) continue;
    if (!best || r.distance_m < best.distance_m) best = r;
  }
  return best;
}

/** A checked request + the member + the nearest catalogue spot -> a row for the spots table. */
export function toInsertRow(body, userId, nearest, pinBortle = null) {
  return {
    created_by: userId,
    name: body.name,
    location: `SRID=4326;POINT(${body.lng} ${body.lat})`, // longitude first
    state: nearest.state,
    kind: null, // no operator-supplied facility type
    bortle: pinBortle ?? nearest.bortle,
    bortle_at_pin: pinBortle != null,
    has_overnight_parking: fromAnswer(body.overnightParking),
    has_cell_service: fromAnswer(body.cellService),
    terrain: body.terrain,
    horizon_notes: body.horizon,
    parking_notes: body.parkingNote,
    access_hours: body.accessHours,
    access_tips: body.gettingThere,
    hazards: body.hazards,
    viewing_directions: body.viewingDirections,
    description: body.description,
    parking_capacity: body.parkingCapacity,
  };
}

/** Request field -> spots column, for the fields a member may change after publishing. */
const EDITABLE = {
  name: 'name',
  overnightParking: 'has_overnight_parking',
  cellService: 'has_cell_service',
  terrain: 'terrain',
  horizon: 'horizon_notes',
  parkingNote: 'parking_notes',
  accessHours: 'access_hours',
  gettingThere: 'access_tips',
  hazards: 'hazards',
  viewingDirections: 'viewing_directions',
  description: 'description',
  parkingCapacity: 'parking_capacity',
};

/**
 * PATCH /spots/:id: every field is optional, and only the fields sent change. A field sent as
 * null or "" clears it. The pin stays where it is (moving it would change the Bortle estimate
 * under other members' reviews).
 */
export const editSpotSchema = newSpotSchema.omit({ lat: true, lng: true }).partial();

/** A checked PATCH body + the raw request body -> the columns to update (only the fields the request sent). */
export function toUpdateRow(body, sent) {
  const row = {};
  for (const [field, column] of Object.entries(EDITABLE)) {
    if (!Object.hasOwn(sent, field)) continue;
    const value = body[field];
    row[column] = field === 'overnightParking' || field === 'cellService' ? fromAnswer(value) : value;
  }
  return row;
}
