import { searchUSCities } from '../../../skywindow-map/skywindow_data/spot-search.mjs'

export interface Place { label: string; lat: number; lng: number }

/** Accepts a city or city and state. Among valid candidates, prefer the nearest. */
export async function geocode(name: string, near: Place, signal?: AbortSignal): Promise<Place | null> {
  const results = await searchUSCities(name, { signal })
  const angularDistance = ({ coordinates: [lng, lat] }: typeof results[number]) => {
    const rad = Math.PI / 180
    return Math.sin((lat - near.lat) * rad / 2) ** 2
      + Math.cos(lat * rad) * Math.cos(near.lat * rad) * Math.sin((lng - near.lng) * rad / 2) ** 2
  }
  const nearest = results.reduce<typeof results[number] | null>((best, place) =>
    !best || angularDistance(place) < angularDistance(best) ? place : best, null)
  return nearest ? {
    label: [nearest.name, nearest.state].filter(Boolean).join(', '),
    lat: nearest.coordinates[1], lng: nearest.coordinates[0],
  } : null
}

/** "40.1, -88.2" (or "40.1 -88.2") -> a Place, or null if the text is not a latitude and longitude. */
export function parseCoordinates(text: string): Place | null {
  const m = text.trim().match(/^(-?\d{1,2}(?:\.\d+)?)\s*[,\s]\s*(-?\d{1,3}(?:\.\d+)?)$/)
  if (!m) return null
  const lat = +m[1], lng = +m[2]
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null
  return { label: `${lat.toFixed(2)}, ${lng.toFixed(2)}`, lat, lng }
}
