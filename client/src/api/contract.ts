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

/** How a booking works at a catalogue site. */
export type Booking = 'reservable' | 'first-come' | 'partly' | 'seasonal'

/**
 * What the source catalogue knows about a site. Lists (GET /spots) carry the first six fields and at most one
 * reference photo; GET /spots/:id carries everything. Fields after referencePhotos are absent on rows imported
 * before they existed, so treat a missing one as unknown.
 */
export interface CatalogueEvidence {
  report: string
  carriers: string[]
  nearbyTests: number
  parkingScope: string | null
  parkingSource: string | null
  /** Operator photos, daytime first (up to four), then night references. */
  referencePhotos: { url: string; caption: string; credit: string; kind: string }[]
  /** Carrier -> networks predicted outdoors (FCC), e.g. { Verizon: ['4G LTE', '5G'] }. */
  networks?: Record<string, string[]>
  /** The operator's own words on cell signal, e.g. "Yes - year round". */
  cellNote?: string | null
  /** Managing agency code: FS, NPS, USACE, BLM, BOR, FWS, … */
  agency?: string | null
  recreationArea?: string | null
  operatorPage?: string | null
  booking?: Booking | null
  nearestTown?: { name: string; mi: number } | null
  /** Modelled zenith sky brightness in mag/arcsec²; higher is darker. */
  skyBrightness?: number | null
  /** NPS lots: true when the lot is open around the clock. */
  open24h?: boolean | null
  parkingCapacity?: number | null
  /** The operator's description (NPS lots). */
  notes?: string | null
  /** The catalogue page the record came from. */
  source?: string | null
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
  /** Member-added spots: the photo the list card shows (the first night photo, else the first daytime one). */
  coverPhoto?: { url: string; caption: string; credit: string }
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
  /** The night of the visit, "YYYY-MM-DD"; null when the Member did not say. */
  visitedOn: string | null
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
  /** null until the author edits it. */
  updatedAt: string | null
}

export interface SpotDetail extends SpotSummary {
  /** How to find the Spot and where to park, in the words of Members. null = unknown. */
  gettingThere: string | null
  terrain: string | null
  horizon: string | null
  parkingNote: string | null
  /** Gate or lot hours, e.g. "Closes at 10:00 PM · opens at 6:00 AM". null = unknown. */
  accessHours: string | null
  /** What the spot is like, from the Member who added it. null for catalogue Spots and when not given. */
  description: string | null
  /** How many cars fit: the Member's count, else the catalogue's. null = unknown. */
  parkingCapacity: number | null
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
  caption: string | null
  /** The lens, e.g. "Sigma 14mm F1.8 DG HSM | Art". */
  lens: string | null
  /** When the camera says it was taken (its own clock); null when unknown. */
  takenAt: string | null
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
  /** Comma-separated {@link SpotKind}s, e.g. "campground,parking_lot". Omitted = every kind. 400 for an unknown kind. */
  kind?: string
  /** true keeps only Spots whose entry is confirmed free (entrance_fee 0); unknown fees are dropped. */
  free?: true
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

/**
 * GET /spots/search?q&lat&lng → { spots: SpotMatch[] }: up to 8 Spots whose name (or, for catalogue sites,
 * recreation area) contains every word of q. Names starting with q first, then nearest. 400 unless q has 2 to 80 characters.
 */
export interface SpotMatch {
  id: string
  name: string
  state: string
  kind: SpotKind
  lat: number
  lng: number
  distanceMi: number
  /** The park or forest a catalogue site belongs to, e.g. "Buffalo National River". */
  area: string | null
}
export interface SearchSpotsResponse { spots: SpotMatch[] }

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
/** PATCH /me → Member. 422 { username } for under 3 or over 30 characters; 409 { username } when another Member has it. */
export interface EditAccountRequest { username: string }
/** PUT /me/password → 204. 422 { currentPassword } when it is wrong; 422 { newPassword } under 8 characters or the same as the current one. */
export interface ChangePasswordRequest { currentPassword: string; newPassword: string }
/** DELETE /spots/:id → 204. 403 unless the caller added the Spot; 409 once another Member has posted there. */

/** GET /me/saved → { spotIds }. PUT /me/saved/:spotId and DELETE /me/saved/:spotId → 204, both idempotent. */
export interface SavedResponse { spotIds: string[] }

/** GET /me/spots → MySpot[] (the Spots the caller added, newest first; 401 without a token). */
export interface MySpot { id: string; name: string; state: string | null; createdAt: string }
/** GET /me/reviews → MyReview[] (the caller's Reviews, newest first): a Review plus the name of its Spot. */
export interface MyReview extends Review { spotName: string }
/** GET /me/field-updates → MyFieldUpdate[] (the caller's Field updates, newest first), each with the name of its Spot. */
export interface MyFieldUpdate extends FieldUpdate { spotName: string }
/** GET /me/photos → MyPhoto[] (the caller's Photos, newest first), each with the name of its Spot. */
export interface MyPhoto extends Photo { spotName: string }

/** GET /spots/:id/reviews → Review[] (all, newest first). */
/** POST /spots/:id/reviews → 201 Review; 409 if the Member already reviewed this Spot. */
export interface ReviewRequest {
  accessibility: number
  darkness: number
  safety: number
  text: string
  cameraSettings?: string | null
  /** "YYYY-MM-DD", not in the future. */
  visitedOn?: string | null
}
/** PUT /spots/:id/reviews/mine → Review (edit the caller's own Review; 404 if none). */
/** DELETE /spots/:id/reviews/mine → 204 (delete the caller's own Review; 404 if none). Its Photos stay. */

/** GET /spots/:id/field-updates → FieldUpdate[] (newest first). */
/** POST /spots/:id/field-updates → 201 FieldUpdate. */
/** PATCH /spots/:id/field-updates/:updateId → FieldUpdate (the author's own; sets updatedAt). DELETE → 204. 404 if not theirs. */
export interface FieldUpdateRequest { kind: FieldUpdateKind; text: string }

/**
 * POST /spots/:id/photos → 201 Photo. multipart/form-data with `file` (an image), `kind`
 * ("night" | "daytime") and optional `cameraSettings` text, e.g. "Sony A7 III · 20mm · f/1.8 · 15s · ISO 3200",
 * `caption` (at most 280 characters), `lens` (at most 120) and `takenAt` (an ISO date-time, from EXIF).
 * GET /spots/:id/photos → { night, daytime }, newest first.
 */
export interface PhotosResponse { night: Photo[]; daytime: Photo[] }
/** PATCH /spots/:id/photos/:photoId → Photo (the poster's own; only the fields sent change). DELETE → 204, file and all. */
export interface PhotoEditRequest { caption?: string | null; lens?: string | null; kind?: Photo['kind']; cameraSettings?: string | null }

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
  /** At most 120 characters. */
  accessHours?: string | null
  gettingThere?: string | null
  hazards?: Hazard[] | null
  viewingDirections?: Direction[] | null
  /** At most 2000 characters. */
  description?: string | null
  /** A whole number of cars, 0 to 10000. */
  parkingCapacity?: number | null
}

/**
 * PATCH /spots/:id → 204. The Member who added the Spot changes its details: any {@link NewSpotRequest} field
 * except lat and lng, and only the fields sent change (null clears one). 403 for anyone else and for catalogue Spots.
 */
export type EditSpotRequest = Partial<Omit<NewSpotRequest, 'lat' | 'lng'>>
