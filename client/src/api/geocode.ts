export interface Place { label: string; lat: number; lng: number }

interface GeocodeResult { name: string; admin1?: string; latitude: number; longitude: number }

/** Open-Meteo geocoding, called straight from the browser (no SkyWindow route involved). */
export async function geocode(name: string, near: Place, signal?: AbortSignal): Promise<Place | null> {
  const url = new URL('https://geocoding-api.open-meteo.com/v1/search')
  url.search = new URLSearchParams({ name, count: '10', language: 'en', format: 'json', countryCode: 'US' }).toString()
  const res = await fetch(url, { signal })
  if (!res.ok) throw new Error('Place search failed')
  const { results } = (await res.json()) as { results?: GeocodeResult[] }
  // Several towns share a name; the one nearest the current start is the one meant.
  const dist = (r: GeocodeResult) => Math.hypot(r.latitude - near.lat, (((r.longitude - near.lng + 540) % 360) - 180) * Math.cos((near.lat * Math.PI) / 180))
  const r = results?.reduce((best, c) => (dist(c) < dist(best) ? c : best))
  return r ? { label: r.admin1 ? `${r.name}, ${r.admin1}` : r.name, lat: r.latitude, lng: r.longitude } : null
}

/** "40.1, -88.2" (or "40.1 -88.2") -> a Place, or null if the text is not a latitude and longitude. */
export function parseCoordinates(text: string): Place | null {
  const m = text.trim().match(/^(-?\d{1,2}(?:\.\d+)?)\s*[,\s]\s*(-?\d{1,3}(?:\.\d+)?)$/)
  if (!m) return null
  const lat = +m[1], lng = +m[2]
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null
  return { label: `${lat.toFixed(2)}, ${lng.toFixed(2)}`, lat, lng }
}
