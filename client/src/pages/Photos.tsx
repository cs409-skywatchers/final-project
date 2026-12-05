import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { listPhotos, type PhotosResponse } from '../api'
import { Upload } from '../components/Icons'
import Lightbox from '../components/Lightbox'
import PhotoActions from '../components/PhotoActions'
import SoftImage from '../components/SoftImage'
import { spotPath } from '../lib/format'
import { photosOf } from '../lib/photos'
import { useSpotDetail } from '../lib/useSpotDetail'
import { useSession } from '../state/session'

const TABS = [['all', 'All'], ['night', 'Night sky'], ['day', 'Daytime and aerial']] as const
type Tab = (typeof TABS)[number][0]

/** Every photo of a Spot in a grid (the same set as its gallery); any tile opens the viewer. */
export default function Photos() {
  const id = useParams().id!
  const { spot, missing } = useSpotDetail(id)
  const { member, requireLogin, version } = useSession()
  const navigate = useNavigate()
  const [members, setMembers] = useState<PhotosResponse | null>(null)
  const [loaded, setLoaded] = useState(false)
  const [broken, setBroken] = useState<string[]>([])
  const [tab, setTab] = useState<Tab>('all')
  const [viewing, setViewing] = useState<number | null>(null)

  useEffect(() => {
    const ctl = new AbortController()
    listPhotos(id, ctl.signal).then(setMembers, () => {}).finally(() => !ctl.signal.aborted && setLoaded(true))
    return () => ctl.abort()
  }, [id, version])

  const all = useMemo(() => (spot ? photosOf(spot, members).filter((p) => !broken.includes(p.url)) : []), [spot, members, broken])
  const shown = tab === 'all' ? all : all.filter((p) => (tab === 'night' ? p.tone === 'night' : p.tone !== 'night'))

  if (missing) {
    return (
      <main className="placeholder">
        <h1>We could not find this Spot</h1>
        <Link className="btn btn-outline" to="/">Back to all Spots</Link>
      </main>
    )
  }
  if (!spot || !loaded) return <p className="loading">Loading photos…</p>
  const addPhotos = () => requireLogin('Log in to write a review and upload photos.', () => navigate(`${spotPath(id)}/review`))
  const breaks = (url: string) => setBroken((l) => (l.includes(url) ? l : [...l, url]))
  const own = (p: (typeof all)[number]) => !!member && !!p.photo && p.photo.author.id === member.id
  const count = (t: Tab) => (t === 'all' ? all.length : all.filter((p) => (t === 'night' ? p.tone === 'night' : p.tone !== 'night')).length)

  return (
    <main className="photos">
      <div className="photos-top">
        <button className="btn btn-primary" onClick={addPhotos}><Upload size={18} /> Add your photos</button>
      </div>
      <h1>Photos from {spot.name}</h1>
      {all.length === 0 ? (
        <div className="empty">
          <h2>No photos yet</h2>
          <p>Be the first to share the sky or the way in from this Spot.</p>
        </div>
      ) : (
        <>
          <div className="tabs" role="tablist">
            {TABS.map(([key, label]) => (
              <button key={key} role="tab" aria-selected={tab === key} onClick={() => setTab(key)}>{label} · {count(key)}</button>
            ))}
          </div>
          {shown.length === 0 ? (
            <div className="empty"><h2>No {tab === 'night' ? 'night' : 'daytime'} photos yet</h2></div>
          ) : (
            <ul className="photo-grid">
              {shown.map((p, i) => (
                <li key={p.url} className="photo">
                  <button className="photo-img" aria-label={`Open photo ${i + 1} of ${shown.length}: ${p.caption}`} onClick={() => setViewing(i)}>
                    <SoftImage tone={p.tone} src={p.url} alt={p.caption} loading="lazy" onError={() => breaks(p.url)} />
                  </button>
                  <b className="photo-caption">{p.caption}</b>
                  {p.detail && <code>{p.detail}</code>}
                  <small>{p.credit}</small>
                  {own(p) && <PhotoActions spotId={id} photo={p.photo!} />}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      {viewing !== null && shown.length > 0 && (
        <Lightbox title={spot.name} photos={shown} index={Math.min(viewing, shown.length - 1)} onIndex={setViewing} onClose={() => setViewing(null)} onBroken={breaks}
          actions={(p) => (own(p) ? <PhotoActions key={p.photo!.id} spotId={id} photo={p.photo!} /> : null)} />
      )}
    </main>
  )
}
