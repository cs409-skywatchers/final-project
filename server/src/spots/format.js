// Turns database rows into the shapes in client/src/api/contract.ts.
// Pure functions (no database), so they're easy to test: see server/test/format.test.js.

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

/** A list_spots / get_spot row -> SpotSummary. */
export function toSummary(row) {
  return {
    id: spotId(row),
    name: row.name,
    lat: row.lat,
    lng: row.lng,
    state: row.state,
    // Member spots have no kind (null in the database), but the contract's SpotKind has no
    // value for them and the client labels every card by kind. 'parking_lot' matches the
    // client's mock until the contract gets a kind for member spots.
    kind: row.kind ?? 'parking_lot',
    estimatedBortle: row.bortle == null ? null : Number(row.bortle),
    overnightParking: toAnswer(row.has_overnight_parking),
    cellService: toAnswer(row.has_cell_service),
    free: toFree(row.entrance_fee),
    distanceMi: Math.round(row.distance_m / METERS_PER_MILE),
    rating: toRating(row),
  };
}

/**
 * GET /spots filtering and sorting, the same rules as the client's mock:
 * a yes-only filter keeps only "yes", and hiddenUnknown counts the spots that
 * would also match if "unknown" counted. Darkest first, then nearest.
 */
export function filterSpots(summaries, { overnightParking = false, cellService = false } = {}) {
  const hiddenUnknown = { overnightParking: 0, cellService: 0 };
  const spots = summaries.filter((s) => {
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
    cameraSettings: null, // reviews have no camera settings column yet
    createdAt: row.created_at,
    updatedAt: null, // reviews have no updated_at column yet (contract "Backend ask" 5)
  };
}

/** A status_updates row with users(id, username) embedded -> FieldUpdate. */
export function toFieldUpdate(row, id) {
  return {
    id: row.id,
    spotId: id,
    kind: 'other', // status_updates has no kind column yet (contract "Backend ask" 3)
    text: row.message,
    author: author(row.users),
    createdAt: row.created_at,
  };
}

/** get_spot row + latest reviews, field updates and first night photo -> SpotDetail. */
export function toDetail(row, { reviews, fieldUpdates, heroPhoto }) {
  const id = spotId(row);
  return {
    ...toSummary(row),
    gettingThere: row.access_tips ?? null,
    terrain: row.terrain ?? null,
    horizon: row.horizon_notes ?? null,
    parkingNote: row.parking_notes ?? null,
    // null = unknown, [] = none reported (migration 005)
    hazards: row.hazards ?? null,
    viewingDirections: row.viewing_directions ?? null,
    rating: toRating(row, { categories: true }),
    photoCount: row.photo_count ?? 0,
    heroCameraSettings: cameraSettings(heroPhoto),
    reviews: reviews.map((r) => toReview(r, id)),
    fieldUpdates: fieldUpdates.map((u) => toFieldUpdate(u, id)),
  };
}
