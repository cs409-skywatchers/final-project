import type { Direction, FieldUpdateKind, Hazard, SpotKind } from '../api'

export const KIND_LABEL: Record<SpotKind, string> = {
  member_spot: 'Member-added spot', campground: 'Campground', parking_lot: 'Parking lot', state_park_reference: 'State park',
}
export const UPDATE_KIND_LABEL: Record<FieldUpdateKind, string> = {
  road_access: 'Road or access', new_lighting: 'New lighting', gate_closure: 'Gate or closure',
  weather_ground: 'Weather or ground', other: 'Other',
}
export const HAZARD_LABEL: Record<Hazard, string> = {
  steep_drop_offs: 'Steep drop-offs', uneven_footing: 'Uneven footing', wildlife: 'Wildlife',
  flooding: 'Flooding', hunting_season: 'Hunting season', unlit_trail: 'Unlit trail',
}
export const DIRECTION_LABEL: Record<Direction, string> = { north: 'North', east: 'East', south: 'South', west: 'West' }


export function relativeTime(iso: string, now = Date.now()) {
  const hours = Math.round((now - Date.parse(iso)) / 3_600_000)
  if (now - Date.parse(iso) < 3_600_000) return 'just now'
  const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' })
  if (hours < 24) return rtf.format(-hours, 'hour')
  if (hours < 24 * 14) return rtf.format(-Math.round(hours / 24), 'day')
  if (hours < 24 * 60) return rtf.format(-Math.round(hours / 168), 'week')
  return rtf.format(-Math.round(hours / 720), 'month')
}

export const monthYear = (iso: string) =>
  new Date(iso).toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' })

export const spotPath = (id: string) => `/spots/${encodeURIComponent(id)}`

// Placeholder sky colours (the design's NIGHT table), picked by a stable hash of the Spot id.
const NIGHT: [string, string][] = [['#081230', '#1C2A4A'], ['#0B1028', '#2A2350'], ['#06141F', '#1B3A4A'], ['#120A24', '#2C1E46'], ['#0A0F1E', '#22304F']]
export function skyFor(seed: string | number): [string, string] {
  const n = typeof seed === 'number' ? seed : [...seed].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7)
  return NIGHT[Math.abs(n) % NIGHT.length]
}
