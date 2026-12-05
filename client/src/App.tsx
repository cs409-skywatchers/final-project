import { Route, Routes } from 'react-router'
import Layout from './components/Layout'
import AddSpot from './pages/AddSpot'
import Browse from './pages/Browse'
import EditSpot from './pages/EditSpot'
import Photos from './pages/Photos'
import Placeholder from './pages/Placeholder'
import Review from './pages/Review'
import Spot from './pages/Spot'
import Profile from './pages/Profile'
import { OriginProvider } from './state/origin'
import { SessionProvider } from './state/session'
import { ThemeProvider } from './state/theme'

/** Everything inside a router, so tests can render the whole app at any route. */
export default function App() {
  return (
    <ThemeProvider>
      <OriginProvider>
        <SessionProvider>
          <Routes>
            <Route element={<Layout />}>
              <Route index element={<Browse />} />
              <Route path="spots/:id" element={<Spot />} />
              <Route path="spots/:id/photos" element={<Photos />} />
              <Route path="spots/:id/review" element={<Review />} />
              <Route path="spots/:id/edit" element={<EditSpot />} />
              <Route path="add" element={<AddSpot />} />
              <Route path="profile" element={<Profile />} />
              <Route path="*" element={<Placeholder title="Page not found" text="That page does not exist." />} />
            </Route>
          </Routes>
        </SessionProvider>
      </OriginProvider>
    </ThemeProvider>
  )
}
