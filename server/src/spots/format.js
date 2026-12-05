// Turns database rows into the shapes in client/src/api/contract.ts.
// Pure functions (no database), so they're easy to test: see server/test/format.test.js.
import { listEvidence } from '../../../shared/catalogue.mjs';

const METERS_PER_MILE = 1609.344;

/** The Spot id the client sees: the catalogue id, or the uuid for user-added spots. */
export const spotId = (row) => row.source_id ?? row.id;

/** true / false / null (unknown) -> "yes" / "no" / "unknown". */
export const toAnswer = (value) => (value === true ? 'yes' : value === false ? 'no' : 'unknown');

/** 0 -> true (confirmed free), null -> null (unknown), anything else -> false. */
export const toFree = (fee) => (fee == null ? null : Number(fee) === 0);

const round1 = (n) => Math.round(n * 10) / 10;

/**
 * Review averages. The overall average is the mean of the three categories,
 * the same as the client's mock. null when the spot has no reviews.
 */
export function toRating(row, { categories = false } = {}) {
  if (!row.review_count) return null;
  const [access, darkness, safety] = [row.avg_access, row.avg_darkness, row.avg_safety].map(Number);
  const rating = { average: round1((access + darkness + safety) / 3), count: row.review_count };
  return categories
    ? { ...rating, accessibility: round1(access), darkness: round1(darkness), safety: round1(safety) }
    : rating;
}

/**
 * photos rows (spot_id, kind, storage_path, caption, created_at, users(username)) -> Map of spot uuid -> the card photo:
 * the first night photo posted, or else the first daytime photo.
 */
export function coverPhotos(rows, urlFor) {
  const best = new Map();
  for (const row of rows) {
    if (!row.storage_path) continue;
    const current = best.get(row.spot_id);
    const better = !current
      || (row.kind === 'night' && current.kind !== 'night')
      || (row.kind === current.kind && row.created_at < current.created_at);
    if (better) best.set(row.spot_id, row);
  }
  const covers = new Map();
  for (const [id, row] of best) {
    covers.set(id, {
      url: urlFor(row.storage_path),
      caption: row.caption || (row.kind === 'night' ? 'Night sky' : 'Daytime access'),
      credit: row.users?.username ?? 'Former member',
    });
  }
  return covers;
}

/** A list_spots / get_spot row -> SpotSummary. `coverPhoto` is the Member photo the list card shows, when there is one. */
export function toSummary(row, { fullEvidence = false, coverPhoto = null } = {}) {
  const evidence = fullEvidence ? row.catalogue_evidence : listEvidence(row.catalogue_evidence);
  return {
    ...(evidence && { evidence }),
    id: spotId(row),
    name: row.name,
    lat: row.lat,
    lng: row.lng,
    state: row.state,
    kind: row.kind ?? 'member_spot',
    ...(row.source_id == null && !row.bortle_at_pin && { bortleBasis: 'nearby_catalogue' }),
    estimatedBortle: row.bortle == null ? null : Number(row.bortle),
    overnightParking: toAnswer(row.has_overnight_parking),
    cellService: toAnswer(row.has_cell_service),
    free: toFree(row.entrance_fee),
    distanceMi: Math.round(row.distance_m / METERS_PER_MILE),
    rating: toRating(row),
    ...(coverPhoto && { coverPhoto }),
  };
}

/** The Spot kinds GET /spots?kind= accepts (spots.kind). */
export const SPOT_KINDS = ['campground', 'parking_lot', 'state_park_reference', 'member_spot'];

/**
 * GET /spots filtering and sorting, the same rules as the client's mock:
 * `kinds` keeps those kinds, `free` keeps confirmed-free entry (entrance_fee 0),
 * a yes-only filter keeps only "yes", and hiddenUnknown counts the spots that
 * would also match if "unknown" counted. Darkest first, then nearest.
 */
