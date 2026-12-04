import { HttpResponse } from 'msw'
import type { Answer, SpotDetail, SpotSummary } from '../api/contract'
import { COMMUNITY } from './data/community'
import * as db from './db'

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

export function summarize(s: RawSpot, origin: { lat: number; lng: number }): SpotSummary {
  const { stars: [acc, dark, safe], count } = ratingsFor(s.id)
  return {
    id: s.id, name: s.name, lat: s.lat, lng: s.lng, state: s.state, kind: s.kind,
    evidence: s.evidence,
    estimatedBortle: s.bortle, bortleBasis: s.bortleBasis,
    overnightParking: s.parking,
    cellService: s.cell,
    free: s.free ? true : null,
    distanceMi: Math.round(miles(origin.lat, origin.lng, s.lat, s.lng)),
    rating: count ? { average: avg((acc + dark + safe) / 3), count } : null,
  }
}

export const detailBase = (s: RawSpot, origin: { lat: number; lng: number }): Omit<SpotDetail, 'reviews' | 'fieldUpdates'> => {
  const c = COMMUNITY[s.id]
  const mine = db.added.all().find((a) => a.id === s.id)
  const summary = summarize(s, origin)
  return {
    ...summary,
    gettingThere: c?.gettingThere ?? mine?.gettingThere ?? null,
    terrain: c?.terrain ?? mine?.terrain ?? null,
    horizon: c?.horizon ?? mine?.horizon ?? null,
    parkingNote: mine?.parkingNote ?? s.evidence?.parkingScope ?? null,
    hazards: c?.hazards ?? mine?.hazards ?? null,
    viewingDirections: c?.viewingDirections ?? mine?.viewingDirections ?? null,
    rating: summary.rating ? { ...summary.rating, accessibility: avg(ratingsFor(s.id).stars[0]), darkness: avg(ratingsFor(s.id).stars[1]), safety: avg(ratingsFor(s.id).stars[2]) } : null,
    photoCount: (c?.photoCount ?? 0) + db.photos.all().filter((p) => p.spotId === s.id).length,
    heroCameraSettings: c?.heroCamera ?? null,
    addedBy: db.addedBy(s.id),
  }
}
