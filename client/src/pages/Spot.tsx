import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import {
  ApiError, deleteFieldUpdate, deleteReview, deleteSpot, getSpot, listFieldUpdates, listPhotos, listReviews, type FieldUpdate, type PhotosResponse, type Review, type SpotDetail,
} from '../api'
import ConfirmDelete from '../components/ConfirmDelete'
import Lightbox from '../components/Lightbox'
import { photosOf } from '../lib/photos'
import { useGoBack } from '../lib/useGoBack'
import PhotoActions from '../components/PhotoActions'
import NightArt from '../components/NightArt'
import SoftImage from '../components/SoftImage'
import SpotMap from '../components/SpotMap'
import { Back, Grid, Heart, Share, Star, Upload } from '../components/Icons'
import { useIsMobile } from '../lib/useIsMobile'
import {
  AGENCY_LABEL, BOOKING_LABEL, DIRECTION_LABEL, HAZARD_LABEL, KIND_LABEL, UPDATE_KIND_LABEL, dayText, monthYear, relativeTime, spotPath,
} from '../lib/format'
import { useOrigin } from '../state/origin'
import { useSession } from '../state/session'

const REVIEW_REASON = 'Log in to write a review and upload photos.'
const UPDATE_REASON = 'Log in to post a field update.'

const feeText = (free: boolean | null, free_label = 'Free') => (free === true ? free_label : free === false ? 'Fee' : 'Fee unknown')
const ANSWER_TEXT = { yes: 'Yes', no: 'No', unknown: 'Unknown' } as const
/** Links the catalogue keeps that a person can open (not the NPS API it was read from). */
const browsable = (url: string | null | undefined) => (url && /^https:\/\//.test(url) && !url.includes('developer.nps.gov') ? url : null)

export default function Spot() {
  const id = useParams().id!
  const { origin } = useOrigin()
  const { member, saved, toggleSave, requireLogin, version, notify, refresh } = useSession()
  const navigate = useNavigate()
  const goBack = useGoBack()
  const isMobile = useIsMobile()
  const [spot, setSpot] = useState<SpotDetail | null>(null)
  const [memberPhotos, setMemberPhotos] = useState<PhotosResponse | null>(null)
  const [broken, setBroken] = useState<string[]>([])
  const [viewing, setViewing] = useState<number | null>(null)
  const [error, setError] = useState<'missing' | 'failed' | null>(null)
  const [reviewed, setReviewed] = useState(false)
  // The detail carries the latest few; "Show all" loads the rest.
  const [allReviews, setAllReviews] = useState<Review[] | null>(null)
  const [allUpdates, setAllUpdates] = useState<FieldUpdate[] | null>(null)
  useEffect(() => { setAllReviews(null); setAllUpdates(null) }, [id, version])

  useEffect(() => {
    const ctl = new AbortController()
    setError(null)
    getSpot(id, origin, ctl.signal)
      .then(setSpot)
      .catch((e) => { if (!ctl.signal.aborted) setError(e instanceof ApiError && e.status === 404 ? 'missing' : 'failed') })
    return () => ctl.abort()
  }, [id, origin, version])

  useEffect(() => {
    const ctl = new AbortController()
    listPhotos(id, ctl.signal).then(setMemberPhotos).catch(() => {}) // the page still has the operator's photos and the aerial view
    return () => ctl.abort()
  }, [id, version])

  useEffect(() => {
    if (!member) return setReviewed(false)
    listReviews(id).then((all) => setReviewed(all.some((r) => r.author.id === member.id)))
  }, [id, member, version])

  const photos = useMemo(() => (spot ? photosOf(spot, memberPhotos).filter((p) => !broken.includes(p.url)) : []), [spot, memberPhotos, broken])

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

  const ev = spot.evidence
  const writeReview = () => requireLogin(REVIEW_REASON, () => navigate(`${spotPath(id)}/review`))
  const postUpdate = () => requireLogin(UPDATE_REASON, () => navigate(`${spotPath(id)}?modal=update`, { replace: true }))
  const editUpdate = (u: FieldUpdate) => navigate(`${spotPath(id)}?modal=update&edit=${encodeURIComponent(u.id)}`, { replace: true })
  const breaks = (url: string) => setBroken((l) => (l.includes(url) ? l : [...l, url]))
  /** A value nobody has reported yet invites a Member to add it. */
  const unknown = <button className="unknown" onClick={writeReview}>Unknown: been here? Let others know</button>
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
  const sentences = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(' ') || undefined
  const networks = ev?.networks && Object.keys(ev.networks).length
    ? Object.entries(ev.networks).sort(([a], [b]) => a.localeCompare(b)).map(([carrier, nets]) => `${carrier} (${nets.join(', ')})`).join(', ')
    : ev?.carriers.join(', ')
  const highlights = [
    { mark: '★', cls: spot.estimatedBortle <= 4 ? 'hl-star' : 'hl-no', title: `Estimated Bortle ${spot.estimatedBortle}`, sub: sentences(
      spot.bortleBasis === 'nearby_catalogue' ? 'Estimated from the nearest catalogue spot.' : spot.estimatedBortle <= 4 ? 'Dark enough for the Milky Way core.' : 'Some skyglow near the horizon.',
      ev?.skyBrightness != null && `Modelled sky brightness ${ev.skyBrightness.toFixed(1)} mag/arcsec² (22 is as dark as it gets).`,
    ) },
    { ...answer(spot.overnightParking, 'Overnight parking'), sub: sentences(
      spot.accessHours && `${spot.accessHours}.`,
      ev?.parkingScope,
      ev?.open24h === true && 'The lot is open 24 hours.',
      ev?.open24h === false && 'The lot is not open around the clock.',
    ) },
    { ...answer(spot.cellService, 'Cell service'), sub: ev && sentences(
      ev.cellNote && `The operator says: "${ev.cellNote}".`,
      ev.report === 'reported_limited' && 'Park reports limited signal.',
      ev.report === 'reported_conditional' && 'Park reports conditional signal.',
      !!networks && `Predicted outdoor coverage: ${networks}.`,
      ev.nearbyTests > 0 && `${ev.nearbyTests} mobile speed tests nearby.`,
    ) },
    ...(spot.hazards?.length ? [{ mark: '!', cls: 'hl-warn', title: 'Watch out', sub: spot.hazards.map((h) => HAZARD_LABEL[h]).join(', ') }] : []),
  ]

  // What the catalogue and the person who added it say. Unknown rows are left out rather than listed empty.
  const added = spot.kind === 'member_spot' ? (spot.addedBy ? (spot.addedBy.id === member?.id ? 'You' : spot.addedBy.username) : 'Former member') : null
  type Row = [string, string | null | undefined]
  const about = ([
    ['Managed by', ev?.agency && [AGENCY_LABEL[ev.agency] ?? ev.agency, ev.recreationArea].filter(Boolean).join(' · ')],
    ['Booking', ev?.booking && BOOKING_LABEL[ev.booking]],
    ['Entry', spot.free === true ? 'Free' : null],
    ['Parking', spot.parkingCapacity != null ? `${spot.parkingCapacity} ${spot.parkingCapacity === 1 ? 'space' : 'spaces'}` : null],
    ['Nearest town', ev?.nearestTown && `${ev.nearestTown.name}, about ${ev.nearestTown.mi} mi away`],
    ['Added by', added],
  ] as Row[]).filter((row): row is [string, string] => !!row[1])
  const links = [['Official page', browsable(ev?.operatorPage)], ['Catalogue record', browsable(ev?.source)]].filter((l): l is [string, string] => !!l[1])

  const ground = ([
    ['Directions', spot.gettingThere], ['Terrain', spot.terrain], ['Horizon', spot.horizon], ['Parking', spot.parkingNote], ['Hours', spot.accessHours],
    ['Best views', spot.viewingDirections && spot.viewingDirections.map((d) => DIRECTION_LABEL[d]).join(', ')],
  ] as Row[])
  const known = ground.filter((g): g is [string, string] => !!g[1])
  const missing = ground.filter((g) => !g[1]).map(([label]) => label.toLowerCase())

  const mine = (author: { id: string | null }) => !!member && author.id === member.id
  // The server also counts photos, which this page does not see by author, so it has the last word.
  const othersPosted = [...spot.reviews, ...spot.fieldUpdates].some((p) => !mine(p.author))

  const open = (i: number) => setViewing(i)
  const hero = photos[0]
  const heroImage = hero
    ? <SoftImage key={hero.url} tone={hero.tone} src={hero.url} alt={hero.caption} onError={() => breaks(hero.url)} />
    : <NightArt seed={id} band />

  return (
    <div className="spot">
      <div className="spot-inner">
        {isMobile ? (
          <div className="m-hero">
            <button className="m-hero-open" aria-label={`Open photo 1 of ${photos.length}`} disabled={!hero} onClick={() => open(0)}>{heroImage}</button>
            <Link className="round" to="/" aria-label="All spots"
              onClick={(e) => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return; e.preventDefault(); goBack('/') }}><Back size={20} /></Link>
            <button className="round share" aria-label="Share" onClick={share}><Share size={20} /></button>
            <button className="round save" aria-pressed={isSaved} aria-label={isSaved ? 'Saved' : 'Save'} onClick={() => toggleSave(id)}>
              <Heart size={20} filled={isSaved} />
            </button>
            {photos.length > 1 && <button className="m-pill" onClick={() => open(0)}>1 / {photos.length} · See all</button>}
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
        {!isMobile && (
          <div className={`gallery count-${Math.min(Math.max(photos.length, 1), 5)}`}>
            <button className="tile hero" aria-label={`Open photo 1 of ${photos.length}`} disabled={!hero} onClick={() => open(0)}>
              {heroImage}
              {hero && <small className="photo-credit">{hero.credit}</small>}
            </button>
            {photos.slice(1, 5).map((p, i) => (
              <button key={p.url} className="tile" aria-label={`Open photo ${i + 2} of ${photos.length}`} onClick={() => open(i + 1)}>
                <SoftImage tone={p.tone} src={p.url} alt={p.caption} loading="lazy" onError={() => breaks(p.url)} />
              </button>
            ))}
            {photos.length > 1 && <button className="all-photos" onClick={() => open(0)}><Grid size={16} /> Show all {photos.length} photos</button>}
          </div>
        )}
        {viewing !== null && (
          <Lightbox title={spot.name} photos={photos} index={Math.min(viewing, photos.length - 1)} onIndex={setViewing} onClose={() => setViewing(null)} onBroken={breaks}
            actions={(p) => p.photo && mine(p.photo.author) ? <PhotoActions key={p.photo.id} spotId={id} photo={p.photo} /> : null}
            footer={<>
              <Link className="lb-add" to={`${spotPath(id)}/photos`}><Grid size={16} /> Grid view</Link>
              <button className="lb-add" onClick={() => { setViewing(null); writeReview() }}><Upload size={16} /> Add your photos</button>
            </>} />
        )}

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

            {(about.length > 0 || ev?.notes || spot.description || links.length > 0) && (
              <section>
                <h3>About this spot</h3>
                {spot.description && <p className="about-notes">{spot.description}</p>}
                {about.length > 0 && <dl className="dl">{about.map(([k, v]) => <div key={k} className="dl-row"><dt>{k}</dt><dd>{v}</dd></div>)}</dl>}
                {ev?.notes && <p className="about-notes">{ev.notes}</p>}
                {links.length > 0 && (
                  <p className="about-links">
                    {links.map(([label, href]) => <a key={label} href={href} target="_blank" rel="noreferrer">{label} ↗</a>)}
                  </p>
                )}
              </section>
            )}

            <section>
              <h3>Getting there</h3>
              {known.length > 0 && <dl className="dl">{known.map(([k, v]) => <div key={k} className="dl-row"><dt>{k}</dt><dd>{v}</dd></div>)}</dl>}
              {missing.length > 0 && (
                <p className="missing">
                  {known.length ? 'Not described yet: ' : 'No one has described the way in yet: '}{missing.join(', ')}. {unknown}
                </p>
              )}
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
                  {(allUpdates ?? spot.fieldUpdates).map((u) => (
                    <li key={u.id} className="update">
                      <i aria-hidden="true" />
                      <span>
                        <small>{UPDATE_KIND_LABEL[u.kind]}</small>
                        {u.text}
                        <span className="by">{mine(u.author) ? 'You' : u.author.username} · {relativeTime(u.createdAt)}{u.updatedAt && ' · edited'}</span>
                        {mine(u.author) && (
                          <span className="review-own">
                            <button type="button" className="btn-link" onClick={() => editUpdate(u)}>Edit update</button>
                            <ConfirmDelete label="Delete update" confirmLabel="Delete update" prompt="Delete this field update?"
                              onConfirm={async () => { await deleteFieldUpdate(id, u.id); refresh(); notify('Field update deleted') }} />
                          </span>
                        )}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              {!allUpdates && spot.fieldUpdates.length >= 3 && (
                <button className="btn btn-outline more" onClick={() => listFieldUpdates(id).then(setAllUpdates)}>Show all field updates</button>
              )}
            </section>

            <section>
              <div className="review-top">
                <h3 style={{ margin: 0 }}>{r ? <><Star size={16} /> {r.average.toFixed(1)} · {r.count} reviews</> : 'Reviews'}</h3>
                {!reviewed
                  ? <button className="btn btn-outline" onClick={writeReview}>Write a review</button>
                  : !spot.reviews.some((rv) => mine(rv.author)) && <button className="btn btn-outline" onClick={writeReview}>Edit your review</button>}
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
                  {(allReviews ?? spot.reviews).map((rv) => (
                    <li key={rv.id} className={`review${mine(rv.author) ? ' is-mine' : ''}`}>
                      <div className="review-head">
                        <span className="avatar" aria-hidden="true">{rv.author.username[0]}</span>
                        <span><b>{mine(rv.author) ? 'You' : rv.author.username}</b><small>{rv.visitedOn ? `Visited ${dayText(rv.visitedOn)}` : monthYear(rv.createdAt)}{rv.updatedAt && ' · edited'}</small></span>
                      </div>
                      <p>{rv.text}</p>
                      {rv.cameraSettings && <p className="cam-line">{rv.cameraSettings}</p>}
                      {mine(rv.author) && (
                        <div className="review-own">
                          <Link className="btn-link" to={`${spotPath(id)}/review`}>Edit your review</Link>
                          <ConfirmDelete label="Delete your review" confirmLabel="Delete review"
                            prompt="Delete your review? Your ratings and text are removed. Photos you posted stay."
                            onConfirm={async () => { await deleteReview(id); refresh(); notify('Review deleted') }} />
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              )}
              {!allReviews && r && r.count > spot.reviews.length && (
                <button className="btn btn-outline more" onClick={() => listReviews(id).then(setAllReviews)}>Show all reviews</button>
              )}
            </section>

            <section>
              <h3>Where it is</h3>
              <p className="sub">{spot.lat.toFixed(4)}, {spot.lng.toFixed(4)}{ev?.nearestTown && ` · ${ev.nearestTown.mi} mi from ${ev.nearestTown.name}`}</p>
              <div className="mini-map">
                <SpotMap spots={[spot]} center={[spot.lat, spot.lng]} zoom={10} popup={false} controls={false} />
              </div>
            </section>

            {member && spot.addedBy?.id === member.id && (
              <section className="danger-zone">
                <h3>You added this spot</h3>
                <p><Link className="btn btn-outline" to={`${spotPath(id)}/edit`}>Edit spot details</Link></p>
                {othersPosted ? (
                  <p className="sub">Other members have posted here, so this spot stays on the map. You can still edit or delete your own review.</p>
                ) : (
                  <>
                    <p className="sub">You can delete it until another member posts a review, photo or field update here.</p>
                    <ConfirmDelete label="Delete this spot" confirmLabel="Delete spot"
                      prompt="Delete this spot and everything you posted on it? This can't be undone."
                      onConfirm={async () => {
                        await deleteSpot(id)
                        navigate('/', { replace: true }) // the spot is gone, so Back should not return to it
                        refresh()
                        notify('Spot deleted')
                      }} />
                  </>
                )}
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
              <div><small>Overnight parking</small>{ANSWER_TEXT[spot.overnightParking]}</div>
              <div><small>Cell signal</small>{ANSWER_TEXT[spot.cellService]}</div>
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