export function filterSpots(summaries, { overnightParking = false, cellService = false, kinds = null, free = false } = {}) {
  const hiddenUnknown = { overnightParking: 0, cellService: 0 };
  const spots = summaries.filter((s) => {
    if (kinds && !kinds.includes(s.kind)) return false;
    if (free && s.free !== true) return false;
    const parkingOk = !overnightParking || s.overnightParking === 'yes';
    const cellOk = !cellService || s.cellService === 'yes';
    if (parkingOk && cellOk) return true;
    if (overnightParking && s.overnightParking === 'unknown' && cellOk) hiddenUnknown.overnightParking++;
    if (cellService && s.cellService === 'unknown' && parkingOk) hiddenUnknown.cellService++;
    return false;
  });
  spots.sort(
    (a, b) => (a.estimatedBortle ?? 10) - (b.estimatedBortle ?? 10) || a.distanceMi - b.distanceMi
  );
  return { spots, hiddenUnknown };
}

const trimNumber = (n) => String(Number(n)); // 20.0 -> "20", 1.8 -> "1.8"

function shutter(seconds) {
  const s = Number(seconds);
  return s >= 1 ? `${trimNumber(s)}s` : `1/${Math.round(1 / s)}s`;
}

/**
 * A photo's camera columns -> "Sony A7 III · 20mm · f/1.8 · 15s · ISO 3200".
 * Missing parts are left out; null when there are none.
 */
export function cameraSettings(photo) {
  if (!photo) return null;
  const parts = [
    photo.camera_model,
    photo.focal_length_mm != null && `${trimNumber(photo.focal_length_mm)}mm`,
    photo.aperture != null && `f/${trimNumber(photo.aperture)}`,
    photo.shutter_seconds != null && shutter(photo.shutter_seconds),
    photo.iso != null && `ISO ${photo.iso}`,
  ].filter(Boolean);
  return parts.length ? parts.join(' · ') : null;
}

const author = (user) => (user ? { id: user.id, username: user.username } : { id: null, username: 'Former member' });

/** A reviews row with users(id, username) embedded -> Review. */
export function toReview(row, id) {
  return {
    id: row.id,
    spotId: id,
    author: author(row.users),
    accessibility: row.rating_access,
    darkness: row.rating_darkness,
    safety: row.rating_safety,
    text: row.body ?? '',
    cameraSettings: row.camera_settings ?? null,
    visitedOn: row.visited_on ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at ?? null,
  };
}

/** A status_updates row with users(id, username) embedded -> FieldUpdate. */
export function toFieldUpdate(row, id) {
  return {
    id: row.id,
    spotId: id,
    kind: row.kind ?? 'other',
    text: row.message,
    author: author(row.users),
    createdAt: row.created_at,
    updatedAt: row.updated_at ?? null,
  };
}

/** get_spot row + latest reviews, field updates and first night photo -> SpotDetail. */
export function toDetail(row, { reviews, fieldUpdates, heroPhoto, addedBy = null }) {
  const id = spotId(row);
  return {
    ...toSummary(row, { fullEvidence: true }),
    gettingThere: row.access_tips ?? null,
    terrain: row.terrain ?? null,
    horizon: row.horizon_notes ?? null,
    parkingNote: row.parking_notes ?? row.catalogue_evidence?.parkingScope ?? null,
    accessHours: row.access_hours ?? null,
    description: row.description ?? null,
    parkingCapacity: row.parking_capacity ?? row.catalogue_evidence?.parkingCapacity ?? null,
    hazards: row.hazards ?? null,
    viewingDirections: row.viewing_directions ?? null,
    rating: toRating(row, { categories: true }),
    photoCount: row.photo_count ?? 0,
    heroCameraSettings: cameraSettings(heroPhoto),
    addedBy: addedBy ? { id: addedBy.id, username: addedBy.username } : null,
    reviews: reviews.map((r) => toReview(r, id)),
    fieldUpdates: fieldUpdates.map((u) => toFieldUpdate(u, id)),
  };
}

/** A spots row (id, source_id, name, state, created_at) -> an item of GET /me/spots. */
export function toMySpot(row) {
  return { id: spotId(row), name: row.name, state: row.state ?? null, createdAt: row.created_at };
}

/** A reviews row with spots(id, source_id, name) embedded -> an item of GET /me/reviews: a Review plus spotName. */
export function toMyReview(row) {
  return { ...toReview(row, spotId(row.spots)), spotName: row.spots.name };
}

/** A status_updates row with spots(id, source_id, name) embedded -> an item of GET /me/field-updates: a Field update plus spotName. */
export function toMyFieldUpdate(row) {
  return { ...toFieldUpdate(row, spotId(row.spots)), spotName: row.spots.name };
}
