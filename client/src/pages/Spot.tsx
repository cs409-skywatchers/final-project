import CampgroundPreview from '../components/CampgroundPreview'
import { useEffect, useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { ApiError, deleteSpot, getSpot, listReviews, type SpotDetail } from '../api'
import ConfirmDelete from '../components/ConfirmDelete'
import NightArt from '../components/NightArt'
import SpotMap from '../components/SpotMap'
import { Back, Heart, Share, Star } from '../components/Icons'
import { useIsMobile } from '../lib/useIsMobile'
import {
  DIRECTION_LABEL, HAZARD_LABEL, KIND_LABEL, UPDATE_KIND_LABEL, monthYear, relativeTime, spotPath,
} from '../lib/format'
import { useOrigin } from '../state/origin'
import { useSession } from '../state/session'

const REVIEW_REASON = 'Log in to write a review and upload photos.'
const UPDATE_REASON = 'Log in to post a field update.'

const feeText = (free: boolean | null, free_label = 'Free') => (free === true ? free_label : free === false ? 'Fee' : 'Fee unknown')

export default function Spot() {
  const id = useParams().id!
  const { origin } = useOrigin()
  const { member, saved, toggleSave, requireLogin, version, notify, refresh } = useSession()
  const navigate = useNavigate()
  const isMobile = useIsMobile()
  const [spot, setSpot] = useState<SpotDetail | null>(null)
  const [error, setError] = useState<'missing' | 'failed' | null>(null)
  const [reviewed, setReviewed] = useState(false)

  useEffect(() => {
    const ctl = new AbortController()
    setError(null)
    getSpot(id, origin, ctl.signal)
      .then(setSpot)
      .catch((e) => { if (!ctl.signal.aborted) setError(e instanceof ApiError && e.status === 404 ? 'missing' : 'failed') })
    return () => ctl.abort()
  }, [id, origin, version])

  useEffect(() => {
    if (!member) return setReviewed(false)
    listReviews(id).then((all) => setReviewed(all.some((r) => r.author.id === member.id)))
  }, [id, member, version])

  if (error) {
    return (
      <main className="placeholder">
        <h1>{error === 'missing' ? 'We could not find this Spot' : 'This Spot did not load'}</h1>
        <p>{error === 'missing' ? 'It may have been removed.' : 'Check your connection and try again.'}</p>
        <Link className="btn btn-outline" to="/">Back to all Spots</Link>
      </main>
    )
  }
  if (!spot || spot.id !== id) return <p className="loading">Loading Spot…</p>

  const writeReview = () => requireLogin(REVIEW_REASON, () => navigate(`${spotPath(id)}/review`))
  const postUpdate = () => requireLogin(UPDATE_REASON, () => navigate(`${spotPath(id)}?modal=update`))
  /** A value nobody has reported yet invites a Member to add it. */
  const unknown = <button className="unknown" onClick={writeReview}>Unknown: been here? Let others know</button>
  const text = (v: string | null) => v ?? unknown
  const isSaved = saved.has(id)
  const share = async () => {
    const url = window.location.href
    try {
      if (navigator.share) await navigator.share({ title: spot.name, url })
      else { await navigator.clipboard.writeText(url); notify('Link copied') }
    } catch { /* a dismissed share sheet is not an error */ }
  }
  const r = spot.rating
  const answer = (v: 'yes' | 'no' | 'unknown', label: string): { mark: string; cls: string; title: ReactNode } =>
    v === 'yes' ? { mark: '✓', cls: 'hl-ok', title: label }
    : v === 'no' ? { mark: '×', cls: 'hl-no', title: `No ${label.toLowerCase()}` }
    : { mark: '?', cls: 'hl-no', title: <>{label}: {unknown}</> }
  const highlights = [
    { mark: '★', cls: spot.estimatedBortle <= 4 ? 'hl-star' : 'hl-no', title: `Estimated Bortle ${spot.estimatedBortle}`, sub: spot.bortleBasis === 'nearby_catalogue' ? 'Estimated from the nearest catalogue spot.' : spot.estimatedBortle <= 4 ? 'Dark enough for the Milky Way core.' : 'Some skyglow near the horizon.' },
    { ...answer(spot.overnightParking, 'Overnight parking'), sub: spot.evidence?.parkingScope },
    { ...answer(spot.cellService, 'Cell service'), sub: spot.evidence && [
      spot.evidence.report === 'reported_limited' && 'Park reports limited signal.',
      spot.evidence.report === 'reported_conditional' && 'Park reports conditional signal.',
      spot.evidence.carriers.length > 0 && 'Predicted outdoor coverage: ' + spot.evidence.carriers.join(', ') + '.',
      spot.evidence.nearbyTests > 0 && spot.evidence.nearbyTests + ' mobile tests in the same map tile.',
    ].filter(Boolean).join(' ') },
    ...(spot.hazards?.length ? [{ mark: '!', cls: 'hl-warn', title: 'Watch out', sub: spot.hazards.map((h) => HAZARD_LABEL[h]).join(', ') }] : []),
  ]
  const hero = spot.photoCount > 0
  const preview = spot.kind === 'campground'
    ? <CampgroundPreview key={spot.id} spot={spot} />
    : <NightArt seed={id} band />

  return (
    <div className="spot">
      <div className="spot-inner">
        {isMobile ? (
          <div className="m-hero">
            {preview}
            <Link className="round" to="/" aria-label="All spots"><Back size={20} /></Link>
            <button className="round share" aria-label="Share" onClick={share}><Share size={20} /></button>
            <button className="round save" aria-pressed={isSaved} aria-label={isSaved ? 'Saved' : 'Save'} onClick={() => toggleSave(id)}>
              <Heart size={20} filled={isSaved} />
            </button>
            {hero && <Link className="m-pill" to={`${spotPath(id)}/photos`}>1 / {spot.photoCount} · See all</Link>}
          </div>
        ) : (
          <>
            <div className="spot-top">
              <div className="spot-actions">
              <button className="btn-link" onClick={share}><Share size={16} /> Share</button>
              <button className="btn-link" aria-pressed={isSaved} onClick={() => toggleSave(id)}>
                <Heart size={16} filled={isSaved} /> {isSaved ? 'Saved' : 'Save'}
              </button>
              </div>
            </div>
            <h1>{spot.name}</h1>
          </>
        )}
        {!isMobile && <div className={`gallery${hero ? '' : ' solo'}`}>
          <span className="tile hero">
            {preview}
            {spot.kind !== 'campground' && <span className="cam">{hero ? spot.heroCameraSettings : 'No photos yet'}</span>}
          </span>
          {hero && (
            <>
              <span className="tile"><NightArt seed={`${id}-2`} /></span>
              <span className="tile"><NightArt seed={`${id}-3`} band /></span>
              <span className="tile">
                <span className="night-art" aria-hidden="true" style={{ background: 'linear-gradient(var(--day-sky) 55%, var(--day-field) 55%)' }} />
                <span className="tile-label">Daytime access</span>
              </span>
              <span className="tile"><NightArt seed={`${id}-5`} /></span>
              <Link className="all-photos" to={`${spotPath(id)}/photos`}>Show all {spot.photoCount} photos</Link>
            </>
          )}
        </div>}

        <div className={isMobile ? 'sheet' : undefined}>
        <div className="spot-cols">
          <div className="spot-main">
            <section>
              {isMobile ? (
                <>
                  <h1 className="m-title">{spot.name}</h1>
                  <p className="m-sub">{KIND_LABEL[spot.kind]} in {spot.state} · {spot.distanceMi} mi from {origin.label}</p>
                  <div className="m-stats">
                    <div><b>{r ? <><Star size={16} /> {r.average.toFixed(1)}</> : '–'}</b><small>rating</small></div>
                    <div><b>B{spot.estimatedBortle}</b><small>est. darkness</small></div>
                    <div><b>{r?.count ?? 0}</b><small>reviews</small></div>
                  </div>
                </>
              ) : (
                <>
                  <h2>{KIND_LABEL[spot.kind]} in {spot.state} · {spot.distanceMi} mi from {origin.label}</h2>
                  <p className="sub-row">
                    <span>Est. Bortle {spot.estimatedBortle}</span>
                    {r && <span>{' · '}<b>★ {r.average.toFixed(1)}</b> · <u>{r.count} reviews</u></span>}
                  </p>
                </>
              )}
              <ul className="highlights">
                {highlights.map((h, i) => (
                  <li key={i} className={h.cls}>
                    <span className="hl-mark" aria-hidden="true">{h.mark}</span>
                    <span><b>{h.title}</b>{h.sub && <span>{h.sub}</span>}</span>
                  </li>
                ))}
              </ul>
            </section>

            <section>
              <h3>Getting there</h3>
              <dl className="dl">
                <dt>Directions</dt><dd>{text(spot.gettingThere)}</dd>
                <dt>Terrain</dt><dd>{text(spot.terrain)}</dd>
                <dt>Horizon</dt><dd>{text(spot.horizon)}</dd>
                <dt>Parking</dt><dd>{text(spot.parkingNote)}</dd>
                <dt>Best views</dt>
                <dd>{spot.viewingDirections ? spot.viewingDirections.map((d) => DIRECTION_LABEL[d]).join(', ') : unknown}</dd>
              </dl>
            </section>

            <section>
              <div className="review-top">
                <h3 style={{ margin: 0 }}>Field status</h3>
                <button className="btn btn-outline" onClick={postUpdate}>Post an update</button>
              </div>
              {spot.fieldUpdates.length === 0 ? (
                <p className="sub" style={{ marginTop: 14 }}>No Field updates yet.</p>
              ) : (
                <ul className="updates">
                  {spot.fieldUpdates.map((u) => (
                    <li key={u.id} className="update">
                      <i aria-hidden="true" />
                      <span>
                        <small>{UPDATE_KIND_LABEL[u.kind]}</small>
                        {u.text}
                        <span className="by">{u.author.id === member?.id ? 'You' : u.author.username} · {relativeTime(u.createdAt)}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section>
              <div className="review-top">
                <h3 style={{ margin: 0 }}>{r ? <><Star size={16} /> {r.average.toFixed(1)} · {r.count} reviews</> : 'Reviews'}</h3>
                <button className="btn btn-outline" onClick={writeReview}>{reviewed ? 'Edit your review' : 'Write a review'}</button>
              </div>
              {r && (
                <div className="bars">
                  {([['Accessibility', r.accessibility], ['Darkness', r.darkness], ['Safety', r.safety]] as const).map(([label, v]) => (
                    <div className="bar" key={label}>
                      <b><span>{label}</span><span>{v.toFixed(1)}</span></b>
                      <i style={{ '--v': `${(v / 5) * 100}%` } as React.CSSProperties} role="img" aria-label={`${label} ${v.toFixed(1)} out of 5`} />
                    </div>
                  ))}
                </div>
              )}
              {spot.reviews.length === 0 ? (
                <button className="unknown" onClick={writeReview}>No reviews yet. Be the first</button>
              ) : (
                <ul className="reviews">
                  {spot.reviews.map((rv) => (
                    <li key={rv.id} className="review">
                      <div className="review-head">
                        <span className="avatar" aria-hidden="true">{rv.author.username[0]}</span>
                        <span><b>{rv.author.id === member?.id ? 'You' : rv.author.username}</b><small>{monthYear(rv.createdAt)}</small></span>
                      </div>
                      <p>{rv.text}</p>
                      {rv.cameraSettings && <p className="cam-line">{rv.cameraSettings}</p>}
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section>
              <h3>Where it is</h3>
              <p className="sub">{spot.lat.toFixed(4)}, {spot.lng.toFixed(4)}</p>
              <div className="mini-map">
                <SpotMap spots={[spot]} center={[spot.lat, spot.lng]} zoom={10} popup={false} controls={false} />
              </div>
            </section>

            {member && spot.addedBy?.id === member.id && (
              <section className="danger-zone">
                <h3>You added this spot</h3>
                <p className="sub">You can delete it until another member posts a review, photo or field update here.</p>
                <ConfirmDelete label="Delete this spot" confirmLabel="Delete spot"
                  prompt="Delete this spot and everything you posted on it? This can't be undone."
                  onConfirm={async () => {
                    await deleteSpot(id)
                    navigate('/')
                    refresh()
                    notify('Spot deleted')
                  }} />
              </section>
            )}
          </div>

          {isMobile ? (
            <div className="m-bar">
              <span><b>Bortle {spot.estimatedBortle} <small>est.</small></b><u>{feeText(spot.free, 'Free entry')}</u></span>
              <a className="btn btn-primary" target="_blank" rel="noreferrer"
                href={`https://www.google.com/maps/dir/?api=1&destination=${spot.lat},${spot.lng}`}>Get directions</a>
            </div>
          ) : (
          <aside className="aside" aria-label="At a glance">
            <div className="aside-head"><span><b>Bortle {spot.estimatedBortle}</b> est.</span><span>{feeText(spot.free)}</span></div>
            <div className="status-grid">
              <div><small>Parking</small>{spot.overnightParking}</div>
              <div><small>Signal</small>{spot.cellService}</div>
              <div className="latest">
                <small>Latest status{spot.fieldUpdates[0] && ` · ${relativeTime(spot.fieldUpdates[0].createdAt)}`}</small>
                {spot.fieldUpdates[0]?.text ?? 'No Field updates yet'}
              </div>
            </div>
            <a className="btn btn-primary" target="_blank" rel="noreferrer"
              href={`https://www.google.com/maps/dir/?api=1&destination=${spot.lat},${spot.lng}`}>Get directions</a>
            <button className="btn btn-outline" onClick={postUpdate}>Post a field update</button>
            {!member && <p className="guest-note">You'll need to log in to post updates or reviews.</p>}
          </aside>
          )}
        </div>
        </div>
      </div>
    </div>
  )
}
