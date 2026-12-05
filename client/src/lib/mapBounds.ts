import type { Bounds } from '../components/SpotMap'

export function inBounds(spot: { lat: number; lng: number }, bounds: Bounds) {
  if (spot.lat < bounds.south || spot.lat > bounds.north) return false
  const span = bounds.east - bounds.west
  if (Math.abs(span) >= 360) return true
  const wrap = (degrees: number) => ((degrees % 360) + 360) % 360
  return wrap(spot.lng - bounds.west) <= wrap(span)
}

type Point = { lat: number; lng: number }

/** Great-circle miles between two points. */
export function milesBetween(a: Point, b: Point) {
  const rad = (d: number) => (d * Math.PI) / 180
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lng - a.lng) / 2) ** 2
  return 3958.8 * 2 * Math.asin(Math.sqrt(Math.min(1, h)))
}

/** A circle the server can search (GET /spots takes a center and a radius). */
export interface Circle extends Point { radiusMi: number }

/**
 * The circle around the map's center that reaches its corners, times `pad`. Padding fetches a little past the edges,
 * so a small pan or a zoom in stays inside what was already loaded.
 */
export function viewCircle(b: Bounds, pad = 1): Circle {
  const lat = (b.south + b.north) / 2
  const lng = ((((b.west + b.east) / 2 + 180) % 360) + 360) % 360 - 180 // Leaflet's longitudes run past ±180 after a few laps
  const corner = Math.max(
    milesBetween({ lat, lng }, { lat: b.north, lng: lng + (b.east - b.west) / 2 }),
    milesBetween({ lat, lng }, { lat: b.south, lng: lng + (b.east - b.west) / 2 }),
  )
  return { lat, lng, radiusMi: Math.ceil(corner * pad) }
}

/** True when `inner` lies inside `outer`. */
export const covers = (outer: Circle, inner: Circle) => milesBetween(outer, inner) + inner.radiusMi <= outer.radiusMi
