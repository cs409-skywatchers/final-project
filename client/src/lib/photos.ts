import { aerialPhoto } from '../../../skywindow-map/skywindow_data/aerial-photo.mjs'
import type { PhotosResponse, SpotDetail } from '../api'
import type { GalleryPhoto } from '../components/Lightbox'
import { monthYear, takenText } from './format'

/**
 * Every real picture of a Spot, best first: Members' night photos, the operator's photos, Members' daytime photos,
 * and last the aerial view of the pin, which every Spot has.
 */
export function photosOf(spot: SpotDetail, members: PhotosResponse | null): GalleryPhoto[] {
  const byMember = (kind: 'night' | 'daytime') => (members?.[kind] ?? []).flatMap((p) => p.url ? [{
    url: p.url, caption: p.caption || (kind === 'night' ? 'Night sky' : 'Daytime access'), tone: kind === 'night' ? 'night' as const : 'day' as const,
    credit: `${p.author.username} · ${p.takenAt ? `taken ${takenText(p.takenAt)}` : monthYear(p.createdAt)}`,
    detail: [p.cameraSettings, p.lens].filter(Boolean).join(' · ') || null, photo: p,
  }] : [])
  const operator = (spot.evidence?.referencePhotos ?? []).map((p) => ({
    url: p.url, caption: p.caption || spot.name, credit: p.credit, tone: p.kind === 'night_reference' ? 'night' as const : 'day' as const,
  }))
  const aerial = aerialPhoto(spot.lat, spot.lng)
  const all = [...byMember('night'), ...operator, ...byMember('daytime'), ...(aerial ? [{ url: aerial.url, caption: 'Aerial view of the pin', credit: 'USGS', tone: 'aerial' as const }] : [])]
  return all.filter((p, i) => all.findIndex((q) => q.url === p.url) === i)
}
