import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useMatch, useNavigate, useSearchParams } from 'react-router'
import {
  ApiError, changePassword, createFieldUpdate, deleteAccount, editAccount, editFieldUpdate, getToken, listFieldUpdates, listMyFieldUpdates, listMyPhotos, listMyReviews, listMySpots,
  login, signup, type FieldUpdateKind,
} from '../api'
import { UPDATE_KIND_LABEL } from '../lib/format'
import { useSpotDetail } from '../lib/useSpotDetail'
import NightArt from './NightArt'
import { useParamUpdater } from '../lib/useParamUpdater'
import { useSession } from '../state/session'
import { Close, Moon, Plus, Search, Sliders, Spark } from './Icons'

type Fields = Partial<Record<'username' | 'email' | 'password', string>>

function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])
  return (
    <div className="scrim" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="dialog-title">
        <div className="dialog-head">
          <button className="icon-btn" aria-label="Close" onClick={onClose}><Close size={18} /></button>
          <span id="dialog-title">{title}</span>
        </div>
        <div className="dialog-body">{children}</div>
      </div>
    </div>
  )
}

function Field({ label, name, type = 'text', placeholder, error, autoFocus }: {
  label: string; name: string; type?: string; placeholder: string; error?: string; autoFocus?: boolean
}) {
  return (
    <div>
      <div className="field">
        <label htmlFor={`f-${name}`}>{label}</label>
        <input id={`f-${name}`} name={name} type={type} placeholder={placeholder} autoFocus={autoFocus}
          aria-invalid={!!error} aria-describedby={error ? `e-${name}` : undefined} autoComplete={name} />
      </div>
      {error && <p className="field-error" id={`e-${name}`}>{error}</p>}
    </div>
  )
}

/** Runs the auth call and shows what the server says is wrong, field by field. */
function useAuthForm(call: (form: FormData) => Promise<Parameters<ReturnType<typeof useSession>['completeLogin']>[0]>) {
  const { completeLogin } = useSession()
  const [errors, setErrors] = useState<Fields>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setBusy(true); setErrors({}); setFormError(null)
    try {
      await completeLogin(await call(new FormData(e.currentTarget)))
    } catch (err) {
      if (err instanceof ApiError) {
        setErrors((err.fields ?? {}) as Fields)
        if (!err.fields) setFormError(err.message)
      } else setFormError('Something went wrong. Try again.')
      setBusy(false)
    }
  }
  return { errors, formError, busy, submit }
}

function Login({ switchTo, reason }: { switchTo: () => void; reason: string | null }) {
  const f = useAuthForm((d) => login({ email: String(d.get('email')), password: String(d.get('password')) }))
  return (
    <form onSubmit={f.submit} noValidate className="dialog-body" style={{ padding: 0 }}>
      {reason && <p className="gate">{reason}</p>}
      <h3>Welcome back to SkyWindow</h3>
      {f.formError && <p className="form-error" role="alert">{f.formError}</p>}
      <Field label="Email" name="email" type="email" placeholder="you@example.com" error={f.errors.email} autoFocus />
      <Field label="Password" name="password" type="password" placeholder="Your password" error={f.errors.password} />
      <button className="btn btn-primary" disabled={f.busy}>Log in</button>
      <div className="divider">or</div>
      <button type="button" className="btn btn-outline" onClick={switchTo}>Create an account</button>
    </form>
  )
}

function Signup({ switchTo, reason }: { switchTo: () => void; reason: string | null }) {
  const f = useAuthForm((d) =>
    signup({ username: String(d.get('username')), email: String(d.get('email')), password: String(d.get('password')) }))
  return (
    <form onSubmit={f.submit} noValidate className="dialog-body" style={{ padding: 0 }}>
      {reason && <p className="gate">{reason}</p>}
      <h3>Join SkyWindow</h3>
      <p>Save Spots, write Reviews and post Field updates for other stargazers.</p>
      {f.formError && <p className="form-error" role="alert">{f.formError}</p>}
      <Field label="Username" name="username" placeholder="How you'll appear on Reviews" error={f.errors.username} autoFocus />
      <Field label="Email" name="email" type="email" placeholder="you@example.com" error={f.errors.email} />
      <Field label="Password" name="password" type="password" placeholder="At least 8 characters" error={f.errors.password} />
      <button className="btn btn-primary" disabled={f.busy}>Agree and continue</button>
      <p>Already have an account? <button type="button" className="btn-link" onClick={switchTo}>Log in</button></p>
    </form>
  )
}

