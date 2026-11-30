import { render, screen, within } from '@testing-library/react'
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

/** Logs the seeded Member in before the app renders, as a visitor who logged in earlier. */
export async function asMember() {
  const { login, setToken } = await import('../src/api')
  setToken((await login({ email: 'stargazer@example.com', password: 'demo-password' })).token)
}

/** Logs in through the open Log in modal. */
export async function logInInModal(user: ReturnType<typeof userEvent.setup>) {
  const dialog = await screen.findByRole('dialog')
  await user.type(within(dialog).getByLabelText('Email'), 'stargazer@example.com')
  await user.type(within(dialog).getByLabelText('Password'), 'demo-password')
  await user.click(within(dialog).getByRole('button', { name: 'Log in' }))
}

/** Expands the Filters panel from the floating bar. */
export const openFilters = (user: ReturnType<typeof userEvent.setup>) => user.click(screen.getByRole('button', { name: /^Filters/ }))
