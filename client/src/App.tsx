import { Route, Routes } from 'react-router'
import Layout from './components/Layout'
import Browse from './pages/Browse'
import Placeholder from './pages/Placeholder'
import Spot from './pages/Spot'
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
              <Route path="spots/:id/photos" element={<Placeholder title="Photos" text="Night and Daytime photos of this Spot are coming soon." backTo="spot" />} />
              <Route path="spots/:id/review" element={<Placeholder title="Write a review" text="Reviews are coming soon." backTo="spot" />} />
              <Route path="add" element={<Placeholder title="Add a spot" text="Adding a Spot to the map is coming soon." />} />
              <Route path="*" element={<Placeholder title="Page not found" text="That page does not exist." />} />
            </Route>
          </Routes>
        </SessionProvider>
      </OriginProvider>
    </ThemeProvider>
  )
}
