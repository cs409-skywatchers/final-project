import { useEffect, useState, type FormEvent } from 'react'
import { useMatch, useNavigate, useSearchParams } from 'react-router'
import { ApiError, createFieldUpdate, deleteAccount, editFieldUpdate, getToken, listFieldUpdates, login, signup, type FieldUpdateKind } from '../api'
import { UPDATE_KIND_LABEL } from '../lib/format'
import { useSpotDetail } from '../lib/useSpotDetail'
import NightArt from './NightArt'
import { useParamUpdater } from '../lib/useParamUpdater'
import { useSession } from '../state/session'
import { Close } from './Icons'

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

/** `?modal=delete-account`: asks for the password again, then deletes the account and logs out. */
function DeleteAccount() {
  const { member, closeModal, logout } = useSession()
  const [error, setError] = useState<string | undefined>()
  const [formError, setFormError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  // After a deletion the modal leaves the URL a render later than the Member leaves the session.
  const [deleted, setDeleted] = useState(false)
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
    <form onSubmit={submit} noValidate className="dialog-body" style={{ padding: 0 }}>
      <h3>Delete {member.username}?</h3>
      <p>This permanently deletes your account, reviews, photos, field updates and saved spots.
        Spots you added stay on the map, credited to "Former member".</p>
      {formError && <p className="form-error" role="alert">{formError}</p>}
      <Field label="Password" name="password" type="password" placeholder="Enter your password to confirm" error={error} autoFocus />
      <div className="dialog-foot">
        <button type="button" className="btn-link" onClick={closeModal}>Cancel</button>
        <button className="btn btn-danger" disabled={busy}>Delete account</button>
      </div>
    </form>
  )
}

export default function Modals() {
  const [params] = useSearchParams()
  const { patch } = useParamUpdater()
  const { gateReason, closeModal } = useSession()
  const modal = params.get('modal')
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
  if (modal === 'delete-account') {
    return <Dialog title="Delete account" onClose={closeModal}><DeleteAccount /></Dialog>
  }
  return null
}
