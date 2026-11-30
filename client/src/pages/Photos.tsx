import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { listPhotos, type PhotosResponse } from '../api'
import { Back, Upload } from '../components/Icons'
import PhotoTile from '../components/PhotoTile'
import { spotPath } from '../lib/format'
import { useSpotDetail } from '../lib/useSpotDetail'
import { useSession } from '../state/session'

const tabs = [['night', 'Night sky'], ['daytime', 'Daytime access']] as const

export default function Photos() {
  const id = useParams().id!
  const { spot, missing } = useSpotDetail(id)
  const { requireLogin, version } = useSession()
  const navigate = useNavigate()
  const [photos, setPhotos] = useState<PhotosResponse | null>(null)
  const [tab, setTab] = useState<(typeof tabs)[number][0]>('night')

  useEffect(() => { listPhotos(id).then(setPhotos) }, [id, version])

  if (missing) {
    return (
      <main className="placeholder">
        <h1>We could not find this Spot</h1>
        <Link className="btn btn-outline" to="/">Back to all Spots</Link>
      </main>
    )
  }
  if (!spot || !photos) return <p className="loading">Loading photos…</p>
  const addPhotos = () => requireLogin('Log in to write a review and upload photos.', () => navigate(`${spotPath(id)}/review`))
  const shown = photos[tab]
  const none = photos.night.length + photos.daytime.length === 0

  return (
    <main className="photos">
      <div className="photos-top">
        <Link className="pill-btn" to={spotPath(id)}><Back size={18} /> {spot.name}</Link>
        <button className="btn btn-primary" onClick={addPhotos}><Upload size={18} /> Add your photos</button>
      </div>
      <h1>Photos from {spot.name}</h1>
      {none ? (
        <div className="empty">
          <h2>No photos yet</h2>
          <p>Be the first to share the sky or the way in from this Spot.</p>
        </div>
      ) : (
        <>
          <div className="tabs" role="tablist">
            {tabs.map(([key, label]) => (
              <button key={key} role="tab" aria-selected={tab === key} onClick={() => setTab(key)}>{label} · {photos[key].length}</button>
            ))}
          </div>
          {shown.length === 0 ? (
            <div className="empty"><h2>No {tab === 'night' ? 'night' : 'daytime'} photos yet</h2></div>
          ) : (
            <ul className="photo-grid">{shown.map((p) => <PhotoTile key={p.id} photo={p} />)}</ul>
          )}
        </>
      )}
    </main>
  )
}
