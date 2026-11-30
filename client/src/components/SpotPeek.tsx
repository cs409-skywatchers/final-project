import { Link } from 'react-router'
import type { SpotSummary } from '../api'
import { KIND_LABEL, spotPath } from '../lib/format'
import NightArt from './NightArt'
import { Close, Star } from './Icons'

/** The map's small card for the selected pin: a popup on desktop, a bottom card on a phone. */
export default function SpotPeek({ spot, onClose }: { spot: SpotSummary; onClose?: () => void }) {
  return (
    <div className="peek">
      <Link className="peek-link" to={spotPath(spot.id)}>
        <span className="peek-img"><NightArt seed={spot.id} /></span>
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
