import { HttpResponse } from 'msw'
import type { Answer, FieldUpdate, Review, SpotDetail, SpotSummary } from '../api/contract'
import { COMMUNITY } from './data/community'
import * as db from './db'
import { listEvidence } from '../../../shared/catalogue.mjs'

export const apiError = (status: number, code: string, message: string, fields?: Record<string, string>) =>
  HttpResponse.json({ error: { code, message, fields } }, { status })

export interface RawSpot {
  id: string; name: string; lat: number; lng: number; state: string; kind: SpotSummary['kind']
  evidence?: SpotSummary['evidence']
  bortleBasis?: SpotSummary['bortleBasis']
  bortle: number; parking: Answer; cell: Answer; free?: true
}

let spots: Promise<RawSpot[]> | undefined
/** The trimmed Spot data loads on first use, so a build without mocks never ships it. Spots Members added come after it. */
export const loadSpots = async () => [
  ...(await (spots ??= import('./data/spots.json').then((m) => m.default as RawSpot[]))),
  ...db.added.all().map(s => ({
    ...s,
    // Older demo pins used parking_lot and always borrowed the nearest Bortle.
    bortleBasis: s.kind === 'member_spot' ? s.bortleBasis : 'nearby_catalogue' as const,
    kind: 'member_spot' as const,
  })),
]

export function miles(lat1: number, lng1: number, lat2: number, lng2: number) {
  const rad = (d: number) => (d * Math.PI) / 180
  const h = Math.sin(rad(lat2 - lat1) / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lng2 - lng1) / 2) ** 2
  return 3958.8 * 2 * Math.asin(Math.sqrt(Math.min(1, h)))
}

const avg = (n: number) => Math.round(n * 10) / 10

/** The prototype's community ratings, counted as `ratingCount` Reviews, plus the Reviews Members wrote. */
function ratingsFor(id: string): { stars: [number, number, number]; count: number } {
  const c = COMMUNITY[id]
  const mine = db.reviews.all().filter((r) => r.spotId === id)
  const count = (c?.ratingCount ?? 0) + mine.length
  const stars = [0, 1, 2].map((i) => {
    const sum = (c ? c.ratings[i] * c.ratingCount : 0) + mine.reduce((t, r) => t + [r.accessibility, r.darkness, r.safety][i], 0)
    return count ? sum / count : 0
  }) as [number, number, number]
  return { stars, count }
}

export function summarize(s: RawSpot, origin: { lat: number; lng: number }, full = false): SpotSummary {
  const { stars: [acc, dark, safe], count } = ratingsFor(s.id)
  // The first photo posted here, the same as the server's coverPhoto.
  const first = db.photos.all().filter((p) => p.spotId === s.id && p.url).sort((a, b) => a.createdAt.localeCompare(b.createdAt))[0]
  return {
    id: s.id, name: s.name, lat: s.lat, lng: s.lng, state: s.state, kind: s.kind,
    evidence: full ? s.evidence : listEvidence(s.evidence),
    estimatedBortle: s.bortle, bortleBasis: s.bortleBasis,
    overnightParking: s.parking,
    cellService: s.cell,
    free: s.free ? true : null,
    distanceMi: Math.round(miles(origin.lat, origin.lng, s.lat, s.lng)),
    rating: count ? { average: avg((acc + dark + safe) / 3), count } : null,
    ...(first && { coverPhoto: { url: first.url!, caption: first.caption ?? '', credit: '' } }),
  }
}

const seedAuthor = (username: string) => ({ id: `author-${username.toLowerCase()}`, username })

/** Every Review of a Spot, newest first: the Members' and the prototype's community ones. GET /reviews and the detail share it. */
export function allReviews(id: string): Review[] {
  const entry = COMMUNITY[id]
  return [
    ...db.reviews.all().filter((r) => r.spotId === id),
    ...(entry?.reviews ?? []).map(([by, date, text, cameraSettings], i) => ({
      id: `${id}:review:${i}`, spotId: id, author: seedAuthor(by), text, cameraSettings,
      accessibility: entry.ratings[0], darkness: entry.ratings[1], safety: entry.ratings[2],
      createdAt: new Date(date).toISOString(), updatedAt: null, visitedOn: null,
    })),
  ]
}

/** Every Field update of a Spot, newest first. */
export function allUpdates(id: string): FieldUpdate[] {
  const entry = COMMUNITY[id]
  return [
    ...db.updates.all().filter((u) => u.spotId === id),
    ...(entry?.updates ?? []).map(([kind, text, hoursAgo, by], i) => ({
      id: `${id}:update:${i}`, spotId: id, kind, text, author: seedAuthor(by),
      createdAt: new Date(Date.now() - hoursAgo * 3_600_000).toISOString(), updatedAt: null,
    })),
  ]
}

export const detailBase = (s: RawSpot, origin: { lat: number; lng: number }): Omit<SpotDetail, 'reviews' | 'fieldUpdates'> => {
  const c = COMMUNITY[s.id]
  const mine = db.added.all().find((a) => a.id === s.id)
  const summary = summarize(s, origin, true)
  return {
    ...summary,
    gettingThere: c?.gettingThere ?? mine?.gettingThere ?? null,
    terrain: c?.terrain ?? mine?.terrain ?? null,
    horizon: c?.horizon ?? mine?.horizon ?? null,
    parkingNote: mine?.parkingNote ?? s.evidence?.parkingScope ?? null,
    accessHours: mine?.accessHours ?? null,
    description: mine?.description ?? null,
    parkingCapacity: mine?.parkingCapacity ?? s.evidence?.parkingCapacity ?? null,
    hazards: c?.hazards ?? mine?.hazards ?? null,
    viewingDirections: c?.viewingDirections ?? mine?.viewingDirections ?? null,
    rating: summary.rating ? { ...summary.rating, accessibility: avg(ratingsFor(s.id).stars[0]), darkness: avg(ratingsFor(s.id).stars[1]), safety: avg(ratingsFor(s.id).stars[2]) } : null,
    photoCount: (c?.photoCount ?? 0) + db.photos.all().filter((p) => p.spotId === s.id).length,
    heroCameraSettings: c?.heroCamera ?? null,
    addedBy: db.addedBy(s.id),
  }
}