const WELCOMED = 'sw.welcomed'

const TOUR = [
  { icon: <Spark size={30} />, title: 'Welcome to SkyWindow',
    text: 'A map of places to go stargazing, kept current by the people who go there. Here is a quick look around.' },
  { icon: <Search size={30} />, title: 'Find dark skies near you',
    text: 'Search a town, a park or a spot by name, or use your location. The map and the list show stargazing spots with their estimated Bortle darkness.' },
  { icon: <Sliders size={30} />, title: 'Narrow it down',
    text: 'Filter by darkness, type of spot, cell coverage and distance. Move the map and the list follows the spots in view.' },
  { icon: <Moon size={30} />, title: 'Check a spot before you go',
    text: 'Each spot page has how to get there, parking and hours, recent field updates from other stargazers, reviews and photos.' },
  { icon: <Plus size={30} />, title: 'Share what you find',
    text: 'With a free account you can save spots, write reviews with photos, post field updates when conditions change and add spots that are missing.' },
]

/** Shown once per browser, the first time someone opens SkyWindow, one step at a time; `?modal=welcome` opens it again. */
function Welcome({ onDone }: { onDone: () => void }) {
  const [step, setStep] = useState(0)
  const last = step === TOUR.length - 1
  const t = TOUR[step]
  // Each step moves focus to its main button, without scrolling a short window past the title.
  const main = useRef<HTMLButtonElement>(null)
  useEffect(() => main.current?.focus({ preventScroll: true }), [step])
  return (
    <div className="dialog-body welcome">
      <div className="welcome-slide" key={step} aria-live="polite">
        <span className="tour-icon" aria-hidden="true">{t.icon}</span>
        <h3>{t.title}</h3>
        <p>{t.text}</p>
      </div>
      <ol className="welcome-dots" aria-label={`Step ${step + 1} of ${TOUR.length}`}>
        {TOUR.map((s, i) => <li key={s.title} className={i === step ? 'is-on' : ''} />)}
      </ol>
      <div className="welcome-foot">
        {step === 0
          ? <button type="button" className="btn-link" onClick={onDone}>Skip</button>
          : <button type="button" className="btn-link" onClick={() => setStep(step - 1)}>Back</button>}
        <button type="button" className="btn btn-primary" ref={main} onClick={() => (last ? onDone() : setStep(step + 1))}>
          {last ? 'Start exploring' : 'Next'}
        </button>
      </div>
    </div>
  )
}

const MAX_UPDATE = 280

/**
 * Opens over the Spot page (`?modal=update`); the post shows in its Field updates at once.
 * With `&edit=<id>` it rewrites the Member's own update instead.
 */
