import { Link } from 'react-router'
import type { SpotSummary } from '../api'
import { KIND_LABEL, spotPath } from '../lib/format'
import NightArt from './NightArt'
import { Star } from './Icons'

/** The map's small card for the selected pin: a popup on desktop, a bottom card on a phone. */
export default function SpotPeek({ spot }: { spot: SpotSummary }) {
  return (
    <Link className="peek" to={spotPath(spot.id)}>
      <span className="peek-img"><NightArt seed={spot.id} /></span>
      <span className="peek-body">
        <b>{spot.name}</b>
        <span className="card-line">
          {KIND_LABEL[spot.kind]} · Bortle {spot.estimatedBortle} · {spot.distanceMi} mi
        </span>
        {spot.rating && <span className="rating"><Star /> {spot.rating.average.toFixed(1)} ({spot.rating.count})</span>}
        <span className="peek-go">View spot →</span>
      </span>
    </Link>
  )
}
