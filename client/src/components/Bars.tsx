import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import { searchSpots, type SpotMatch } from '../api'
import { USE_MOCKS } from '../api/config'
import { geocode, parseCoordinates } from '../api/geocode'
import { useOrigin } from '../state/origin'
import { useSession } from '../state/session'
import { useTheme } from '../state/theme'
import { useParamUpdater } from '../lib/useParamUpdater'
import { useIsMobile } from '../lib/useIsMobile'
import { useGoBack } from '../lib/useGoBack'
import { KIND_LABEL, spotPath } from '../lib/format'
import { Back, Locate, Menu, Moon, Search, Spark, Sun, User } from './Icons'

export const ADD_REASON = 'Log in to add a new spot to the map.'

function AccountMenu() {
  const { member, logout, resetDemoData } = useSession()
  const { patch } = useParamUpdater()
  const navigate = useNavigate()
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
              {/* Saved spots, posts and account settings all live on the profile. */}
              <button role="menuitem" onClick={pick(() => navigate('/profile'))}>Your profile</button>
              <button role="menuitem" onClick={pick(logout)}>Log out</button>
            </>
          ) : (
            <>
              <button role="menuitem" onClick={pick(() => patch({ modal: 'login' }))}>Log in</button>
              <button role="menuitem" onClick={pick(() => patch({ modal: 'signup' }))}>Sign up</button>
            </>
          )}
          <button role="menuitem" onClick={pick(() => patch({ modal: 'welcome' }))}>How SkyWindow works</button>
          {USE_MOCKS && <button role="menuitem" onClick={pick(resetDemoData)}>Reset demo data</button>}
        </div>
      )}
    </div>
  )
}

export function ThemeToggle({ className = 'icon-btn' }: { className?: string }) {
  const { theme, toggle } = useTheme()
  return (
    <button className={className} aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'} onClick={toggle}>
      {theme === 'dark' ? <Sun /> : <Moon />}
    </button>
  )
}

/** The floating pill at the top right of every page: Add a spot, theme and account. */
export function AccountPill() {
  const { requireLogin } = useSession()
  const navigate = useNavigate()
  return (
    <div className="float-pill" role="group" aria-label="Account">
      <button className="btn-link pill-btn add-spot" onClick={() => requireLogin(ADD_REASON, () => navigate('/add?step=1'))}>Add a spot</button>
      <ThemeToggle />
      <AccountMenu />
    </div>
  )
}

/** The floating round back button at the top left of the Spot, Photos, Review and Add pages. */
export function BackButton({ to }: { to: string }) {
  const goBack = useGoBack()
  // A link (so it can open in a new tab), but a plain click goes back to wherever the person was; `to` is the fallback.
  return (
    <Link className="float-back" to={to} aria-label="Back"
      onClick={(e) => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return; e.preventDefault(); goBack(to) }}>
      <Back size={20} />
    </Link>
  )
}

/** Spots whose name has every word typed, for the search bar; [] for coordinates, short text or a failed lookup. */
function useSpotMatches(text: string, origin: { lat: number; lng: number }) {
  const [matches, setMatches] = useState<SpotMatch[]>([])
  const q = text.trim()
  const wanted = q.length >= 2 && !parseCoordinates(q)
  useEffect(() => {
    if (!wanted) return setMatches([])
    const ctl = new AbortController()
    const timer = setTimeout(() => {
      searchSpots(q, origin, ctl.signal).then((r) => setMatches(r.spots), () => !ctl.signal.aborted && setMatches([]))
    }, 200)
    return () => { clearTimeout(timer); ctl.abort() }
  }, [q, wanted, origin])
  return wanted ? matches : []
}