function FieldUpdateForm({ editing }: { editing: string | null }) {
  const id = useMatch('/spots/:id')?.params.id
  const spotId = id
  const { spot } = useSpotDetail(spotId)
  const { closeModal, refresh, notify, requireLogin } = useSession()
  const navigate = useNavigate()
  const [kind, setKind] = useState<FieldUpdateKind | null>(null)
  const [text, setText] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [loaded, setLoaded] = useState(!editing)
  useEffect(() => {
    if (!editing || !spotId) return
    listFieldUpdates(spotId).then((all) => {
      const u = all.find((x) => x.id === editing)
      if (u) { setKind(u.kind); setText(u.text) } else setError('That field update is gone.')
      setLoaded(true)
    }, () => { setError('Could not load the update. Try again.'); setLoaded(true) })
  }, [editing, spotId])
  // A Guest who opens ?modal=update directly logs in first, then returns to it.
  const guest = !getToken()
  useEffect(() => {
    if (guest && spotId) requireLogin('Log in to post a field update.', () => navigate(`/spots/${encodeURIComponent(spotId)}?modal=update`))
  }, [guest, spotId, requireLogin, navigate])
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!kind || !text.trim() || !spotId) return setError('Pick what changed and describe it.')
    setBusy(true); setError(null)
    try {
      if (editing) await editFieldUpdate(spotId, editing, { kind, text: text.trim() })
      else await createFieldUpdate(spotId, { kind, text: text.trim() })
      refresh(); closeModal(); notify(editing ? 'Field update saved' : 'Field update posted')
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Something went wrong. Try again.')
      setBusy(false)
    }
  }
  if (guest) return null
  if (!loaded) return <p>Loading…</p>
  return (
    <form onSubmit={submit} noValidate className="dialog-body" style={{ padding: 0 }}>
      <div className="update-spot">
        <span className="thumb"><NightArt seed={spotId ?? ''} band /></span>
        <span><b>{spot?.name}</b><small>Updates show on the spot page with your name and the time.</small></span>
      </div>
      <fieldset className="choice">
        <legend>What changed?</legend>
        <div className="opts">
          {(Object.keys(UPDATE_KIND_LABEL) as FieldUpdateKind[]).map((k) => (
            <button key={k} type="button" className="opt" aria-pressed={kind === k} onClick={() => setKind(k)}>{UPDATE_KIND_LABEL[k]}</button>
          ))}
        </div>
      </fieldset>
      <div className="field area">
        <label htmlFor="fu-text">Describe it</label>
        <textarea id="fu-text" rows={3} maxLength={MAX_UPDATE} value={text} onChange={(e) => setText(e.target.value)}
          placeholder="e.g. New floodlight on the barn to the west, on all night." />
      </div>
      <small className="count">{text.length} / {MAX_UPDATE}</small>
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="dialog-foot">
        <button type="button" className="btn-link" onClick={closeModal}>Cancel</button>
        <button className="btn btn-primary" disabled={busy}>{editing ? 'Save update' : 'Post update'}</button>
      </div>
    </form>
  )
}

/** Fields the server rejected, by name, and a message for anything else. */
function useAccountForm<F extends string>() {
  const [errors, setErrors] = useState<Partial<Record<F, string>>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const run = async (call: () => Promise<void>) => {
    setBusy(true); setErrors({}); setFormError(null)
    try {
      await call()
    } catch (err) {
      if (err instanceof ApiError && Object.keys(err.fields ?? {}).length) setErrors(err.fields as Partial<Record<F, string>>)
      else setFormError(err instanceof ApiError ? err.message : 'Something went wrong. Try again.')
      setBusy(false)
    }
  }
  return { errors, setErrors, formError, busy, run }
}

/** `?modal=edit-username`: the name the Member shows as on reviews, photos and field updates. */
function EditUsername() {
  const { member, closeModal, updateMember, refresh, notify } = useSession()
  const f = useAccountForm<'username'>()
  if (!member) return <p>Log in to manage your account.</p>
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const username = String(new FormData(e.currentTarget).get('username') ?? '').trim()
    if (username === member.username) return closeModal()
    f.run(async () => {
      updateMember(await editAccount({ username }))
      refresh(); closeModal(); notify('Username changed')
    })
  }
  return (
    <form onSubmit={submit} noValidate className="dialog-body" style={{ padding: 0 }}>
      <p>Your username shows on your reviews, photos and field updates, including the ones you already posted.</p>
      {f.formError && <p className="form-error" role="alert">{f.formError}</p>}
      <div>
        <div className="field">
          <label htmlFor="f-username">Username</label>
          <input id="f-username" name="username" defaultValue={member.username} autoFocus autoComplete="username"
            aria-invalid={!!f.errors.username} aria-describedby={f.errors.username ? 'e-username' : undefined} />
        </div>
        {f.errors.username && <p className="field-error" id="e-username">{f.errors.username}</p>}
      </div>
      <div className="dialog-foot">
        <button type="button" className="btn-link" onClick={closeModal}>Cancel</button>
        <button className="btn btn-primary" disabled={f.busy}>Save username</button>
      </div>
    </form>
  )
}

