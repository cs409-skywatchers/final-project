import { useState } from 'react'
import type { SpotSummary } from '../api'
import { aerialPhoto } from '../../../skywindow-map/skywindow_data/aerial-photo.mjs'
import NightArt from './NightArt'
import SoftImage from './SoftImage'

type Photo = { url: string; caption: string; credit: string }

/** A broken external photo falls through to the next source for this same location. */
export default function CampgroundPreview({ spot, preferred }: { spot: SpotSummary; preferred?: Photo }) {
  const [failed, setFailed] = useState<string[]>([])
  const refs = spot.evidence?.referencePhotos ?? []
  const source = refs.find(p => p.kind === 'operator_photo' || p.kind === 'location_reference') ?? refs[0]
  const aerial = aerialPhoto(spot.lat, spot.lng)
  const photo = [preferred, source, aerial].find(p => p && !failed.includes(p.url))
  if (!photo) return <NightArt seed={spot.id} />

  const label = photo === aerial ? 'Aerial · USGS' : photo.credit
  return (
    <span className="campground-preview">
      <SoftImage key={photo.url} tone={photo === aerial ? 'aerial' : 'day'} src={photo.url} loading="lazy"
        alt={photo.caption || spot.name} title={[photo.caption, photo.credit].filter(Boolean).join(' · ')}
        onError={() => setFailed(urls => [...urls, photo.url])} />
      {label && <small className="photo-credit">{label}</small>}
    </span>
  )
}
