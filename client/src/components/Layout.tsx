import { Link, Outlet, useMatch, useNavigate, useSearchParams } from 'react-router'
import { useIsMobile } from '../lib/useIsMobile'
import { spotPath } from '../lib/format'
import { useSession } from '../state/session'
import { useParamUpdater } from '../lib/useParamUpdater'
import { Heart, Plus, Search, User } from './Icons'
import { ADD_REASON, AccountPill, BackButton } from './Bars'
import Modals from './Modals'

function TabBar() {
  const { member, saved, requireLogin } = useSession()
  const onProfile = useMatch('/profile')
  const { patch } = useParamUpdater()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const savedOnly = params.get('saved') === '1'
  return (
    <nav className="tabbar" aria-label="Main">
      <Link to="/" className={savedOnly || onProfile ? '' : 'is-active'}><Search size={22} />Explore</Link>
      <button className={savedOnly ? 'is-active' : ''} onClick={() => requireLogin('Log in to see your saved spots.', () => navigate('/?saved=1'))}>
        <Heart size={22} />Saved{saved.size ? ` · ${saved.size}` : ''}
      </button>
      <button onClick={() => requireLogin(ADD_REASON, () => navigate('/add?step=1'))}><Plus size={22} />Add spot</button>
      {member
        ? <Link to="/profile" className={onProfile ? 'is-active' : ''}><User size={22} />Profile</Link>
        : <button onClick={() => patch({ modal: 'login' })}><User size={22} />Log in</button>}
    </nav>
  )
}

export default function Layout() {
  const { toast } = useSession()
  const isMobile = useIsMobile()
  // On a phone the Spot page has its own hero and bottom bar, and Browse has its own floating search pill.
  const onSpot = useMatch('/spots/:id')
  const onAdd = useMatch('/add')
  const onBrowse = useMatch('/')
  const subpage = useMatch('/spots/:id/:page')
  const ownBars = isMobile && (onBrowse || onSpot) // their own controls replace the pill
  return (
    <div className={onSpot ? 'app is-spot' : onAdd ? 'app is-add' : 'app'}>
      {!onBrowse && !(isMobile && onSpot) && <BackButton to={subpage ? spotPath(subpage.params.id!) : '/'} />}
      {!ownBars && <AccountPill />}
      <div className="app-main"><Outlet /></div>
      <TabBar />
      <Modals />
      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  )
}
