import { render } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import App from '../src/App'

/** jsdom has no media queries: say what the "device" is before rendering. */
export function viewport({ mobile, dark }: { mobile: boolean; dark: boolean }) {
  window.matchMedia = ((query: string) => ({
    matches: query.includes('max-width') ? mobile : query.includes('prefers-color-scheme: dark') ? dark : false,
    media: query, addEventListener() {}, removeEventListener() {},
  })) as unknown as typeof window.matchMedia
}

/** Renders the whole app at a route, as a visitor opening that address. */
export function renderApp(route = '/') {
  const user = userEvent.setup()
  const view = render(<MemoryRouter initialEntries={[route]}><App /></MemoryRouter>)
  return { user, ...view }
}
