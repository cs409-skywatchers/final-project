import { Link, Outlet, useMatch, useNavigate, useSearchParams } from 'react-router'
import { useSession } from '../state/session'
import { useParamUpdater } from '../lib/useParamUpdater'
import { Heart, Plus, Search, User } from './Icons'
import Header, { ADD_REASON } from './Header'
import Modals from './Modals'

function TabBar() {
  const { member, saved, logout, requireLogin } = useSession()
  const { patch } = useParamUpdater()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const savedOnly = params.get('saved') === '1'
  return (
    <nav className="tabbar" aria-label="Main">
      <Link to="/" className={savedOnly ? '' : 'is-active'}><Search size={22} />Explore</Link>
      <button className={savedOnly ? 'is-active' : ''} onClick={() => requireLogin('Log in to see your saved spots.', () => navigate('/?saved=1'))}>
        <Heart size={22} />Saved{saved.size ? ` · ${saved.size}` : ''}
      </button>
      <button onClick={() => requireLogin(ADD_REASON, () => navigate('/add?step=1'))}><Plus size={22} />Add spot</button>
      <button onClick={() => (member ? logout() : patch({ modal: 'login' }))}><User size={22} />{member ? 'Log out' : 'Log in'}</button>
    </nav>
  )
}

export default function Layout() {
  const { toast } = useSession()
  // On a phone the Spot page has its own hero and bottom bar instead of the header and tab bar.
  const onSpot = useMatch('/spots/:id')
  const onAdd = useMatch('/add')
  return (
    <div className={onSpot ? 'app is-spot' : onAdd ? 'app is-add' : 'app'}>
      <Header />
      <div className="app-main"><Outlet /></div>
      <TabBar />
      <Modals />
      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  )
}
