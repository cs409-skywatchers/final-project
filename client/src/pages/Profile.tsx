import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import {
  deleteFieldUpdate, deletePhoto, deleteReview, deleteSpot, getToken, listMyFieldUpdates, listMyPhotos, listMyReviews, listMySpots, listSpots,
  type MyFieldUpdate, type MyPhoto, type MyReview, type MySpot, type SpotSummary,
} from '../api'
import ConfirmDelete from '../components/ConfirmDelete'
import NightArt from '../components/NightArt'
import SpotCard from '../components/SpotCard'
import { dayText, monthYear, relativeTime, spotPath, UPDATE_KIND_LABEL } from '../lib/format'
import { useParamUpdater } from '../lib/useParamUpdater'
import { useOrigin } from '../state/origin'
import { useSession } from '../state/session'

const PROFILE_REASON = 'Log in to see your profile.'

const TABS = [
  { id: 'saved', label: 'Saved' },
  { id: 'reviews', label: 'Reviews' },
  { id: 'photos', label: 'Photos' },
  { id: 'updates', label: 'Field updates' },
  { id: 'spots', label: 'Spots added' },
] as const
type Tab = (typeof TABS)[number]['id']
const isTab = (v: string | null): v is Tab => TABS.some((t) => t.id === v)

interface Mine {
  saved: SpotSummary[] | null
  reviews: MyReview[] | null
  photos: MyPhoto[] | null
  updates: MyFieldUpdate[] | null
  spots: MySpot[] | null
}
const NOTHING: Mine = { saved: null, reviews: null, photos: null, updates: null, spots: null }

/** Loading, empty or the list: what every tab shows. */
function Panel<T>({ items, empty, children }: { items: T[] | null; empty: ReactNode; children: (items: T[]) => ReactNode }) {
  if (!items) return <p className="muted">Loading…</p>
  if (!items.length) return <p className="muted">{empty}</p>
  return <>{children(items)}</>
}

/**
 * `/profile`: everything the Member has on SkyWindow, one tab each (Saved spots, Reviews, Photos, Field updates, Spots
 * they added), with edit and delete on what they posted, and their account (log out, delete) at the foot.
 */
