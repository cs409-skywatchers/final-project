/**
 * The SkyWindow API contract as the client assumes it. The backend team reads this one file.
 * The client calls these routes through src/api/index.ts; in development a Mock Service Worker
 * (src/mocks/) answers them. Setting VITE_USE_MOCKS=false sends every request to VITE_API_URL.
 *
 * ## Backend asks
 *
 * What supabase/migrations lacks today, and what the client needs from it:
 *
 * 1. Overnight parking must be able to be unknown. Today it is a boolean; make it nullable
 *    (null = unknown) and return it as "yes" | "no" | "unknown" (see {@link Answer}).
 * 2. A Saved spots table: (member_id, spot_id, created_at), unique per pair, private to the Member.
 * 3. A kind on Field updates (status_updates): one of {@link FieldUpdateKind}.
 * 4. Structured hazards and viewing directions on Spots: {@link Hazard} and {@link Direction}
 *    lists (null = unknown, [] = none reported), instead of free text.
 * 5. Editing a Review: PUT /spots/:id/reviews/mine, one Review per Member per Spot.
 *
 * ## Conventions
 *
 * - Base URL: VITE_API_URL (for example http://localhost:3001/api). Routes below are relative to it.
 * - JSON in, JSON out. Authenticated routes send `Authorization: Bearer <token>`.
 * - A Spot's id is an opaque string (for example "atlas:233496"); the client URL-encodes it in paths.
 * - Unknown values: Overnight parking and Cell service are "unknown"; every other optional value is
 *   `null`. Lists are never null unless the field says so.
 * - Errors: any non-2xx response has the body {@link ApiErrorBody}. `fields` maps a request field
 *   name to a message the client shows next to that field. Statuses used: 400 bad request,
 *   401 missing or bad token, 404 unknown id, 409 conflict (taken email or username, a second
 *   Review), 422 invalid field.
 * - Distances are in miles, measured by the server from the `lat`/`lng` the client sends.
 */

/** Yes, no or unknown. Used for Overnight parking and Cell service. */
export type Answer = 'yes' | 'no' | 'unknown'

export type SpotKind = 'campground' | 'parking_lot' | 'state_park_reference' | 'member_spot'

export type FieldUpdateKind = 'road_access' | 'new_lighting' | 'gate_closure' | 'weather_ground' | 'other'

export type Hazard = 'steep_drop_offs' | 'uneven_footing' | 'wildlife' | 'flooding' | 'hunting_season' | 'unlit_trail'

export type Direction = 'north' | 'east' | 'south' | 'west'

export interface ApiErrorBody {
  error: { code: string; message: string; fields?: Record<string, string> }
}

/** Averages of the 1–5 star ratings in a Spot's Reviews. */
export interface Rating {
  average: number
  count: number
  accessibility: number
  darkness: number
  safety: number
}

/** What Browse needs for a card or a pin. */
export interface CatalogueEvidence {
  report: string
  carriers: string[]
  nearbyTests: number
  parkingScope: string | null
  parkingSource: string | null
  referencePhotos: { url: string; caption: string; credit: string; kind: string }[]
}

export interface SpotSummary {
  evidence?: CatalogueEvidence
  /** Present when a member pin inherits a nearby site's estimate. */
  bortleBasis?: 'nearby_catalogue'
  id: string
  name: string
  lat: number
  lng: number
  state: string
  kind: SpotKind
  /** Estimated Bortle, 1–9, in steps of 0.5 where the model is between classes. */
  estimatedBortle: number
  overnightParking: Answer
  cellService: Answer
  /** true when entry is confirmed free; null when the fee is unknown. */
  free: boolean | null
  /** Miles from the `lat`/`lng` of the request. */
  distanceMi: number
  /** null when the Spot has no Reviews. */
  rating: { average: number; count: number } | null
}

export interface Review {
  id: string
  spotId: string
  author: { id: string; username: string }
  accessibility: number
  darkness: number
  safety: number
  text: string
  /** Night photo settings, e.g. "Sony A7 III · 20mm · f/1.8 · 15s · ISO 3200"; null when none. */
  cameraSettings: string | null
  createdAt: string
  updatedAt: string | null
}

export interface FieldUpdate {
  id: string
  spotId: string
  kind: FieldUpdateKind
  text: string
  author: { id: string; username: string }
  createdAt: string
}

