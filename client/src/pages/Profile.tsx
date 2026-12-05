import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import {
    deleteReview, deleteSpot, getToken, listMyReviews, listMySpots, type MyReview, type MySpot,
} from '../api'
import { BackButton } from '../components/Bars'
import ConfirmDelete from '../components/ConfirmDelete'
import { monthYear, spotPath } from '../lib/format'
import { useParamUpdater } from '../lib/useParamUpdater'
import { useSession } from '../state/session'

const PROFILE_REASON = 'Log in to see your profile.'

/** `/profile`: the spots and reviews the Member posted, and the way to delete their account. */
export default function Profile() {
    const { member, requireLogin, notify } = useSession()
    const { patch } = useParamUpdater()
    const [spots, setSpots] = useState<MySpot[] | null>(null)
    const [reviews, setReviews] = useState<MyReview[] | null>(null)
    const [failed, setFailed] = useState(false)

    useEffect(() => { if (!member && !getToken()) requireLogin(PROFILE_REASON, () => {}) }, [member, requireLogin])
    useEffect(() => {
        if (!member) return
        setFailed(false)
        Promise.all([listMySpots(), listMyReviews()]).then(
            ([s, r]) => { setSpots(s); setReviews(r) },
            () => setFailed(true),
        )
    }, [member])

    if (!member) {
        return <main className="placeholder"><h1>Log in to see your profile</h1><p>{PROFILE_REASON}</p></main>
    }
    return (
        <main className="profile">
            <BackButton to="/" />
            <header>
                <span className="avatar">{member.username[0].toUpperCase()}</span>
                <div>
                    <h1>{member.username}</h1>
                    <p>{member.email}</p>
                </div>
            </header>
            {failed && <p className="form-error" role="alert">Could not load your profile. Try again in a moment.</p>}

            <section aria-labelledby="my-spots">
                <h2 id="my-spots">Spots you added</h2>
                {!spots ? <p className="loading">Loading…</p> : spots.length === 0 ? (
                    <p className="muted">You haven't added a spot yet. <Link to="/add?step=1">Add one</Link></p>
                ) : (
                    <ul className="profile-list">
                        {spots.map((s) => (
                            <li key={s.id}>
                                <div>
                                    <Link to={spotPath(s.id)}><b>{s.name}</b></Link>
                                    <small>{[s.state, `Added ${monthYear(s.createdAt)}`].filter(Boolean).join(' · ')}</small>
                                </div>
                                <div className="review-own">
                                    <Link className="btn-link" to={`${spotPath(s.id)}/edit`}>Edit</Link>
                                    <ConfirmDelete label="Delete" confirmLabel="Delete spot"
                                                   prompt={`Delete ${s.name} and everything you posted on it? This can't be undone.`}
                                                   onConfirm={async () => {
                                                       await deleteSpot(s.id)
                                                       setSpots((list) => list && list.filter((x) => x.id !== s.id))
                                                       setReviews((list) => list && list.filter((r) => r.spotId !== s.id))
                                                       notify('Spot deleted')
                                                   }} />
                                </div>
                            </li>
                        ))}
                    </ul>
                )}
            </section>

            <section aria-labelledby="my-reviews">
                <h2 id="my-reviews">Your reviews</h2>
                {!reviews ? <p className="loading">Loading…</p> : reviews.length === 0 ? (
                    <p className="muted">You haven't reviewed a spot yet.</p>
                ) : (
                    <ul className="profile-list">
                        {reviews.map((r) => (
                            <li key={r.id}>
                                <div>
                                    <Link to={spotPath(r.spotId)}><b>{r.spotName}</b></Link>
                                    <small>Accessibility {r.accessibility} · Darkness {r.darkness} · Safety {r.safety}</small>
                                    {r.text && <p>{r.text}</p>}
                                </div>
                                <div className="review-own">
                                    <Link className="btn-link" to={`${spotPath(r.spotId)}/review`}>Edit</Link>
                                    <ConfirmDelete label="Delete" confirmLabel="Delete review"
                                                   prompt="Delete your review? Your ratings and text are removed. Photos you posted stay."
                                                   onConfirm={async () => {
                                                       await deleteReview(r.spotId)
                                                       setReviews((list) => list && list.filter((x) => x.id !== r.id))
                                                       notify('Review deleted')
                                                   }} />
                                </div>
                            </li>
                        ))}
                    </ul>
                )}
            </section>

            <section aria-labelledby="my-account">
                <h2 id="my-account">Account</h2>
                <p className="muted">Deleting your account removes your reviews, photos, field updates and saved spots. Spots you added stay on the map, credited to "Former member".</p>
                <button type="button" className="btn btn-danger" onClick={() => patch({ modal: 'delete-account' })}>Delete account</button>
            </section>
        </main>
    )
}