export default function Profile() {
  const { member, saved, version, requireLogin, notify, logout, refresh } = useSession()
  const { origin } = useOrigin()
  const { patch } = useParamUpdater()
  const [params] = useSearchParams()
  const tab: Tab = isTab(params.get('tab')) ? (params.get('tab') as Tab) : 'saved'
  const [mine, setMine] = useState<Mine>(NOTHING)
  const [failed, setFailed] = useState(false)

  const navigate = useNavigate()
  // A Guest who opens /profile logs in first. A Member who logs out or deletes their account here goes home instead.
  const wasMember = useRef(false)
  useEffect(() => {
    if (member) { wasMember.current = true; return }
    if (getToken()) return
    if (wasMember.current) navigate('/', { replace: true })
    else requireLogin(PROFILE_REASON, () => {})
  }, [member, requireLogin, navigate])
  useEffect(() => {
    if (!member) return
    let live = true
    setFailed(false)
    Promise.all([
      listSpots({ lat: origin.lat, lng: origin.lng, saved: true }).then((r) => r.spots),
      listMyReviews(), listMyPhotos(), listMyFieldUpdates(), listMySpots(),
    ]).then(
      ([savedSpots, reviews, photos, updates, spots]) => { if (live) setMine({ saved: savedSpots, reviews, photos, updates, spots }) },
      () => { if (live) setFailed(true) },
    )
    return () => { live = false }
  }, [member, origin, version])

  if (!member) {
    return <main className="placeholder"><h1>Log in to see your profile</h1><p>{PROFILE_REASON}</p></main>
  }
  // A spot unsaved from its heart leaves the list at once.
  const savedNow = mine.saved?.filter((s) => saved.has(s.id)) ?? null
  const count: Record<Tab, number | null> = {
    saved: savedNow?.length ?? null, reviews: mine.reviews?.length ?? null, photos: mine.photos?.length ?? null,
    updates: mine.updates?.length ?? null, spots: mine.spots?.length ?? null,
  }
  const select = (t: Tab) => patch({ tab: t === 'saved' ? null : t })
  const arrows = (e: KeyboardEvent) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return
    const i = TABS.findIndex((t) => t.id === tab)
    const next = TABS[(i + (e.key === 'ArrowRight' ? 1 : TABS.length - 1)) % TABS.length].id
    select(next)
    document.getElementById(`tab-${next}`)?.focus()
  }

  return (
    <main className="profile">
      <header className="profile-head">
        <span className="avatar avatar-lg" aria-hidden="true">{member.username[0].toUpperCase()}</span>
        <h1>{member.username}</h1>
      </header>
      {failed && <p className="form-error" role="alert">Could not load your profile. Try again in a moment.</p>}

      <div className="tabs profile-tabs" role="tablist" aria-label="Your things" onKeyDown={arrows}>
        {TABS.map((t) => (
          <button key={t.id} id={`tab-${t.id}`} role="tab" aria-selected={tab === t.id} aria-controls="profile-panel"
            tabIndex={tab === t.id ? 0 : -1} onClick={() => select(t.id)}>
            {t.label}{count[t.id] !== null && <> <span className="tab-count">{count[t.id]}</span></>}
          </button>
        ))}
      </div>

      <section id="profile-panel" role="tabpanel" aria-labelledby={`tab-${tab}`} className="profile-panel">
        {tab === 'saved' && (
          <Panel items={savedNow} empty={<>No saved spots yet. Tap the heart on a spot to keep it here. <Link to="/">Explore spots</Link></>}>
            {(list) => (
              <>
                <p className="muted">Distances from {origin.label}. <Link to="/?saved=1">See them on the map</Link></p>
                <ul className="grid profile-grid">{list.map((s, i) => <SpotCard key={s.id} spot={s} index={i} />)}</ul>
              </>
            )}
          </Panel>
        )}

        {tab === 'reviews' && (
          <Panel items={mine.reviews} empty="You haven't reviewed a spot yet.">
            {(list) => (
              <ul className="profile-list">
                {list.map((r) => (
                  <li key={r.id}>
                    <Link to={spotPath(r.spotId)}><b>{r.spotName}</b></Link>
                    <small>
                      Accessibility {r.accessibility} · Darkness {r.darkness} · Safety {r.safety}
                      {r.visitedOn ? ` · Visited ${dayText(r.visitedOn)}` : ''} · {relativeTime(r.createdAt)}
                    </small>
                    {r.text && <p>{r.text}</p>}
                    <div className="review-own">
                      <Link className="btn-link" to={`${spotPath(r.spotId)}/review`}>Edit</Link>
                      <ConfirmDelete label="Delete" confirmLabel="Delete review"
                        prompt="Delete your review? Your ratings and text are removed. Photos you posted stay."
                        onConfirm={async () => {
                          await deleteReview(r.spotId)
                          setMine((m) => ({ ...m, reviews: m.reviews?.filter((x) => x.id !== r.id) ?? null }))
                          refresh(); notify('Review deleted')
                        }} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        )}

        {tab === 'photos' && (
          <Panel items={mine.photos} empty="You haven't posted a photo yet. Add some with a review.">
            {(list) => (
              <ul className="profile-photos">
                {list.map((p) => (
                  <li key={p.id}>
                    <Link className="profile-photo" to={`${spotPath(p.spotId)}/photos`} aria-label={`${p.caption ?? 'Photo'} at ${p.spotName}`}>
                      {p.url ? <img src={p.url} alt="" loading="lazy" /> : <NightArt seed={p.id} />}
                    </Link>
                    <b>{p.caption ?? (p.kind === 'night' ? 'Night sky' : 'Daytime')}</b>
                    <small><Link to={spotPath(p.spotId)}>{p.spotName}</Link> · {monthYear(p.createdAt)}</small>
                    <div className="review-own">
                      <ConfirmDelete label="Delete" confirmLabel="Delete photo" prompt="Delete this photo? This can't be undone."
                        onConfirm={async () => {
                          await deletePhoto(p.spotId, p.id)
                          setMine((m) => ({ ...m, photos: m.photos?.filter((x) => x.id !== p.id) ?? null }))
                          refresh(); notify('Photo deleted')
                        }} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        )}

        {tab === 'updates' && (
          <Panel items={mine.updates} empty="You haven't posted a field update yet.">
            {(list) => (
              <ul className="profile-list">
                {list.map((u) => (
                  <li key={u.id}>
                    <Link to={spotPath(u.spotId)}><b>{u.spotName}</b></Link>
                    <small>{UPDATE_KIND_LABEL[u.kind]} · {relativeTime(u.createdAt)}{u.updatedAt ? ' · edited' : ''}</small>
                    <p>{u.text}</p>
                    <div className="review-own">
                      <Link className="btn-link" to={`${spotPath(u.spotId)}?modal=update&edit=${encodeURIComponent(u.id)}`}>Edit</Link>
                      <ConfirmDelete label="Delete" confirmLabel="Delete update" prompt="Delete this field update? This can't be undone."
                        onConfirm={async () => {
                          await deleteFieldUpdate(u.spotId, u.id)
                          setMine((m) => ({ ...m, updates: m.updates?.filter((x) => x.id !== u.id) ?? null }))
                          refresh(); notify('Field update deleted')
                        }} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        )}

        {tab === 'spots' && (
          <Panel items={mine.spots} empty={<>You haven't added a spot yet. <Link to="/add?step=1">Add one</Link></>}>
            {(list) => (
              <ul className="profile-list">
                {list.map((s) => (
                  <li key={s.id}>
                    <Link to={spotPath(s.id)}><b>{s.name}</b></Link>
                    <small>{[s.state, `Added ${monthYear(s.createdAt)}`].filter(Boolean).join(' · ')}</small>
                    <div className="review-own">
                      <Link className="btn-link" to={`${spotPath(s.id)}/edit`}>Edit</Link>
                      <ConfirmDelete label="Delete" confirmLabel="Delete spot"
                        prompt={`Delete ${s.name} and everything you posted on it? This can't be undone.`}
                        onConfirm={async () => {
                          await deleteSpot(s.id)
                          setMine((m) => ({
                            ...m,
                            spots: m.spots?.filter((x) => x.id !== s.id) ?? null,
                            reviews: m.reviews?.filter((r) => r.spotId !== s.id) ?? null,
                            photos: m.photos?.filter((p) => p.spotId !== s.id) ?? null,
                            updates: m.updates?.filter((u) => u.spotId !== s.id) ?? null,
                            saved: m.saved?.filter((x) => x.id !== s.id) ?? null,
                          }))
                          refresh(); notify('Spot deleted')
                        }} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        )}
      </section>

      <section className="profile-account" aria-labelledby="my-account">
        <h2 id="my-account">Account</h2>
        <div className="profile-account-row">
          <div>
            <b>Username</b>
            <small>The name at the top of this page. It shows on your reviews, photos and field updates.</small>
          </div>
          <button type="button" className="btn btn-outline" onClick={() => patch({ modal: 'edit-username' })}>Change username</button>
        </div>
        <div className="profile-account-row">
          <div>
            <b>Email</b>
            <small>{member.email} · used to log in, never shown to others.</small>
          </div>
        </div>
        <div className="profile-account-row">
          <div>
            <b>Password</b>
            <small>You'll need your current password to set a new one.</small>
          </div>
          <button type="button" className="btn btn-outline" onClick={() => patch({ modal: 'change-password' })}>Change password</button>
        </div>
        <div className="profile-account-row">
          <div>
            <b>Log out</b>
            <small>Your saved spots and posts stay for next time.</small>
          </div>
          <button type="button" className="btn btn-outline" onClick={() => logout()}>Log out</button>
        </div>
        <div className="profile-account-row">
          <div>
            <b>Delete account</b>
            <small>Removes your reviews, photos, field updates and saved spots. Spots you added stay on the map, credited to "Former member".</small>
          </div>
          <button type="button" className="btn btn-danger" onClick={() => patch({ modal: 'delete-account' })}>Delete account</button>
        </div>
      </section>
    </main>
  )
}
