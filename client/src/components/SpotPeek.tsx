import CampgroundPreview from './CampgroundPreview'
import { Link } from 'react-router'
import { useEffect, useState } from 'react'
import { listPhotos, type SpotSummary } from '../api'
import { KIND_LABEL, spotPath } from '../lib/format'
import NightArt from './NightArt'
import SoftImage from './SoftImage'
import { Close } from './Icons'

/** The map's small card for the selected pin: a popup on desktop, a bottom card on a phone. */
export default function SpotPeek({ spot, onClose }: { spot: SpotSummary; onClose?: () => void }) {
  const [uploads, setUploads] = useState<{ id: string; photos: { url: string; caption: string; kind: string }[] } | null>(null)
  useEffect(() => {
    const controller = new AbortController()
    listPhotos(spot.id, controller.signal).then(result => {
      const photos = (['daytime', 'night'] as const).flatMap(kind => {
        const match = result[kind].find(p => p.url)
        return match?.url ? [{ url: match.url, caption: kind + ' photo by ' + match.author.username, kind }] : []
      })
      if (!controller.signal.aborted) setUploads({ id: spot.id, photos })
    }).catch(() => { /* Catalogue photos remain available. */ })
    return () => controller.abort()
  }, [spot.id])
  const references = (spot.evidence?.referencePhotos ?? []).map(p => ({
    url: p.url, caption: [p.caption, p.credit].filter(Boolean).join(' · '),
    kind: p.kind === 'night_reference' ? 'night' : 'daytime',
  }))
  const candidates = [...(uploads?.id === spot.id ? uploads.photos : []), ...references]
  const photos = candidates.filter((p, i) => candidates.findIndex(other => other.kind === p.kind) === i)
  const daytimeUpload = uploads?.id === spot.id ? uploads.photos.find(p => p.kind === 'daytime') : undefined
  return (
    <div className="peek">
      <Link className="peek-link" to={spotPath(spot.id)}>
        <span className={'peek-img' + (photos.length || spot.kind === 'campground' ? ' with-photos' : '')}>
          {spot.kind === 'campground' ? (
            <>
              <CampgroundPreview key={spot.id} spot={spot} preferred={daytimeUpload && {
                url: daytimeUpload.url, caption: daytimeUpload.caption, credit: 'Community photo',
              }} />
              {photos.filter(p => p.kind === 'night').map(p => <SoftImage key={p.url} tone="night" src={p.url} alt={p.caption} title={p.caption} />)}
            </>
          ) : photos.length ? photos.map(p => <SoftImage key={p.url} tone={p.kind === 'night' ? 'night' : 'day'} src={p.url} alt={p.caption || p.kind + ' reference photo'} title={p.caption} />) : <NightArt seed={spot.id} />}
        </span>
        <span className="peek-body">
          <span className="peek-title">
            <b>{spot.name}</b>
            {spot.rating && <span className="rating">★ {spot.rating.average.toFixed(1)} ({spot.rating.count})</span>}
          </span>
          <span className="card-line">
            {KIND_LABEL[spot.kind]} · Bortle {spot.estimatedBortle} · {spot.distanceMi} mi
          </span>
          <span className="peek-go">View spot →</span>
        </span>
      </Link>
      {onClose && <button className="peek-close" aria-label="Close preview" onClick={onClose}><Close size={18} /></button>}
    </div>
  )
}