/** `?modal=change-password`: the current password first, then the new one twice. */
function ChangePassword() {
  const { member, closeModal, notify } = useSession()
  const f = useAccountForm<'currentPassword' | 'newPassword' | 'confirmPassword'>()
  if (!member) return <p>Log in to manage your account.</p>
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const d = new FormData(e.currentTarget)
    const [currentPassword, newPassword, confirm] = ['currentPassword', 'newPassword', 'confirmPassword'].map((k) => String(d.get(k) ?? ''))
    const errors: Partial<Record<'currentPassword' | 'newPassword' | 'confirmPassword', string>> = {}
    if (!currentPassword) errors.currentPassword = 'Enter your current password.'
    if (newPassword.length < 8) errors.newPassword = 'Use at least 8 characters.'
    else if (newPassword === currentPassword) errors.newPassword = 'Pick a password different from your current one.'
    if (!errors.newPassword && confirm !== newPassword) errors.confirmPassword = "The passwords don't match."
    if (Object.keys(errors).length) return f.setErrors(errors)
    f.run(async () => {
      await changePassword({ currentPassword, newPassword })
      closeModal(); notify('Password changed')
    })
  }
  return (
    <form onSubmit={submit} noValidate className="dialog-body" style={{ padding: 0 }}>
      {f.formError && <p className="form-error" role="alert">{f.formError}</p>}
      <PasswordField label="Current password" name="currentPassword" autoComplete="current-password" placeholder="The password you log in with" error={f.errors.currentPassword} autoFocus />
      <PasswordField label="New password" name="newPassword" autoComplete="new-password" placeholder="At least 8 characters" error={f.errors.newPassword} />
      <PasswordField label="Confirm new password" name="confirmPassword" autoComplete="new-password" placeholder="Type the new password again" error={f.errors.confirmPassword} />
      <div className="dialog-foot">
        <button type="button" className="btn-link" onClick={closeModal}>Cancel</button>
        <button className="btn btn-primary" disabled={f.busy}>Change password</button>
      </div>
    </form>
  )
}

