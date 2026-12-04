import CampgroundPreview from './CampgroundPreview'
import { Link } from 'react-router'
import type { SpotSummary } from '../api'
import { KIND_LABEL, spotPath } from '../lib/format'
import { useSession } from '../state/session'
import NightArt from './NightArt'
import { Heart, Star } from './Icons'

export default function SpotCard({ spot, onHover }: { spot: SpotSummary; onHover?: (id: string | null) => void }) {
  const { saved, toggleSave } = useSession()
  const isSaved = saved.has(spot.id)
  return (
    <li className="card" onMouseEnter={() => onHover?.(spot.id)} onMouseLeave={() => onHover?.(null)} onFocus={() => onHover?.(spot.id)} onBlur={() => onHover?.(null)}>
      <Link className="card-link" to={spotPath(spot.id)}>
        <span className="card-media">
          {spot.kind === 'campground' ? <CampgroundPreview key={spot.id} spot={spot} /> : <NightArt seed={spot.id} />}
          {spot.rating && spot.rating.average >= 4.6 && <span className="badge">Community favorite</span>}
        </span>
        <span className="card-body">
          <span className="card-title">
            <span>{spot.name}</span>
            {spot.rating && <span className="rating"><Star /> {spot.rating.average.toFixed(1)}</span>}
          </span>
          <span className="card-line">{KIND_LABEL[spot.kind]} · {spot.distanceMi} mi away</span>
          <span className="card-facts">
            <span className="fact">Estimated Bortle <b>{spot.estimatedBortle}</b></span>
            <span className="fact">Overnight parking <b>{spot.overnightParking}</b></span>
            <span className="fact">Cell service <b>{spot.cellService}</b></span>
          </span>
        </span>
      </Link>
      <button
        className="heart-btn"
        aria-pressed={isSaved}
        aria-label={`${isSaved ? 'Unsave' : 'Save'} ${spot.name}`}
        onClick={() => toggleSave(spot.id)}
      >
        <Heart filled={isSaved} />
      </button>
    </li>
  )
}
