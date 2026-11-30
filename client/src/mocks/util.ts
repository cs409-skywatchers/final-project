import { HttpResponse } from 'msw'
import type { Answer, SpotDetail, SpotSummary } from '../api/contract'
import { COMMUNITY } from './data/community'
import * as db from './db'

export const apiError = (status: number, code: string, message: string, fields?: Record<string, string>) =>
  HttpResponse.json({ error: { code, message, fields } }, { status })

export interface RawSpot {
  id: string; name: string; lat: number; lng: number; state: string; kind: SpotSummary['kind']
  bortle: number; parking: Answer; cell: Answer; free?: true
}

let spots: Promise<RawSpot[]> | undefined
/** The trimmed Spot data loads on first use, so a build without mocks never ships it. Spots Members added come after it. */
export const loadSpots = async () => [
  ...(await (spots ??= import('./data/spots.json').then((m) => m.default as RawSpot[]))),
  ...db.added.all(),
]

export function miles(lat1: number, lng1: number, lat2: number, lng2: number) {
  const rad = (d: number) => (d * Math.PI) / 180
  const h = Math.sin(rad(lat2 - lat1) / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(rad(lng2 - lng1) / 2) ** 2
  return 3958.8 * 2 * Math.asin(Math.sqrt(h))
}

const avg = (n: number) => Math.round(n * 10) / 10

export function summarize(s: RawSpot, origin: { lat: number; lng: number }): SpotSummary {
  const c = COMMUNITY[s.id]
  const [acc, dark, safe] = c?.ratings ?? [0, 0, 0]
  return {
    id: s.id, name: s.name, lat: s.lat, lng: s.lng, state: s.state, kind: s.kind,
    estimatedBortle: s.bortle,
    overnightParking: c?.overnightParking ?? s.parking,
    cellService: c?.cellService ?? s.cell,
    free: s.free ? true : null,
    distanceMi: Math.round(miles(origin.lat, origin.lng, s.lat, s.lng)),
    rating: c ? { average: avg((acc + dark + safe) / 3), count: c.ratingCount } : null,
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
    parkingNote: c?.parkingNote ?? mine?.parkingNote ?? null,
    hazards: c?.hazards ?? mine?.hazards ?? null,
    viewingDirections: c?.viewingDirections ?? mine?.viewingDirections ?? null,
    rating: c && summary.rating ? { ...summary.rating, accessibility: c.ratings[0], darkness: c.ratings[1], safety: c.ratings[2] } : null,
    photoCount: c?.photoCount ?? 0,
    heroCameraSettings: c?.heroCamera ?? null,
  }
}