function PasswordField({ label, name, autoComplete, placeholder, error, autoFocus }: {
  label: string; name: string; autoComplete: string; placeholder: string; error?: string; autoFocus?: boolean
}) {
  return (
    <div>
      <div className="field">
        <label htmlFor={`f-${name}`}>{label}</label>
        <input id={`f-${name}`} name={name} type="password" placeholder={placeholder} autoComplete={autoComplete} autoFocus={autoFocus}
          aria-invalid={!!error} aria-describedby={error ? `e-${name}` : undefined} />
      </div>
      {error && <p className="field-error" id={`e-${name}`}>{error}</p>}
    </div>
  )
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

/**
 * `?modal=delete-account`: says what the Member will lose (with their own counts) and what stays, then asks them to
 * tick that they understand and enter their password again before it deletes the account and logs out.
 */
function DeleteAccount() {
  const { member, saved, closeModal, logout } = useSession()
  const [error, setError] = useState<string | undefined>()
  const [formError, setFormError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [understood, setUnderstood] = useState(false)
  const [counts, setCounts] = useState<{ reviews: number; photos: number; updates: number; spots: number } | null>(null)
  // After a deletion the modal leaves the URL a render later than the Member leaves the session.
  const [deleted, setDeleted] = useState(false)
  useEffect(() => {
    if (!member) return
    Promise.all([listMyReviews(), listMyPhotos(), listMyFieldUpdates(), listMySpots()]).then(
      ([r, p, u, s]) => setCounts({ reviews: r.length, photos: p.length, updates: u.length, spots: s.length }),
      () => {}, // the general list below still says what goes
    )
  }, [member])
  if (deleted) return null
  if (!member) return <p>Log in to manage your account.</p>
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const password = String(new FormData(e.currentTarget).get('password') ?? '')
    if (!password) return setError('Enter your password.')
    setBusy(true); setError(undefined); setFormError(null)
    try {
      await deleteAccount({ password })
      setDeleted(true)
      closeModal()
      logout('Your account was deleted')
    } catch (err) {
      if (err instanceof ApiError && err.fields.password) setError(err.fields.password)
      else setFormError(err instanceof ApiError ? err.message : 'Something went wrong. Try again.')
      setBusy(false)
    }
  }
  return (
    <form onSubmit={submit} noValidate className="dialog-body delete-account" style={{ padding: 0 }}>
      <h3>Delete your account?</h3>
      <p className="doom" role="note">This permanently deletes {member.username} and can't be undone.</p>
      <div>
        <h4>You will lose</h4>
        <ul aria-label="You will lose">
          <li>{counts ? <b>{plural(counts.reviews, 'review')}</b> : 'Your reviews'} and their ratings</li>
          <li>{counts ? <b>{plural(counts.photos, 'photo')}</b> : 'Your photos'} you posted</li>
          <li>{counts ? <b>{plural(counts.updates, 'field update')}</b> : 'Your field updates'}</li>
          <li><b>{plural(saved.size, 'saved spot')}</b> on your list</li>
          <li>Your username, email and log in</li>
        </ul>
      </div>
      <p className="keeps">
        {counts?.spots ? `The ${plural(counts.spots, 'spot')} you added stay${counts.spots === 1 ? 's' : ''} on the map` : 'Spots you added stay on the map'},
        credited to "Former member".
      </p>
      <label className="understand">
        <input type="checkbox" checked={understood} onChange={(e) => setUnderstood(e.target.checked)} />
        I understand my account and everything above will be deleted for good.
      </label>
      {formError && <p className="form-error" role="alert">{formError}</p>}
      <Field label="Password" name="password" type="password" placeholder="Enter your password to confirm" error={error} />
      <div className="dialog-foot">
        <button type="button" className="btn-link" onClick={closeModal}>Cancel</button>
        <button className="btn btn-danger" disabled={busy || !understood}>Delete account</button>
      </div>
    </form>
  )
}

export default function Modals() {
  const [params] = useSearchParams()
  const { patch } = useParamUpdater()
  const { gateReason, closeModal } = useSession()
  const modal = params.get('modal')
  const [welcomed, setWelcomed] = useState(() => localStorage.getItem(WELCOMED) === '1')
  const finishWelcome = () => {
    localStorage.setItem(WELCOMED, '1')
    setWelcomed(true)
    if (modal === 'welcome') closeModal()
  }
  if (modal === 'welcome' || (!modal && !welcomed)) {
    return <Dialog title="Welcome" onClose={finishWelcome}><Welcome onDone={finishWelcome} /></Dialog>
  }
  if (modal === 'login') {
    return <Dialog title="Log in or sign up" onClose={closeModal}><Login reason={gateReason} switchTo={() => patch({ modal: 'signup' })} /></Dialog>
  }
  if (modal === 'signup') {
    return <Dialog title="Sign up" onClose={closeModal}><Signup reason={gateReason} switchTo={() => patch({ modal: 'login' })} /></Dialog>
  }
  if (modal === 'update') {
    return (
      <Dialog title={params.get('edit') ? 'Edit your field update' : 'Post a field update'} onClose={closeModal}>
        <FieldUpdateForm key={params.get('edit')} editing={params.get('edit')} />
      </Dialog>
    )
  }
  if (modal === 'edit-username') {
    return <Dialog title="Change username" onClose={closeModal}><EditUsername /></Dialog>
  }
  if (modal === 'change-password') {
    return <Dialog title="Change password" onClose={closeModal}><ChangePassword /></Dialog>
  }
  if (modal === 'delete-account') {
    return <Dialog title="Delete account" onClose={closeModal}><DeleteAccount /></Dialog>
  }
  return null
}
