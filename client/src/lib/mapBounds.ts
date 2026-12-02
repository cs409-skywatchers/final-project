import type { Bounds } from '../components/SpotMap'

export function inBounds(spot: { lat: number; lng: number }, bounds: Bounds) {
  if (spot.lat < bounds.south || spot.lat > bounds.north) return false
  const span = bounds.east - bounds.west
  if (Math.abs(span) >= 360) return true
  const wrap = (degrees: number) => ((degrees % 360) + 360) % 360
  return wrap(spot.lng - bounds.west) <= wrap(span)
}