/** The floating bar of Browse: logo, place and spot search, locate and whatever else the page adds (its Filters button). */
export function SearchBar({ children }: { children?: ReactNode }) {
  const { origin, setOrigin, setHere } = useOrigin()
  const isMobile = useIsMobile()
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [message, setMessage] = useState<string | null>(null)
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const matches = useSpotMatches(query, origin)
  const listId = useId()
  const showing = open && matches.length > 0

  const pending = useRef<AbortController | null>(null)
  useEffect(() => () => pending.current?.abort(), [])
  const startLookup = () => {
    pending.current?.abort()
    pending.current = new AbortController()
    setMessage(null)
    return pending.current.signal
  }

  const openSpot = (m: SpotMatch) => {
    pending.current?.abort()
    setOpen(false); setActive(-1); setQuery('')
    navigate(spotPath(m.id))
  }

  const search = async (e: FormEvent) => {
    e.preventDefault()
    if (showing && matches[active]) return openSpot(matches[active])
    const text = query.trim()
    if (!text) return
    setOpen(false)
    const signal = startLookup()
    const coords = parseCoordinates(text)
    if (coords) return setOrigin(coords)
    try {
      const place = await geocode(text, origin, signal)
      if (signal.aborted) return
      // A town moves the starting point; text that names no town but names a spot opens that spot.
      if (place) setOrigin(place)
      else if (matches[0]) openSpot(matches[0])
      else setMessage(`We couldn't find "${text}". Try a nearby town, a spot's name or coordinates like 40.1, -88.2.`)
    } catch {
      if (signal.aborted) return
      if (matches[0]) openSpot(matches[0])
      else setMessage('Place search is unavailable right now. Try coordinates like 40.1, -88.2.')
    }
  }
  const keys = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') { setOpen(false); setActive(-1); return }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return
    if (!matches.length) return
    e.preventDefault()
    setOpen(true)
    const n = matches.length
    setActive((i) => (e.key === 'ArrowDown' ? (i + 1) % n : i <= 0 ? n - 1 : i - 1))
  }
  const locate = () => {
    const signal = startLookup()
    if (!navigator.geolocation) return setMessage('This browser cannot share your location. Search a town or enter coordinates instead.')
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setHere(p) // the dot shows wherever the person is, even if they searched elsewhere meanwhile
        if (!signal.aborted) setOrigin({ label: 'your location', lat: p.coords.latitude, lng: p.coords.longitude })
      },
      () => !signal.aborted && setMessage('Location is blocked, so distances stay where they were. Search a town or enter coordinates instead.'),
    )
  }

  return (
    <>
      <div className="float-bar" role="group" aria-label="Search and filters">
        <Link className="brand" to="/" aria-label="skywindow"><Spark /> <span className="brand-text">skywindow</span></Link>
        <form className="search" role="search" onSubmit={search}>
          <input role="combobox" aria-label="Search a town, park or coordinates" placeholder={isMobile ? 'Search a town or park' : 'Search a town, park or coordinates'}
            enterKeyHint="search" autoComplete="off" value={query} aria-autocomplete="list" aria-expanded={showing} aria-controls={listId}
            aria-activedescendant={showing && active >= 0 ? `${listId}-${active}` : undefined}
            onChange={(e) => { setQuery(e.target.value); setOpen(true); setActive(-1) }} onKeyDown={keys}
            onFocus={() => setOpen(true)} onBlur={() => setOpen(false)} />
          <button type="button" className="icon-btn" aria-label="Use my location" onClick={locate}><Locate size={18} /></button>
          <button className="search-go" aria-label="Search"><Search size={18} /></button>
          {showing && (
            <ul className="search-matches" role="listbox" id={listId} aria-label="Spots">
              {matches.map((m, i) => (
                <li key={m.id} id={`${listId}-${i}`} role="option" aria-selected={i === active}
                  onMouseDown={(e) => e.preventDefault()} onClick={() => openSpot(m)} onMouseEnter={() => setActive(i)}>
                  <b>{m.name}</b>
                  <small>{[`${m.distanceMi} mi`, KIND_LABEL[m.kind], m.state, m.area].filter(Boolean).join(' · ')}</small>
                </li>
              ))}
            </ul>
          )}
        </form>
        {children}
      </div>
      {message && <p className="status" role="status">{message}</p>}
    </>
  )
}