export interface SpotDetail extends SpotSummary {
  /** How to find the Spot and where to park, in the words of Members. null = unknown. */
  gettingThere: string | null
  terrain: string | null
  horizon: string | null
  parkingNote: string | null
  hazards: Hazard[] | null
  viewingDirections: Direction[] | null
  rating: Rating | null
  photoCount: number
  /** Camera settings of the first Night photo; null when there is none. */
  heroCameraSettings: string | null
  /** The Member who added this Spot; null for catalogue Spots and for Members who deleted their account. */
  addedBy: { id: string; username: string } | null
  /** Latest Reviews, newest first (at most 4). */
  reviews: Review[]
  /** Latest Field updates, newest first (at most 3). */
  fieldUpdates: FieldUpdate[]
}

export interface Member {
  id: string
  username: string
  email: string
}

export interface Photo {
  id: string
  spotId: string
  kind: 'night' | 'daytime'
  cameraSettings: string | null
  author: { id: string; username: string }
  createdAt: string
  /** null when there is no file; the client then draws a placeholder. */
  url: string | null
}

// ---- Requests and responses, one entry per route ----------------------------------------------

/** GET /spots — every Spot matching the filters, darkest first and then nearest. No paging. */
export interface ListSpotsQuery {
  lat: number
  lng: number
  /** Omitted = any distance. */
  maxDistanceMi?: number
  /** Omitted = any Bortle. Keeps Spots with Estimated Bortle <= this. */
  maxBortle?: number
  /** "yes" keeps only Spots where the answer is yes (unknown and no are dropped). */
  overnightParking?: 'yes'
  cellService?: 'yes'
  /** true keeps only the caller's Saved spots; needs a token. */
  saved?: true
}
export interface ListSpotsResponse {
  spots: SpotSummary[]
  /**
   * For each active yes-only filter: how many more Spots would match everything else if
   * unknown counted as a match. 0 when the filter is off.
   */
  hiddenUnknown: { overnightParking: number; cellService: number }
}

/** GET /spots/:id?lat&lng → SpotDetail (distanceMi measured from lat/lng; 404 for an unknown id). */

/** POST /auth/signup → 201 AuthResponse. 409 {email|username} taken; 422 password under 8 characters. */
export interface SignupRequest { username: string; email: string; password: string }
/** POST /auth/login → AuthResponse. 401 for a wrong email or password. */
export interface LoginRequest { email: string; password: string }
export interface AuthResponse { token: string; member: Member }

/** GET /me → Member (401 without a valid token). */
/**
 * DELETE /me → 204. Deletes the Member and their Reviews, Photos, Field updates and Saved spots.
 * Spots they added stay, with addedBy null. 422 {password} when the password is wrong.
 */
export interface DeleteAccountRequest { password: string }
/** DELETE /spots/:id → 204. 403 unless the caller added the Spot; 409 once another Member has posted there. */

/** GET /me/saved → { spotIds }. PUT /me/saved/:spotId and DELETE /me/saved/:spotId → 204, both idempotent. */
export interface SavedResponse { spotIds: string[] }

/** GET /spots/:id/reviews → Review[] (all, newest first). */
/** POST /spots/:id/reviews → 201 Review; 409 if the Member already reviewed this Spot. */
export interface ReviewRequest {
  accessibility: number
  darkness: number
  safety: number
  text: string
  cameraSettings?: string | null
}
/** PUT /spots/:id/reviews/mine → Review (edit the caller's own Review; 404 if none). */
/** DELETE /spots/:id/reviews/mine → 204 (delete the caller's own Review; 404 if none). Its Photos stay. */

/** GET /spots/:id/field-updates → FieldUpdate[] (newest first). */
/** POST /spots/:id/field-updates → 201 FieldUpdate. */
export interface FieldUpdateRequest { kind: FieldUpdateKind; text: string }

/**
 * POST /spots/:id/photos → 201 Photo. multipart/form-data with `file` (an image), `kind`
 * ("night" | "daytime") and an optional `cameraSettings` text, e.g. "Sony A7 III · 20mm · f/1.8 · 15s · ISO 3200".
 * GET /spots/:id/photos → { night, daytime }, newest first.
 */
export interface PhotosResponse { night: Photo[]; daytime: Photo[] }

/** POST /spots → 201 SpotSummary (distanceMi 0). A new Spot from a Member. */
export interface NewSpotRequest {
  name: string
  lat: number
  lng: number
  overnightParking: Answer
  cellService: Answer
  terrain?: string | null
  horizon?: string | null
  parkingNote?: string | null
  gettingThere?: string | null
  hazards?: Hazard[] | null
  viewingDirections?: Direction[] | null
}
