import { useEffect, useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router'
import { ApiError, login, signup } from '../api'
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
      <Dialog title="Post a field update" onClose={closeModal}>
        <h3>Field updates are coming soon</h3>
        <p>You will be able to tell other stargazers about road closures, new lighting and ground conditions here.</p>
        <button className="btn btn-outline" onClick={closeModal}>Close</button>
      </Dialog>
    )
  }
  return null
}
