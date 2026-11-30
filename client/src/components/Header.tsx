import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { USE_MOCKS } from '../api/config'
import { geocode, parseCoordinates } from '../api/geocode'
import { useOrigin } from '../state/origin'
import { useSession } from '../state/session'
import { useTheme } from '../state/theme'
import { useParamUpdater } from '../lib/useParamUpdater'
import { Locate, Menu, Moon, Search, Spark, Sun, User } from './Icons'

export const ADD_REASON = 'Log in to add a new spot to the map.'

function AccountMenu() {
  const { member, logout, resetDemoData } = useSession()
  const { patch } = useParamUpdater()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!open) return
    const away = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false)
    document.addEventListener('mousedown', away)
    return () => document.removeEventListener('mousedown', away)
  }, [open])
  const pick = (fn: () => void) => () => { setOpen(false); fn() }
  return (
    <div className="account" ref={ref}>
      <button className="account-btn" aria-haspopup="menu" aria-expanded={open} aria-label="Account menu" onClick={() => setOpen(!open)}>
        <Menu size={18} />
        <span className="avatar">{member ? member.username[0].toUpperCase() : <User size={16} />}</span>
      </button>
      {open && (
        <div className="menu" role="menu">
          {member ? (
            <>
              <p className="who">Signed in as {member.username}</p>
              <button role="menuitem" onClick={pick(logout)}>Log out</button>
            </>
          ) : (
            <>
              <button role="menuitem" onClick={pick(() => patch({ modal: 'login' }))}>Log in</button>
              <button role="menuitem" onClick={pick(() => patch({ modal: 'signup' }))}>Sign up</button>
            </>
          )}
          {USE_MOCKS && <button role="menuitem" onClick={pick(resetDemoData)}>Reset demo data</button>}
        </div>
      )}
    </div>
  )
}

export default function Header() {
  const { origin, setOrigin } = useOrigin()
  const { requireLogin } = useSession()
  const { theme, toggle } = useTheme()
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [message, setMessage] = useState<string | null>(null)

  const search = async (e: FormEvent) => {
    e.preventDefault()
    const text = query.trim()
    if (!text) return
    setMessage(null)
    const coords = parseCoordinates(text)
    if (coords) return setOrigin(coords)
    try {
      const place = await geocode(text, origin)
      if (place) setOrigin(place)
      else setMessage(`We couldn't find "${text}". Try a nearby town or coordinates like 40.1, -88.2.`)
    } catch {
      setMessage('Place search is unavailable right now. Try coordinates like 40.1, -88.2.')
    }
  }
  const locate = () => {
    setMessage(null)
    if (!navigator.geolocation) return setMessage('This browser cannot share your location. Search a town or enter coordinates instead.')
    navigator.geolocation.getCurrentPosition(
      (p) => setOrigin({ label: 'your location', lat: p.coords.latitude, lng: p.coords.longitude }),
      () => setMessage('Location is blocked, so distances stay where they were. Search a town or enter coordinates instead.'),
    )
  }

  return (
    <>
      <header className="header">
        <Link className="brand" to="/"><Spark /> skywindow</Link>
        <form className="search" role="search" onSubmit={search}>
          <input aria-label="Search a town, park or coordinates" placeholder="Search a town, park or coordinates" value={query} onChange={(e) => setQuery(e.target.value)} />
          <button type="button" className="icon-btn" aria-label="Use my location" onClick={locate}><Locate size={18} /></button>
          <button className="search-go" aria-label="Search"><Search size={18} /></button>
        </form>
        <div className="header-actions">
          <button className="btn-link pill-btn add-spot" onClick={() => requireLogin(ADD_REASON, () => navigate('/add?step=1'))}>Add a spot</button>
          <button className="icon-btn" aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'} onClick={toggle}>
            {theme === 'dark' ? <Sun /> : <Moon />}
          </button>
          <AccountMenu />
        </div>
      </header>
      {message && <p className="status" role="status">{message}</p>}
    </>
  )
}
